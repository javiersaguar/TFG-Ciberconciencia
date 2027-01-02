"""Servicio de la v4: lee los registros de Windows de Redpanda y publica eventos, alertas y señales.

  python -m detection.v4.servicio NOMBRE [--brokers localhost:9092]

Se pueden arrancar varios, cada uno con su nombre, hasta uno por partición de la entrada. Redpanda les reparte las
particiones. La clave de la entrada es el equipo, así que cada proceso ve en orden todo lo de los suyos.

Lo que sale de un lote se publica en una transacción, junto con la posición de lectura. Si algo falla, el proceso termina
sin publicar nada y quien siga repite el lote.
"""
import argparse
import hashlib
import json
import signal
import time

from confluent_kafka import Consumer, KafkaError, KafkaException, Producer, TopicPartition
from confluent_kafka.admin import AdminClient, NewTopic

from detection.v4.lote import CARPETAS, aviso
from detection.v4.motor import Motor, Repetidas
from detection.v4.normalizar import normalizar
from pipeline.jobs.normalize_job import clave_particion
from pipeline.normalize.registry import UnmappedEvent

ENTRADA, GRUPO = "raw.host.windows", "zenit-v4"
EVENTOS, ALERTAS, SENALES, EVIDENCIAS = "norm.events.v4", "det.alerts.v4", "det.signals.v4", "det.evidence.v4"
MEMORIA, RECHAZOS, CAMPANAS = "det.memory.v4", "dlq.v4", "det.campaigns.v4"
PARTICIONES = {EVENTOS: 6, ALERTAS: 3, SENALES: 3, EVIDENCIAS: 3, CAMPANAS: 3, RECHAZOS: 1}
LOTE, ESPERA = 1000, .2   # Registros por transacción, y segundos que se espera a completarla
# Quien envía declara el origen en una cabecera. Estos no vienen con los nombres de campo de Windows.
FORMATOS = {"comiset-real": "comiset"}


def crear_temas(brokers):
    """Crea los que falten. La memoria necesita las mismas particiones que la entrada."""
    admin = AdminClient({"bootstrap.servers": brokers})
    entrada = admin.list_topics(ENTRADA, timeout=15).topics[ENTRADA]
    if entrada.error:
        raise KafkaException(entrada.error)
    temas = [NewTopic(t, n, 1) for t, n in PARTICIONES.items()]
    temas.append(NewTopic(MEMORIA, len(entrada.partitions), 1, config={"cleanup.policy": "compact"}))
    crear(admin, temas)


def crear(admin, temas):
    for creado in admin.create_topics(temas).values():
        try:
            creado.result(30)
        except KafkaException as error:
            if error.args[0].code() != KafkaError.TOPIC_ALREADY_EXISTS:
                raise


def recordar(brokers, particion):
    """Lo que dejó apuntado quien llevaba antes la partición."""
    comun = {"bootstrap.servers": brokers, "group.id": GRUPO+"-memoria", "enable.auto.commit": False}
    donde = TopicPartition(MEMORIA, particion, 0)
    # El final cuenta también lo que se está terminando de confirmar, y hay que esperar a que se vea.
    vigia = Consumer({**comun, "isolation.level": "read_uncommitted"})
    _, final = vigia.get_watermark_offsets(donde, timeout=15)
    vigia.close()
    lector, memoria, limite = Consumer({**comun, "enable.partition.eof": True}), Repetidas(), time.monotonic()+60
    lector.assign([donde])
    while True:
        if time.monotonic() > limite:
            raise TimeoutError(f"La memoria de la partición {particion} no se ha podido leer entera")
        if (m := lector.poll(1)) is None:
            continue
        if m.error():
            if m.error().code() != KafkaError._PARTITION_EOF:
                raise KafkaException(m.error())
            if m.offset() >= final:
                lector.close()
                return memoria
        elif m.value() is None:
            memoria.ultima.pop(tuple(json.loads(m.key())), None)
        else:
            memoria.ultima[tuple(json.loads(m.key()))] = tuple(json.loads(m.value()))


def en_json(algo):
    return json.dumps(algo, ensure_ascii=False).encode()


def procesar(motor, memoria, valor, dataset=None, ordinal=None, origen=None):
    """Lo que deja un registro: [(tema, clave, valor)]. Falla si no se puede leer o si ninguna regla lo necesita."""
    crudo = json.loads(valor.decode("utf-8", "replace"))
    if origen in FORMATOS:
        crudo["_tfg_input_format"] = FORMATOS[origen]
    ocsf = normalizar(crudo, dataset, ordinal)
    if ocsf["time"] is None:
        raise ValueError("El registro no trae una hora legible")
    texto = en_json(ocsf)
    huella, equipo = hashlib.sha1(texto).hexdigest(), (ocsf["device"]["hostname"] or "unknown").encode()
    salen = [(EVENTOS, clave_particion(ocsf), texto)]
    for regla, casados in motor.detectar(ocsf):
        if grupo := regla.grupo(ocsf):
            antes, repite = memoria.ultima.get(grupo[0]), memoria(grupo, ocsf["time"])
            if (ahora := memoria.ultima.get(grupo[0])) != antes:
                salen.append((MEMORIA, en_json(grupo[0]), en_json(ahora)))
            if repite:
                continue
        alerta = en_json(aviso(regla, casados, ocsf, dataset, huella))
        salen.append((SENALES if regla.senal else ALERTAS, equipo, alerta))
        if regla.evidencia:
            salen.append((EVIDENCIAS, equipo, alerta))
    return salen


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("nombre", help="distinto en cada proceso y el mismo al volver a arrancarlo")
    parser.add_argument("--brokers", default="localhost:9092")
    args = parser.parse_args()
    motor = Motor(CARPETAS)
    crear_temas(args.brokers)
    productor = Producer({"bootstrap.servers": args.brokers, "transactional.id": f"{GRUPO}-{args.nombre}",
                          "transaction.timeout.ms": 15_000, "compression.type": "snappy"})
    productor.init_transactions(60)   # Cierra lo que este mismo proceso dejara a medias al caer
    consumidor = Consumer({"bootstrap.servers": args.brokers, "group.id": GRUPO, "enable.auto.commit": False,
                           "auto.offset.reset": "earliest", "session.timeout.ms": 10_000})
    memorias, seguir = {}, True

    def asignar(c, partes):
        # Las posiciones se piden antes que la memoria: no llegan hasta que acaba la transacción de quien las llevaba.
        partes = c.committed(partes, timeout=60)
        if fallos := [p for p in partes if p.error]:
            raise KafkaException(fallos[0].error)
        memorias.update({p.partition: recordar(args.brokers, p.partition) for p in partes})
        c.assign(partes)
        print("Particiones", sorted(memorias), flush=True)

    def soltar(c, partes):
        for p in partes:
            memorias.pop(p.partition, None)

    def parar(*_):
        nonlocal seguir
        seguir = False
    signal.signal(signal.SIGINT, parar)
    signal.signal(signal.SIGTERM, parar)
    consumidor.subscribe([ENTRADA], on_assign=asignar, on_revoke=soltar, on_lost=soltar)
    print(f"{len(motor.reglas)} reglas", flush=True)
    while seguir:
        if not (lote := consumidor.consume(LOTE, ESPERA)):
            continue
        posiciones = {}
        productor.begin_transaction()
        for m in lote:
            if m.error():
                raise KafkaException(m.error())
            cabeceras = {k: v.decode() for k, v in m.headers() or ()}
            posiciones[m.partition()] = m.offset()+1
            memoria = memorias[m.partition()]
            try:
                salen = procesar(motor, memoria, m.value(), *map(cabeceras.get, ("dataset_id", "line_no", "source")))
            except Exception as motivo:   # Un registro que no se puede leer no para a los demás
                error = str(motivo) if isinstance(motivo, UnmappedEvent) else f"{type(motivo).__name__}: {motivo}"
                productor.produce(RECHAZOS, m.value(), m.key(), headers={**cabeceras, "error": error[:200]})
                continue
            for tema, clave, valor in salen:
                # Las alertas llevan las cabeceras de su registro. Con ellas se sabe de dónde vienen y cuánto han tardado.
                productor.produce(tema, valor, clave, headers=cabeceras if tema in (ALERTAS, SENALES) else None,
                                  **dict(partition=m.partition()) if tema == MEMORIA else {})
        for particion, memoria in memorias.items():
            for grupo in memoria.olvidar():
                productor.produce(MEMORIA, None, en_json(grupo), partition=particion)
        productor.send_offsets_to_transaction([TopicPartition(ENTRADA, p, n) for p, n in posiciones.items()],
                                              consumidor.consumer_group_metadata())
        productor.commit_transaction()
    consumidor.close()


if __name__ == "__main__":
    main()
