"""Servicio de Linux: lee los registros de Redpanda y publica eventos, alertas, señales y pruebas en los mismos temas que la v4.

  python -m detection.linux.servicio NOMBRE [--brokers localhost:9092]

Cada mensaje de la entrada es un suceso entero: todas las líneas de auditd con el mismo número, o una de syslog. La clave es el
equipo, para que cada proceso vea en orden lo de los suyos. La cabecera `source` dice cuál es: auditd o syslog.

Lo que sale de un lote se publica en una transacción, junto con la posición de lectura. Para entender un suceso hace falta
memoria: qué programa es cada proceso, cuántos intentos van y qué se ha avisado ya. Quien recibe una partición la rehace
leyendo otra vez los últimos mensajes, sin publicar nada.
"""
import argparse
from datetime import datetime, timezone
import hashlib
import json
import signal

from confluent_kafka import OFFSET_INVALID, Consumer, KafkaException, Producer, TopicPartition
from confluent_kafka.admin import AdminClient, NewTopic

from detection.linux.motor import CARPETAS, Conteos, MotorLinux
from detection.linux.repetidas import Repetidas, prueba
from detection.v4.servicio import ALERTAS, EVENTOS, EVIDENCIAS, PARTICIONES, RECHAZOS, SENALES, crear, en_json
from pipeline.jobs.detect_job import build_alert
from pipeline.jobs.normalize_job import clave_particion
from pipeline.normalize import syslog
from pipeline.normalize.auditd import Auditd, leer_linea

ENTRADA, GRUPO = "raw.host.linux", "zenit-linux"
LOTE, ESPERA = 1000, .2     # Registros por transacción, y segundos que se espera a completarla
REPASO = 100_000            # Mensajes que se vuelven a leer de cada partición para rehacer la memoria


def aviso(regla, casados, ocsf, dataset, huella):
    """La alerta como la esperan los patrones: event_id es un número, y el de SYSCALL en auditd es 1300."""
    a = build_alert(regla, casados, ocsf, dataset, huella)
    a["source_event"]["event_id"] = 1300 if a["source_event"]["event_id"] == "SYSCALL" else None
    a["tfg"]["detector"] = "sigma-v4-linux"
    return a


class Memoria:
    """Lo que hay que recordar de los equipos de una partición."""

    def __init__(self):
        self.equipos, self.conteos, self.repetidas = {}, Conteos(), Repetidas()

    def normalizar(self, valor, equipo, dataset, origen, ms, ordinal):
        lineas = valor.decode("utf-8", "replace").splitlines()
        if origen == "syslog":
            ocsf = syslog.leer_linea(lineas[0], datetime.fromtimestamp(ms/1000, timezone.utc).year, equipo, dataset, ordinal)
        elif origen == "auditd":
            leidas = [x for x in map(leer_linea, lineas) if x]
            if len({(hora, serie) for hora, serie, _ in leidas}) > 1:
                raise ValueError("El mensaje mezcla varios sucesos")
            auditd = self.equipos.setdefault((dataset, equipo), Auditd(equipo, dataset))
            ocsf = leidas and auditd(*leidas[0][:2], [datos for *_, datos in leidas])
        else:
            raise ValueError(f"Origen desconocido: {origen}")
        if not ocsf:
            raise ValueError("Ninguna línea se entiende")
        return ocsf


def procesar(motor, memoria, valor, equipo, dataset=None, origen=None, ms=0, ordinal=0):
    """Lo que deja un suceso: [(tema, clave, valor)]. Falla si no se puede leer. El ordinal distingue dos líneas de syslog iguales
    en el mismo segundo, que no llevan número propio."""
    ocsf = memoria.normalizar(valor, equipo, dataset, origen, ms, ordinal)
    texto = en_json(ocsf)
    huella, clave = hashlib.sha1(texto).hexdigest(), equipo.encode()
    salen = [(EVENTOS, clave_particion(ocsf), texto)]
    for regla, casados in motor.detectar(ocsf, memoria.conteos):
        alerta = aviso(regla, casados, ocsf, dataset, huella)
        sirve = prueba(alerta, regla.senal)
        sale, primera = memoria.repetidas(alerta)
        if sale:
            salen.append((SENALES if regla.senal else ALERTAS, clave, en_json(alerta)))
            if primera and sirve:
                salen.append((EVIDENCIAS, clave, salen[-1][2]))
    return salen


def crear_temas(brokers):
    admin = AdminClient({"bootstrap.servers": brokers})
    crear(admin, [NewTopic(ENTRADA, 6, 1), *(NewTopic(t, n, 1) for t, n in PARTICIONES.items())])


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("nombre", help="distinto en cada proceso y el mismo al volver a arrancarlo")
    parser.add_argument("--brokers", default="localhost:9092")
    args = parser.parse_args()
    motor = MotorLinux(CARPETAS)
    crear_temas(args.brokers)
    productor = Producer({"bootstrap.servers": args.brokers, "transactional.id": f"{GRUPO}-{args.nombre}",
                          "transaction.timeout.ms": 15_000, "compression.type": "snappy"})
    productor.init_transactions(60)   # Cierra lo que este mismo proceso dejara a medias al caer
    consumidor = Consumer({"bootstrap.servers": args.brokers, "group.id": GRUPO, "enable.auto.commit": False,
                           "auto.offset.reset": "earliest", "session.timeout.ms": 10_000})
    memorias, desde, seguir = {}, {}, True

    def asignar(c, partes):
        partes = c.committed(partes, timeout=60)
        for p in partes:
            if p.error:
                raise KafkaException(p.error)
            primero, _ = c.get_watermark_offsets(p, timeout=15)
            desde[p.partition] = primero if p.offset == OFFSET_INVALID else p.offset
            memorias[p.partition] = Memoria()
            p.offset = max(primero, desde[p.partition]-REPASO)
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
        posiciones, publica = {}, []
        for m in lote:
            if m.error():
                raise KafkaException(m.error())
            cabeceras = {k: v.decode() for k, v in m.headers() or ()}
            nuevo = m.offset() >= desde[m.partition()]
            try:
                salen = procesar(motor, memorias[m.partition()], m.value(), (m.key() or b"unknown").decode(), cabeceras.get("dataset_id"),
                                 cabeceras.get("source"), m.timestamp()[1], m.offset())
            except Exception as motivo:   # Un suceso que no se puede leer no para a los demás
                error = f"{type(motivo).__name__}: {motivo}"[:200]
                salen, cabeceras = [(RECHAZOS, m.key(), m.value())], {**cabeceras, "error": error}
            if nuevo:
                posiciones[m.partition()] = m.offset()+1
                publica += [(t, k, v, cabeceras if t in (ALERTAS, SENALES, RECHAZOS) else None) for t, k, v in salen]
        if not posiciones:
            continue
        productor.begin_transaction()
        for tema, clave, valor, cabeceras in publica:
            productor.produce(tema, valor, clave, headers=cabeceras)
        productor.send_offsets_to_transaction([TopicPartition(ENTRADA, p, n) for p, n in posiciones.items()],
                                              consumidor.consumer_group_metadata())
        productor.commit_transaction()
    consumidor.close()


if __name__ == "__main__":
    main()
