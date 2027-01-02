"""Prueba el servicio de Linux con Redpanda y Flink de verdad, efímeros: mata a mitad uno de los dos procesos y comprueba que no falta ni sobra nada.

    python -m eval.linux.en_vivo CARPETA_NUEVA [PARTIDA ...]

Publica los registros de CAM-LDS escenario 1 y de unas partidas de ajuste de CasinoLimit como lo haría un agente: un mensaje por
suceso. Compara las alertas, señales y pruebas con las que se calculan aquí, sin Redpanda. Después pasa P1 y P3, y lo guarda todo en
ClickHouse.
"""
import atexit
from collections import Counter, defaultdict
import io
import json
from multiprocessing import Pool
import os
from pathlib import Path
import re
import subprocess as sp
import sys
import time
import zipfile

import clickhouse_connect
from confluent_kafka import Consumer, Producer, TopicPartition
from confluent_kafka.admin import AdminClient, NewTopic

from detection.linux.motor import MotorLinux
from detection.linux.servicio import ENTRADA, GRUPO, Memoria, crear_temas, procesar
from detection.v3.lab import broker, sql
from detection.v4.correlacion import FLUJOS, sql as consulta
from detection.v4.servicio import ALERTAS, CAMPANAS, EVENTOS, EVIDENCIAS, RECHAZOS, SENALES, crear
from eval.linux.casino import CASINO, EQUIPOS, partidas
from eval.linux.medir import EXTERNOS
from pipeline.normalize.auditd import CABECERA, agrupar, epoca

PASOS = "p1_06_flujo", "p1_08_emision", "p3_01_flujo", "p3_03_emision"
SQL = 48125


def cruda(linea):
    m = CABECERA.fullmatch(linea.strip("\r\n "))
    return m and (m["hora"], int(m["serie"]), {"type": m["tipo"], "linea": linea.rstrip("\r\n")})


def sucesos(z, fichero):
    for hora, _, lineas, _ in agrupar(io.TextIOWrapper(z.open(fichero), encoding="utf-8", errors="replace", newline="\n"), leer=cruda):
        if lineas:
            yield epoca(hora)[0], "\n".join(x["linea"] for x in lineas).encode()


def mensajes(elegidas):
    """(captura, equipo, ms, suceso)."""
    with zipfile.ZipFile(EXTERNOS/"cam-lds-v2/scenario_1_sudo_sshkey.zip") as z:
        for n in sorted(z.namelist()):
            if m := re.fullmatch(r".*?([^/]+)/logs/.*audit\.log", n):
                yield from (("CAM-LDS-1", m[1], *s) for s in sucesos(z, n))
    with zipfile.ZipFile(CASINO/"syslogs.zip") as z:
        for p in elegidas:
            for corto, principio in EQUIPOS.items():
                for n in sorted(n for n in z.namelist() if n.startswith(f"syslogs/{p}/{principio}") and n.rsplit("/", 1)[-1].startswith("audit.log")):
                    yield from ((f"CASINO-{p}", f"{p}-{corto}", *s) for s in sucesos(z, n))


def leer(host, tema, aislado="read_committed"):
    c = Consumer({"bootstrap.servers": host, "group.id": "prueba", "enable.auto.commit": False, "isolation.level": aislado, "enable.partition.eof": True})
    partes = list(c.list_topics(tema, timeout=15).topics[tema].partitions)
    c.assign([TopicPartition(tema, i, 0) for i in partes])
    faltan, salen = len(partes), []
    while faltan:
        m = c.poll(30)
        if m is None:
            raise RuntimeError(f"Lectura incompleta de {tema}")
        if m.error():
            faltan -= 1
        else:
            salen.append(m.value())
    c.close()
    return salen


def leidos(host):
    c = Consumer({"bootstrap.servers": host, "group.id": GRUPO, "enable.auto.commit": False})
    n = sum(max(0, p.offset) for p in c.committed([TopicPartition(ENTRADA, i) for i in range(6)], timeout=15))
    c.close()
    return n


def arrancar(nombre, host, carpeta, *orden):
    orden = orden or ("detection.linux.servicio", nombre)
    proceso = sp.Popen([sys.executable, "-m", *orden, "--brokers", host], stdout=(carpeta/f"{nombre}.log").open("w"), stderr=sp.STDOUT)
    atexit.register(proceso.kill)   # Si la prueba falla, que no se quede en marcha
    return proceso


def guardar(dc, host, carpeta, esperadas):
    """Pasa a ClickHouse lo publicado y comprueba que están todas las filas."""
    dc("up", "-d", "--wait", "warehouse")
    for f in sorted(Path("infra/clickhouse/init").glob("0[1238]_*.sql")):
        dc("exec", "-T", "warehouse", "clickhouse-client", "--user", "tfg", "--password", "tfg", "--multiquery", input=f.read_bytes())
    ch = clickhouse_connect.get_client(host="127.0.0.1", port=SQL, username="tfg", password="tfg", database="tfg")
    for temas in (("eventos",), ("alertas", "senales"), ("campanas",)):
        proceso = arrancar("-".join(temas), host, carpeta, "detection.v4.guardar", *temas, "--ch-port", str(SQL))
        limite = time.monotonic()+120
        for tema in temas:
            tabla = dict(eventos="events_v4", alertas="alerts_v4", senales="signals_v4", campanas="campaigns_v4")[tema]
            while (n := ch.query(f"SELECT count() FROM {tabla} FINAL").result_rows[0][0]) != esperadas[tema]:
                if proceso.poll() is not None or time.monotonic() > limite:
                    raise RuntimeError(f"{tabla}: {n} filas de {esperadas[tema]}")
                time.sleep(.5)
            print(f"{tabla}: {n} filas, todas", flush=True)
        proceso.terminate()
        proceso.wait(30)


def esperado(grupo):
    """Lo que tiene que publicar el servicio para un equipo."""
    (dataset, equipo), suyos = grupo
    motor, memoria, salen = MotorLinux(), Memoria(), Counter()
    for ms, suceso in suyos:
        salen.update((tema, identidad(tema, valor)) for tema, _, valor in procesar(motor, memoria, suceso, equipo, dataset, "auditd", ms))
    return salen


def main(carpeta, *elegidas):
    if fuera := set(elegidas)-set(partidas()):
        raise SystemExit(f"No son de ajuste: {fuera}")
    carpeta, grupos, n = Path(carpeta), defaultdict(list), 0
    os.environ["D1_SQL_PORT"] = str(SQL)
    with broker(carpeta, 19594) as (dc, host):
        crear_temas(host)
        crear(AdminClient({"bootstrap.servers": host}), [NewTopic(t, k, 1) for t, k in FLUJOS.items()])
        p = Producer({"bootstrap.servers": host, "enable.idempotence": True, "compression.type": "snappy"})
        for dataset, equipo, ms, suceso in mensajes(elegidas):
            while True:
                try:
                    p.produce(ENTRADA, suceso, equipo.encode(), headers={"dataset_id": dataset, "source": "auditd"}, timestamp=ms)
                    break
                except BufferError:
                    p.poll(.1)
            p.poll(0)
            n += 1
            grupos[dataset, equipo].append((ms, suceso))
        if p.flush(150):
            raise RuntimeError("No se ha publicado todo")
        print("sucesos publicados", n, flush=True)
        inicio, limite = time.monotonic(), time.monotonic()+400
        uno, tres = (arrancar(x, host, carpeta) for x in ("uno", "tres"))
        while leidos(host) < n*.4:
            time.sleep(.5)
            if uno.poll() is not None or tres.poll() is not None or time.monotonic() > limite:
                raise RuntimeError("El servicio no avanza")
        uno.kill()
        uno.wait()
        a_medias = leidos(host)
        dos = arrancar("dos", host, carpeta)
        while leidos(host) < n:
            time.sleep(.5)
            if dos.poll() is not None or tres.poll() is not None or time.monotonic() > limite:
                raise RuntimeError("El servicio no avanza")
        for proceso in (dos, tres):
            proceso.terminate()
            proceso.wait(30)
        print("matado en", a_medias, "de", n, "; segundos en total", round(time.monotonic()-inicio), flush=True)
        with Pool(8) as trabajadores:
            espero = sum(trabajadores.imap_unordered(esperado, grupos.items()), Counter())
        salio = Counter((t, identidad(t, v)) for t in (EVENTOS, ALERTAS, SENALES, EVIDENCIAS, RECHAZOS) for v in leer(host, t))
        for t in (EVENTOS, ALERTAS, SENALES, EVIDENCIAS, RECHAZOS):
            a, b = (Counter({k: v for k, v in c.items() if k[0] == t}) for c in (espero, salio))
            print(f"{t}: {b.total()}, faltan {(a-b).total()}, sobran {(b-a).total()}", flush=True)
        for paso in PASOS:
            sql(dc, carpeta, paso, *consulta(paso))
        crudas = leer(host, CAMPANAS)
        docs = list(map(json.loads, crudas))
        print("campañas", len(docs), "; la mayor ocupa", max(map(len, crudas), default=0), "bytes", flush=True)
        alertas = {uid for t, uid in salio if t == ALERTAS}
        guardar(dc, host, carpeta, dict(
            eventos=sum(t == EVENTOS for t, _ in salio), alertas=len(alertas), senales=sum(t == SENALES for t, _ in salio),
            campanas=sum(any(r["uid"] in alertas for r in d["finding_info"]["related_events"]) for d in docs)))
    for k, v in sorted(Counter((d["tfg"]["pattern_id"], d["tfg"]["dataset_id"]) for d in docs).items()):
        print(*k, v)
    if salio != espero:
        raise SystemExit("El servicio no da lo mismo que el cálculo aparte")


def identidad(tema, valor):
    d = json.loads(valor)
    return (d["tfg"]["dataset_id"], d["device"]["hostname"], d["time"], d["tfg"]["record_number"]) if tema == EVENTOS else \
        d.get("alert_id", str(d)[:200])


if __name__ == "__main__":
    main(*sys.argv[1:])
