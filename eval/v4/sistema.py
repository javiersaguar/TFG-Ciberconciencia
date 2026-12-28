"""La v4 como servicio, con Redpanda, ClickHouse y Flink efímeros. No usa los del portal.

  python -m eval.v4.sistema iguales CARPETA BANCO    todas las capturas con seis procesos, contra lo que da leer los ficheros
  python -m eval.v4.sistema caidas CARPETA BANCO     lo mismo, matando procesos a mitad
  python -m eval.v4.sistema patrones CARPETA BANCO   P1, P2 y P3 con la evidencia de los ficheros en un orden de llegada al azar
  python -m eval.v4.sistema ritmo CARPETA ENTRADA    una entrada a su ritmo: cola y espera hasta poder consultar
  python -m eval.v4.sistema capacidad CARPETA [N…]   registros por segundo con N procesos: 1, 2, 4 y 6

BANCO es la carpeta que deja `eval.v4.medir banco` y `correlacion`. ENTRADA es apt29-minuto, apt29-segundo o un
fichero de COMISET.
"""
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
import gzip
import hashlib
from itertools import islice
import json
import multiprocessing as mp
import os
from pathlib import Path
import random
import secrets
import subprocess as sp
import sys
import time

import clickhouse_connect
from confluent_kafka import Consumer, KafkaError, KafkaException, Producer, TopicPartition
from confluent_kafka.admin import AdminClient, NewTopic
import numpy as np

from detection.v3.lab import sql as lanzar
from detection.v4.correlacion import FLUJOS, PASOS, sql
from detection.v4.lote import CARPETAS, lineas, para_correlacion
from detection.v4.motor import Motor, Repetidas
from detection.v4.registro import plano
from detection.v4.servicio import (ALERTAS, CAMPANAS, crear_temas, ENTRADA, EVENTOS, EVIDENCIAS, GRUPO, procesar, RECHAZOS,
                                   SENALES)
from eval.v4.medir import APT29, capturas, COMISET, CORPUS, leer
from pipeline.jobs import sink_alerts
from pipeline.normalize.ocsf_common import event_time
from pipeline.normalize.registry import UnmappedEvent

BROKER, SQL = "127.0.0.1:49252", 48124
TABLAS = {ALERTAS: "alerts_v4", SENALES: "signals_v4"}
FICHEROS = {ALERTAS: "alerts.jsonl", SENALES: "senales.jsonl", EVIDENCIAS: "evidencias.jsonl"}


# Entorno -------------------------------------------------------------------------------------------------------

class Entorno:
    def __init__(self, carpeta, dc):
        self.carpeta, self.dc, self.procesos = carpeta, dc, {}

    def arrancar(self, nombre, *orden):
        with (self.carpeta/f"{nombre}.log").open("a") as registro:
            self.procesos[nombre] = sp.Popen([sys.executable, "-m", *orden, "--brokers", BROKER],
                                             stdout=registro, stderr=sp.STDOUT)

    def servicios(self, n):
        """Arranca n procesos y espera a que se hayan repartido todas las particiones."""
        for i in range(n):
            self.arrancar(f"servicio{i}", "detection.v4.servicio", f"p{i}")
        with lector(GRUPO+"-espera") as c:
            total = len(c.list_topics(ENTRADA, timeout=15).topics[ENTRADA].partitions)
        listos = lambda: [r for i in range(n) if (r := reparto(self.carpeta/f"servicio{i}.log")) is not None]
        self.esperar(lambda: len(listos()) == n and sorted(sum(listos(), [])) == list(range(total)), "reparto")

    def guardar(self, nombre, *que):
        self.arrancar(nombre, "detection.v4.guardar", *que, "--ch-port", str(SQL))

    def esperar(self, condicion, que, limite=1500):
        fin = time.monotonic()+limite
        while not condicion():
            for nombre, p in self.procesos.items():
                if p.poll() is not None:
                    raise RuntimeError(f"{nombre} ha terminado: {(self.carpeta/f'{nombre}.log').read_text()[-1500:]}")
            if time.monotonic() > fin:
                raise TimeoutError(que)
            time.sleep(.2)

    def parar(self):
        for p in self.procesos.values():
            p.terminate()
        for p in self.procesos.values():
            try:
                p.wait(20)
            except sp.TimeoutExpired:
                p.kill()
        self.procesos.clear()


@contextmanager
def entorno(carpeta, particiones):
    carpeta.mkdir(parents=True)
    env = {k: v for k, v in os.environ.items() if not k.startswith("COMPOSE_")}
    env |= dict(D1_BROKER_PORT=BROKER.split(":")[1], D1_SQL_PORT=str(SQL))
    proyecto = "zenitv4"+secrets.token_hex(6)

    def dc(*orden, **mas):
        return sp.run(["docker", "compose", "-p", proyecto, "-f", "demo/compose.d1.yaml", *orden], env=env, check=True, **mas)
    e = Entorno(carpeta, dc)
    try:
        dc("up", "-d", "--wait", "--wait-timeout", "160", "redpanda", "warehouse")
        crear({ENTRADA: particiones})
        crear_temas(BROKER)
        for f in sorted(Path("infra/clickhouse/init").glob("0[1238]_*.sql")):
            dc("exec", "-T", "warehouse", "clickhouse-client", "--user", "tfg", "--password", "tfg", "--multiquery",
               input=f.read_bytes())
        e.ch = clickhouse_connect.get_client(host="127.0.0.1", port=SQL, username="tfg", password="tfg", database="tfg")
        yield e
    finally:
        e.parar()
        dc("down", "-v", "--timeout", "12")


def crear(temas):
    admin = AdminClient({"bootstrap.servers": BROKER})
    for hecho in admin.create_topics([NewTopic(t, n, 1) for t, n in temas.items()]).values():
        hecho.result(30)


@contextmanager
def lector(grupo, **mas):
    c = Consumer({"bootstrap.servers": BROKER, "group.id": grupo, "enable.auto.commit": False, **mas})
    try:
        yield c
    finally:
        c.close()


def reparto(registro):
    """Últimas particiones que dice tener un proceso, o None si aún no ha dicho nada."""
    dichas = [linea for linea in registro.read_text().splitlines() if linea.startswith("Particiones ")]
    return json.loads(dichas[-1].split(" ", 1)[1]) if dichas else None


def cola():
    """Registros de la entrada que el servicio no ha confirmado todavía."""
    with lector(GRUPO, **{"isolation.level": "read_uncommitted"}) as c:
        partes = [TopicPartition(ENTRADA, p) for p in c.list_topics(ENTRADA, timeout=15).topics[ENTRADA].partitions]
        hechos = {p.partition: max(p.offset, 0) for p in c.committed(partes, timeout=60)}
        return sum(c.get_watermark_offsets(p, timeout=15)[1]-hechos[p.partition] for p in partes)


def mensajes(tema, particion=None):
    """Lo confirmado de un tema hasta el final."""
    with lector("lectura", **{"enable.partition.eof": True}) as c:
        partes = [particion] if particion is not None else list(c.list_topics(tema, timeout=15).topics[tema].partitions)
        c.assign([TopicPartition(tema, p, 0) for p in partes])
        faltan = set(partes)
        while faltan:
            for m in c.consume(5000, 1):
                if not m.error():
                    yield m
                elif m.error().code() == KafkaError._PARTITION_EOF:
                    faltan.discard(m.partition())
                else:
                    raise KafkaException(m.error())


# Entrada -------------------------------------------------------------------------------------------------------

def equipo(linea):
    try:
        return str(plano(json.loads(linea.decode("utf-8", "replace"))).get("Hostname") or "unknown").encode()
    except ValueError:
        return b"unknown"


def productor():
    return Producer({"bootstrap.servers": BROKER, "enable.idempotence": True, "compression.type": "snappy", "linger.ms": 20})


def publicar(p, linea, clave, dataset=None, n=None, tema=ENTRADA):
    while True:
        try:
            return p.produce(tema, linea, clave, headers={"dataset_id": dataset, "line_no": str(n)} if dataset else None)
        except BufferError:
            p.poll(.1)


def enviar(fuentes):
    """Todas las líneas de una captura, en orden."""
    p, n = productor(), 0
    for n, (_, dataset, ordinal, linea) in enumerate(lineas(fuentes), 1):
        publicar(p, linea.rstrip(b"\r\n"), equipo(linea), dataset, ordinal)
        if n % 1000 == 0:
            p.poll(0)
    if p.flush(120):
        raise RuntimeError(f"Sin entregar: {fuentes}")
    return n


def enviar_banco():
    por_captura = defaultdict(list)
    for fichero, dataset in capturas():
        por_captura[dataset].append((fichero, dataset))
    grandes = sorted(por_captura.values(), key=lambda fs: -sum(Path(f).stat().st_size for f, _ in fs))
    with mp.get_context("spawn").Pool(6) as grupo:
        return sum(grupo.imap_unordered(enviar, grandes))


# Las mismas alertas --------------------------------------------------------------------------------------------

def sin_hora(alerta):
    return json.dumps({**alerta, "detected_at": 0}, sort_keys=True, ensure_ascii=False)


def contar_eventos(particion):
    """Eventos publicados, y las huellas de los que leen P2 y P3."""
    n, huellas = 0, Counter()
    for m in mensajes(EVENTOS, particion):
        n += 1
        if b'"class_uid": 1009' in m.value() or b'"class_uid": 4001' in m.value():
            if para_correlacion(json.loads(m.value())):
                huellas[hashlib.sha1(m.value()).hexdigest()] += 1
    return n, huellas


def comparar(e, banco):
    """Lo publicado y lo guardado frente a lo que salió de los ficheros."""
    datos, resumen = {}, json.loads((banco/"batch.json").read_text())
    for tema, fichero in FICHEROS.items():
        esperadas = Counter(map(sin_hora, leer(banco/fichero)))
        vistas = Counter(sin_hora(json.loads(m.value())) for m in mensajes(tema))
        datos[tema] = dict(ficheros=esperadas.total(), servicio=vistas.total(), faltan=(esperadas-vistas).total(),
                           sobran=(vistas-esperadas).total())
        if tema in TABLAS:
            ids = {json.loads(a)["alert_id"] for a in vistas}
            guardadas = lambda: {u for u, in e.ch.query(f"SELECT alert_id FROM {TABLAS[tema]} FINAL").result_rows}
            e.esperar(lambda: len(guardadas()) >= len(ids), f"guardar {tema}", 120)
            datos[tema]["guardadas_iguales"] = guardadas() == ids
    with mp.get_context("spawn").Pool(6) as grupo:
        partes = grupo.map(contar_eventos, range(6))
    with (banco/"events.jsonl").open("rb") as f:
        esperados = Counter(hashlib.sha1(linea.rstrip(b"\n")).hexdigest() for linea in f)
    vistos = sum((h for _, h in partes), Counter())
    leidos, normalizados = (sum(resumen[k].values()) for k in ("leídos", "normalizados"))
    datos[EVENTOS] = dict(ficheros=normalizados, servicio=sum(n for n, _ in partes),
                          de_correlacion=dict(ficheros=esperados.total(), servicio=vistos.total(),
                                              distintos=((esperados-vistos)+(vistos-esperados)).total()))
    rechazos = Counter(dict(m.headers())["error"].decode()[:60] for m in mensajes(RECHAZOS))
    datos[RECHAZOS] = dict(ficheros=leidos-normalizados, servicio=rechazos.total(), motivos=dict(rechazos.most_common(5)))
    return datos


def etapas(doc):
    """Cada etapa con su evidencia, en orden. La v2 las numera, pero no las escribe siempre en el mismo sitio."""
    return [(s["name"], sorted(s["evidence_uids"])) for s in sorted(doc["tfg"]["stages"], key=lambda s: s["order"])]


def campanas(e, banco):
    """P1, P2 y P3 sobre los temas de la v4, y lo que acaba en campaigns_v4."""
    crear(FLUJOS)
    e.dc("up", "-d", "--wait", "--wait-timeout", "160", "flink-jobmanager", "flink-taskmanager")
    (e.carpeta/"flink").mkdir()
    for paso in PASOS:
        lanzar(e.dc, e.carpeta/"flink", paso, *sql(paso))
    e.guardar("campanas", "campanas")
    publicadas = {d["finding_info"]["uid"] for d in (json.loads(m.value()) for m in mensajes(CAMPANAS))}
    esperadas = {d["finding_info"]["uid"]: d for d in leer(banco/"campaigns.jsonl")}
    guardadas = lambda: {u: json.loads(d) for u, d in
                         e.ch.query("SELECT campaign_id, documento FROM campaigns_v4 FINAL").result_rows}
    solo_senales = lambda: (e.carpeta/"campanas.log").read_text().count("solo señales")
    e.esperar(lambda: len(guardadas())+solo_senales() >= len(publicadas), "guardar campañas", 120)
    vistas = guardadas()
    with (e.carpeta/"campaigns.jsonl").open("w", encoding="utf-8") as f:
        f.writelines(json.dumps(d, ensure_ascii=False)+"\n" for _, d in sorted(vistas.items()))
    return dict(ficheros=len(esperadas), publicadas=len(publicadas), solo_senales=solo_senales(), guardadas=len(vistas),
                faltan=sorted(esperadas.keys()-vistas.keys()), sobran=sorted(vistas.keys()-esperadas.keys()),
                con_otras_etapas=sorted(u for u in esperadas.keys() & vistas.keys() if etapas(esperadas[u]) != etapas(vistas[u])))


def iguales(carpeta, banco, caidas=False):
    with entorno(carpeta, 6) as e, ThreadPoolExecutor(1) as aparte:
        e.servicios(6)
        e.guardar("alertas", "alertas", "senales")
        inicio, envio = time.monotonic(), aparte.submit(enviar_banco)
        muertes = matar(e, envio) if caidas else []
        e.esperar(lambda: envio.done() and cola() == 0, "procesar las capturas")
        segundos = round(time.monotonic()-inicio, 1)
        print(f"{envio.result()} registros en {segundos} s", flush=True)
        datos = dict(enviados=envio.result(), segundos=segundos, muertes=muertes, **comparar(e, banco))
        print(json.dumps(datos, ensure_ascii=False, indent=1), flush=True)
        for nombre in [n for n in e.procesos if n.startswith("servicio")]:
            e.procesos.pop(nombre).terminate()   # Deja memoria para Flink
        datos["campanas"] = campanas(e, banco)
    return datos


def patrones(carpeta, banco):
    """Lo que leen los patrones, barajado: las campañas no pueden depender de qué llega antes."""
    with entorno(carpeta, 1) as e:
        p, azar = productor(), random.Random(6)
        for tema, fichero in ((EVENTOS, "events.jsonl"), (EVIDENCIAS, "evidencias.jsonl")):
            todas = (banco/fichero).read_bytes().splitlines()
            azar.shuffle(todas)
            for n, linea in enumerate(todas):
                publicar(p, linea, str(n).encode(), tema=tema)
        for tema, tabla in TABLAS.items():
            filas = [sink_alerts.to_row(a) for a in leer(banco/FICHEROS[tema])]
            e.ch.insert(tabla, filas, column_names=sink_alerts.COLUMNS)
        if p.flush(120):
            raise RuntimeError("Sin entregar")
        return dict(campanas=campanas(e, banco))


def matar(e, envio, veces=12):
    """Cada pocos segundos muere un proceso sin avisar. La mitad de las veces vuelve enseguida, y la otra mitad, cuando ya
    lo han sustituido."""
    azar, muertes = random.Random(6), []
    for i in range(veces):
        time.sleep(azar.uniform(4, 10))
        if envio.done() and cola() == 0:
            break
        nombre = azar.choice([n for n in e.procesos if n.startswith("servicio")])
        muerto = e.procesos.pop(nombre)
        muerto.kill()
        muerto.wait()
        fuera = 14*(i % 2)
        time.sleep(fuera)
        muertes.append(dict(proceso=nombre, segundos_fuera=fuera, cola=cola()))
        e.arrancar(nombre, "detection.v4.servicio", nombre.replace("servicio", "p"))
    return muertes


# Ritmo y capacidad ---------------------------------------------------------------------------------------------

def de_comiset(fichero):
    with gzip.open(fichero, "rb") if str(fichero).endswith(".gz") else open(fichero, "rb") as f:
        for linea in f:
            crudo = {**json.loads(linea), "_tfg_input_format": "comiset"}
            yield event_time(plano(crudo))[0], json.dumps(crudo, ensure_ascii=False).encode()


def apt29(tramo):
    """Tres minutos del segundo día. En medio, el minuto más cargado o el que tiene el segundo más cargado: no coinciden."""
    with open(CORPUS[APT29["2"]], "rb") as f:
        todas = [(event_time(json.loads(linea))[0], linea.rstrip()) for linea in f]
    centro = Counter(ms//tramo for ms, _ in todas).most_common(1)[0][0]*tramo//60_000
    return [(ms, linea) for ms, linea in todas if centro-1 <= ms//60_000 <= centro+1]


IDENTIDAD = "concat(dataset_id, '|', device_hostname, '|', source_channel, '|', toString(record_number))"
TRAMOS = {"apt29-minuto": 60_000, "apt29-segundo": 1000}


def previsto(filas):
    """De qué registro viene cada alerta, cada señal y cada evento que tiene que salir."""
    motor, memoria, avisos, eventos = Motor(CARPETAS), Repetidas(), {}, {}
    for n, (_, linea) in enumerate(filas):
        try:
            salen = procesar(motor, memoria, linea, "ritmo", str(n+1))
        except (UnmappedEvent, ValueError):
            continue
        for tema, clave, valor in salen:
            if tema in TABLAS:
                avisos[json.loads(valor)["alert_id"]] = n
            elif tema == EVENTOS:
                eventos[clave.decode()] = n
    return avisos, eventos


def llegadas(e, tabla, clave):
    return dict(e.ch.query(f"SELECT {clave}, toUnixTimestamp64Milli(min(guardada)) FROM {tabla} GROUP BY 1").result_rows)


def percentiles(ms):
    partes = (("p50", 50), ("p95", 95), ("p99", 99), ("maximo", 100)) if ms else ()   # Un minuto puede no dar alertas
    return dict(n=len(ms), **{k: int(np.percentile(ms, p)) for k, p in partes})


def ritmo(carpeta, entrada, procesos=3):
    """Cada registro sale a su hora. La espera se cuenta desde que tenía que salir hasta que su fila entra en ClickHouse."""
    filas = sorted(apt29(TRAMOS[entrada]) if entrada in TRAMOS else de_comiset(entrada), key=lambda f: f[0])
    (avisos, eventos), claves = previsto(filas), [equipo(linea) for _, linea in filas]
    desde = filas[0][0]
    with entorno(carpeta, procesos) as e, ThreadPoolExecutor(1) as aparte:
        e.servicios(procesos)
        e.guardar("alertas", "alertas", "senales")
        e.guardar("eventos", "eventos")
        time.sleep(5)
        origen = time.time()*1000+1000-desde

        def emitir():
            p, retraso = productor(), 0
            for n, (clave, (ms, linea)) in enumerate(zip(claves, filas), 1):
                if (falta := origen+ms-time.time()*1000) > 0:
                    p.poll(0)
                    time.sleep(falta/1000)
                retraso = max(retraso, time.time()*1000-origen-ms)
                publicar(p, linea, clave, "ritmo", n)
            p.flush(60)
            return retraso
        envio, colas = aparte.submit(emitir), []
        while not envio.done():
            colas.append(cola())
            time.sleep(1)
        fin, ultima = time.time(), cola()
        e.esperar(lambda: cola() == 0, "procesar la cola")
        drenaje = round(time.time()-fin, 2)
        de_avisos = lambda: llegadas(e, "alerts_v4", "alert_id") | llegadas(e, "signals_v4", "alert_id")
        e.esperar(lambda: len(de_avisos()) >= len(avisos) and len(llegadas(e, "events_v4", IDENTIDAD)) >= len(eventos),
                  "guardar", 60)
        vistos, guardados = de_avisos(), llegadas(e, "events_v4", IDENTIDAD)

        def espera(llegan, de):
            return percentiles([llegan[k]-origen-filas[n][0] for k, n in de.items()])
        return dict(registros=len(filas), segundos=round((filas[-1][0]-desde)/1000, 1), procesos=procesos,
                    equipos=len(set(claves)), mayor_segundo=Counter(ms//1000 for ms, _ in filas).most_common(1)[0][1],
                    retraso_del_emisor_ms=int(envio.result()), cola=colas, cola_al_acabar=ultima, drenaje_s=drenaje,
                    iguales=(vistos.keys() == avisos.keys(), guardados.keys() == eventos.keys()),
                    alertas_y_senales=espera(vistos, avisos), eventos=espera(guardados, eventos))


def capacidad(carpeta, *procesos, registros=400_000):
    """Actividad normal de COMISET, sin repetir ningún registro, publicada de golpe."""
    ficheros = sorted((COMISET/"ajuste").rglob("*.jsonl.gz"))
    random.Random(6).shuffle(ficheros)
    lineas_de = [linea for _, linea in islice((fila for f in ficheros for fila in de_comiset(f)), registros)]
    claves, datos = [equipo(linea) for linea in lineas_de], {}
    for cuantos in map(int, procesos or (1, 2, 4, 6)):
        with entorno(carpeta/str(cuantos), 6) as e:
            e.servicios(cuantos)
            e.guardar("eventos", "eventos")
            p, hora, inicio = productor(), time.time(), time.monotonic()
            for n, (clave, linea) in enumerate(zip(claves, lineas_de), 1):
                publicar(p, linea, clave, "capacidad", n)
            p.flush(60)
            del p   # Si sigue vivo, le pide el tema al Redpanda siguiente antes de que se cree
            e.esperar(lambda: cola() == 0, "procesar")
            segundos = time.monotonic()-inicio
            memoria = [int(Path(f"/proc/{q.pid}/statm").read_text().split()[1])*os.sysconf("SC_PAGE_SIZE")//2**20
                       for nombre, q in e.procesos.items() if nombre.startswith("servicio")]
            publicados = {(m.key().decode(), json.loads(m.value())["time"]) for m in mensajes(EVENTOS)}
            filas = f"SELECT {IDENTIDAD}, toUnixTimestamp64Milli(time) FROM events_v4 FINAL"
            e.esperar(lambda: e.ch.query("SELECT count() FROM events_v4 FINAL").result_rows[0][0] >= len(publicados), "guardar", 300)
            ultima = e.ch.query("SELECT toUnixTimestamp64Milli(max(guardada)) FROM events_v4").result_rows[0][0]
            datos[cuantos] = dict(segundos=round(segundos, 1), por_segundo=round(registros/segundos), memoria_mb=max(memoria),
                                   guardado_a_los=round(ultima/1000-hora, 1), eventos=len(publicados),
                                   guardados_iguales=set(e.ch.query(filas).result_rows) == publicados)
            print(cuantos, datos[cuantos], flush=True)
            with lector("lectura") as c:
                partes = [c.get_watermark_offsets(TopicPartition(ENTRADA, i), timeout=15)[1] for i in range(6)]
    return dict(registros=registros, equipos=len(set(claves)), mayor_equipo=Counter(claves).most_common(1)[0][1],
                por_particion=partes, procesos=datos)


def main():
    orden, carpeta, *mas = sys.argv[1:]
    carpeta = Path(carpeta)
    datos = dict(iguales=lambda: iguales(carpeta, Path(*mas)), caidas=lambda: iguales(carpeta, Path(*mas), caidas=True),
                 patrones=lambda: patrones(carpeta, Path(*mas)), ritmo=lambda: ritmo(carpeta, *mas),
                 capacidad=lambda: capacidad(carpeta, *mas))[orden]()
    (carpeta/"resultado.json").write_text(json.dumps(datos, ensure_ascii=False, indent=1)+"\n", encoding="utf-8")
    print(json.dumps(datos, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
