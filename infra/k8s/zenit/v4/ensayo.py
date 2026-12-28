"""Prueba de carga de la v4 dentro del clúster. Cada orden es un trabajo de Kubernetes.

  python -m ensayo.ensayo preparar            esquema y temas
  python -m ensayo.ensayo emitir PERFIL N     espera a los N procesos y envía la carga a su ritmo
  python -m ensayo.ensayo observar            mide las colas hasta que todo está guardado
  python -m ensayo.ensayo comprobar PERFIL    pérdidas, tiempos y APT29 contra la referencia

El calendario y el emisor son los de la v2 (eval/load), así que las dos reciben exactamente lo mismo.
"""
from collections import Counter, defaultdict
import json
from pathlib import Path
import sys
import time

from confluent_kafka import Consumer, ConsumerGroupState, KafkaError, KafkaException, TopicPartition
from confluent_kafka.admin import AdminClient, NewTopic

from detection.v4.correlacion import FLUJOS
from detection.v4.servicio import (ALERTAS, CAMPANAS, crear_temas, ENTRADA, EVENTOS, GRUPO, PARTICIONES, RECHAZOS,
                                   SENALES)
from ensayo.comun import etapas, hecho, huella, percentiles, PERFILES, SIN_APT
from eval.load.common import read, require
from eval.load.emit import emit, prefetch
from eval.load.timeline import plan
from tasks import schema
from tasks.common import BROKER, TOPICS, warehouse
from tasks.contract import APT, Ledger
from tasks.sender import Sender

LECTORES = {GRUPO: {ENTRADA: TOPICS[ENTRADA]},
            f"{GRUPO}-alertas-senales": {t: PARTICIONES[t] for t in (ALERTAS, SENALES)},
            f"{GRUPO}-eventos": {EVENTOS: PARTICIONES[EVENTOS]}}
TABLAS = {ALERTAS: "alerts_v4", SENALES: "signals_v4"}
IDENTIDAD = "concat(dataset_id, '|', device_hostname, '|', source_channel, '|', toString(record_number))"


def anotar(ch, paso, **datos):
    ch.insert("ensayo", [[paso, json.dumps(datos)]], column_names=["paso", "datos"])


def notas(ch):
    return {paso: json.loads(datos) for paso, datos in ch.query("SELECT paso, datos FROM ensayo").result_rows}


def esperar(condicion, que, limite=300):
    fin = time.monotonic()+limite
    while not condicion():
        require(time.monotonic() < fin, f"Sin respuesta: {que}")
        time.sleep(1)


def preparar():
    admin = AdminClient({"bootstrap.servers": BROKER})
    schema.main()
    warehouse().command("CREATE TABLE ensayo (paso String, datos String) ENGINE = MergeTree ORDER BY paso")
    # Los registros llevan la fecha de la captura. Con la caducidad por defecto se borrarían al llegar.
    temas = [NewTopic(ENTRADA, TOPICS[ENTRADA], 1, config={"retention.ms": "-1"})]
    temas += [NewTopic(t, n, 1) for t, n in FLUJOS.items()]
    for creado in admin.create_topics(temas).values():
        creado.result(60)
    crear_temas(BROKER)


# Envío ---------------------------------------------------------------------------------------------------------

class ConHora:
    """Apunta en una cabecera cuándo sale cada registro. El documento y su huella no cambian."""
    def __init__(self, productor):
        self.productor = productor

    def __getattr__(self, nombre):
        return getattr(self.productor, nombre)

    def produce(self, *args, headers, **mas):
        self.productor.produce(*args, headers={**headers, "enviado": str(time.time_ns()//1_000_000)}, **mas)


def listos(admin, procesos):
    """Cada partición tiene quien la lea, y todos los procesos del servicio tienen alguna."""
    for grupo, descrito in admin.describe_consumer_groups(list(LECTORES)).items():
        g = descrito.result(15)
        partes = [len(m.assignment.topic_partitions) for m in g.members]
        if (g.state != ConsumerGroupState.STABLE or sum(partes) != sum(LECTORES[grupo].values())
                or (grupo == GRUPO and (len(partes) != procesos or not all(partes)))):
            return False
    return True


def emitir(perfil, procesos):
    modo, hora, equipos, desde, segundos, velocidad = PERFILES[perfil]
    datos = Path("/windows")
    eventos, _, previstos = plan(datos, read(datos/"manifest.json"), modo, hora, equipos, 5202, desde, segundos)
    ch, emisor = warehouse(), Sender()
    emisor.producer = ConHora(emisor.producer)
    admin = AdminClient({"bootstrap.servers": BROKER})
    esperar(lambda: listos(admin, int(procesos)) and "observando" in notas(ch), "procesos de la v4")
    anotar(ch, "inicio", ms=time.time_ns()//1_000_000)
    with prefetch(eventos) as cola:
        informe = emit(cola, segundos, velocidad, emisor)
    anotar(ch, "enviado", ms=time.time_ns()//1_000_000, informe=informe)
    require(informe["counts"] == previstos, "Calendario incompleto")
    anotar(ch, "releido", **emisor.verify_log())


# Colas ---------------------------------------------------------------------------------------------------------

def final(tema, parte):
    """Posición tras el último mensaje. El extremo del tema cuenta también las marcas de fin de transacción."""
    lector, ultimo = Consumer({"bootstrap.servers": BROKER, "group.id": "ensayo-final", "enable.auto.commit": False,
                               "enable.partition.eof": True}), 0
    _, extremo = lector.get_watermark_offsets(TopicPartition(tema, parte), timeout=15)
    lector.assign([TopicPartition(tema, parte, max(0, extremo-100))])
    while (m := lector.poll(15)) is not None:
        if not m.error():
            ultimo = m.offset()+1
        elif m.error().code() == KafkaError._PARTITION_EOF:
            lector.close()
            require(ultimo or not extremo, f"Sin mensajes al final de {tema}")
            return ultimo
        else:
            raise KafkaException(m.error())
    raise TimeoutError(tema)


def observar():
    ch, inicio, vuelta, finales = warehouse(), time.monotonic(), 0, None
    lectores = {g: Consumer({"bootstrap.servers": BROKER, "group.id": g, "enable.auto.commit": False,
                             "isolation.level": "read_uncommitted"}) for g in LECTORES}
    while True:
        hechos, faltan, colas = notas(ch), {}, {}
        for grupo, temas in LECTORES.items():
            partes = [TopicPartition(t, p) for t, n in temas.items() for p in range(n)]
            for p in lectores[grupo].committed(partes, timeout=15):
                sitio = f"{p.topic}/{p.partition}"
                faltan[sitio] = max(p.offset, 0)
                colas[sitio] = lectores[grupo].get_watermark_offsets(p, timeout=15)[1]-faltan[sitio]
        print(json.dumps(dict(s=round(time.monotonic()-inicio, 1), enviando="inicio" in hechos and "enviado" not in hechos,
                              colas=colas)), flush=True)
        if not vuelta:
            anotar(ch, "observando")
        if "enviado" in hechos and not any(n for sitio, n in colas.items() if sitio.startswith(ENTRADA)):
            # Con la entrada leída y confirmada ya no sale nada más: solo falta guardarlo.
            finales = finales or {f"{t}/{p}": final(t, p) for t in (EVENTOS, ALERTAS, SENALES) for p in range(PARTICIONES[t])}
            if all(faltan[sitio] >= n for sitio, n in finales.items()):
                anotar(ch, "guardado")
                return
        vuelta += 1
        time.sleep(max(0, inicio+5*vuelta-time.monotonic()))


# Comprobación --------------------------------------------------------------------------------------------------

def mensajes(tema, partes):
    lector = Consumer({"bootstrap.servers": BROKER, "group.id": "ensayo-lectura", "enable.auto.commit": False,
                       "enable.partition.eof": True})
    lector.assign([TopicPartition(tema, p, 0) for p in range(partes)])
    faltan = set(range(partes))
    while faltan:
        for m in lector.consume(5000, 1):
            if not m.error():
                yield m
            elif m.error().code() == KafkaError._PARTITION_EOF:
                faltan.discard(m.partition())
            else:
                raise KafkaException(m.error())
    lector.close()


def de(m):
    return {k: v.decode() for k, v in m.headers() or ()}


def comprobar(perfil):
    ch = warehouse()
    hechos = notas(ch)
    envio = hechos["enviado"]["informe"]
    require(hechos["releido"]["records"] == envio["sends"], "Entrada incompleta")
    # De cada registro sale un evento o un rechazo, ni más ni menos.
    salidas, motivos = Ledger(), defaultdict(Counter)
    for m in mensajes(EVENTOS, PARTICIONES[EVENTOS]):
        salidas.add(m.key().split(b"|", 1)[0].decode(), m.key())
    for m in mensajes(RECHAZOS, PARTICIONES[RECHAZOS]):
        cabeceras = de(m)
        motivos[cabeceras["dataset_id"]][cabeceras["error"]] += 1
    eventos = salidas.report()
    for dataset, n in envio["counts"].items():
        require(eventos.get(dataset, [0])[0]+motivos[dataset].total() == n, f"Registros perdidos o repetidos en {dataset}")
    guardados = Ledger()
    with ch.query_rows_stream(f"SELECT dataset_id, {IDENTIDAD} FROM events_v4 FINAL") as filas:
        for dataset, clave in filas:
            guardados.add(dataset, clave.encode())
    require(guardados.report() == eventos, "Los eventos guardados no son los publicados")
    datos = {d: dict(registros=n, eventos=eventos.get(d, [0])[0], rechazos=dict(motivos[d]))
             for d, n in envio["counts"].items()}
    referencia = read(Path(__file__).with_name("referencia.json"))
    ids = defaultdict(lambda: defaultdict(dict))
    for tema, tabla in TABLAS.items():
        enviados = {}
        for m in mensajes(tema, PARTICIONES[tema]):
            cabeceras, alerta = de(m), json.loads(m.value())
            uid = alerta["alert_id"]
            require(uid not in enviados, f"Repetido en {tema}")
            enviados[uid] = int(cabeceras["enviado"])
            ids[cabeceras["dataset_id"]][tabla][uid] = hecho(alerta, referencia["secuencias"])
        filas = ch.query(f"SELECT dataset_id, alert_id, toUnixTimestamp64Milli(min(guardada)) FROM {tabla} GROUP BY 1, 2").result_rows
        require({u for _, u, _ in filas} == enviados.keys(), f"{tabla} no tiene lo publicado")
        for d in datos:
            datos[d][tabla] = percentiles([ms-enviados[u] for de_quien, u, ms in filas if de_quien == d])
    grupo = Consumer({"bootstrap.servers": BROKER, "group.id": f"{GRUPO}-campanas", "enable.auto.commit": False})
    finales = {p: final(CAMPANAS, p) for p in range(PARTICIONES[CAMPANAS])}
    esperar(lambda: all(max(p.offset, 0) >= finales[p.partition] for p in
                        grupo.committed([TopicPartition(CAMPANAS, p) for p in finales], timeout=15)), "campañas guardadas")
    documentos = [(d, json.loads(t)) for d, t in ch.query("SELECT dataset_id, documento FROM campaigns_v4 FINAL").result_rows]
    for d in datos:
        datos[d]["campanas"] = Counter(doc["tfg"]["pattern_id"] for quien, doc in documentos if quien == d)
    apt = None
    if perfil not in SIN_APT:
        alertas, senales = (ids[APT][tabla] for tabla in ("alerts_v4", "signals_v4"))
        apt = dict(registros=datos[APT]["registros"], eventos=datos[APT]["eventos"], alertas=len(alertas),
                   senales=len(senales), campanas=datos[APT]["campanas"].total(),
                   huella_alertas=huella(alertas.values()), huella_senales=huella(senales.values()),
                   huella_campanas=huella(etapas(doc, alertas | senales) for d, doc in documentos if d == APT))
        if distinto := {k: (v, referencia[k]) for k, v in apt.items() if v != referencia[k]}:
            raise ValueError(f"APT29 no da lo de la referencia: {distinto}")
    ultima = max(ch.query(f"SELECT toUnixTimestamp64Milli(max(guardada)) FROM {t}").result_rows[0][0]
                 for t in ("events_v4", *TABLAS.values()))
    print(json.dumps(dict(perfil=perfil, envio=envio, inicio_ms=hechos["inicio"]["ms"], enviado_ms=hechos["enviado"]["ms"],
                          guardado_ms=ultima, datos=datos, apt29=apt), ensure_ascii=False))


if __name__ == "__main__":
    orden, *mas = sys.argv[1:]
    dict(preparar=preparar, emitir=emitir, observar=observar, comprobar=comprobar)[orden](*mas)
