"""Pasa P1 y P3 por las alertas de Linux, con las mismas consultas de Flink que en Windows, y dice qué campañas salen.

    python -m eval.linux.patrones CARPETA_NUEVA [evaluacion]

Lee CAM-LDS escenario 1 y las partidas de ajuste de CasinoLimit, que deja antes eval.linux.casino. Levanta Flink y Redpanda
efímeros. Cada captura entra tres veces, con otro dataset_id, para comparar qué se le da al patrón.
"""
from collections import Counter, defaultdict
import gzip
import hashlib
import io
import json
from pathlib import Path
import re
import sys
import zipfile

from confluent_kafka import Consumer, Producer, TopicPartition

from detection.linux.motor import MotorLinux
from detection.v3.lab import TOPICS, broker, sql
from detection.v4.correlacion import sql as consulta
from eval.linux.casino import alerta
from eval.linux.medir import CARPETAS, DE_TODO, EXTERNOS, PROPIAS, SALIDA, pasos_de, registros
from pipeline.jobs.sink_campaigns import validar
from pipeline.normalize import auditd


PASOS = "p1_06_flujo", "p1_08_emision", "p3_01_flujo", "p3_03_emision"
ETAPAS_P3 = [re.compile(rf"(^|,)T({t})") for t in (
    "1548|1134|1055|1068", "1087|1033|1082|1016|1069|1018|1057|1083|1049|1007|1012|1135|1201|1615", "1547|1543|1053|1546|1037|1136")]
ANCLAS = re.compile(r"(^|,)T(1548|1134|1055|1068|1003)")   # Con lo que empieza una campaña: una escalada en P3, unas credenciales en P1
# Una señal acompaña, pero no abre una campaña: usar sudo a diario es «T1548» y cualquier administrador abriría una.
VARIANTES = {
    "publicas": lambda a, señal, propia: not propia,
    "todas": lambda a, señal, propia: True,
    "ancla-avisa": lambda a, señal, propia: not (señal and ANCLAS.search(",".join(a["attack"]["technique_ids"]))),
}


def cam_lds(nombre="scenario_1_sudo_sshkey"):
    """Las alertas de auditd de la víctima y del resto de equipos, y el tramo del ataque."""
    motor, salen = MotorLinux(CARPETAS), []
    with zipfile.ZipFile(EXTERNOS/"cam-lds-v2"/f"{nombre}.zip") as z:
        pasos = pasos_de(z, nombre)
        dia = pasos[0]["time"]//86_400_000*86_400_000
        for equipo in sorted({m[1] for n in z.namelist() if (m := re.fullmatch(r".*?([^/]+)/logs/.*audit\.log", n))}):
            for fichero, de_auditd in registros(z, equipo, re.compile(r".*?([^/]+)/logs/.*")):
                if de_auditd:
                    for e in auditd.normalizar(io.TextIOWrapper(z.open(fichero), encoding="utf-8", errors="replace", newline="\n"), equipo, nombre):
                        if e and dia <= e["time"] < dia+86_400_000:
                            for r, c in motor.detectar(e):
                                a = alerta(r, c, e, "CAM-LDS-1")
                                a["tfg"]["dataset_id"] = "CAM-LDS-1"
                                salen.append(a)
    return salen, (pasos[0]["time"], pasos[-1]["time"]+60_000)


def sin_repetir(alertas, cada=60_000):
    """El mismo aviso en el mismo equipo, una vez por minuto. Un programa en bucle da 100.000 iguales, y una campaña con todos
    sus avisos pasa de 1 MB, que es lo más que admite un mensaje del bus."""
    ultimo = {}
    for a in sorted(alertas, key=lambda a: a["time"]):
        k = a["tfg"]["dataset_id"], a["device"]["hostname"], a["rule_id"]
        if k not in ultimo or a["time"]-ultimo[k] >= cada:
            ultimo[k] = a["time"]
            yield a


def copias(alertas, señales, propias):
    """Cada alerta, una vez por variante, con identificadores distintos: el patrón quita los repetidos por alert_id."""
    for a in alertas:
        if a["rule_id"] == DE_TODO:
            continue
        for v, entra in VARIANTES.items():
            if entra(a, a["rule_id"] in señales, a["rule_id"] in propias):
                yield dict(a, alert_id=hashlib.sha1(f"{a['alert_id']}|{v}".encode()).hexdigest(),
                           tfg=dict(a["tfg"], dataset_id=f"{a['tfg']['dataset_id']}|{v}"))


def esperadas(alertas):
    """Las campañas que deben salir, calculadas aquí con las reglas de P1 y P3, para comprobar las de Flink."""
    vistas, flujo = set(), defaultdict(list)
    for a in alertas:
        if a["alert_id"] in vistas:
            continue
        vistas.add(a["alert_id"])
        tecnicas, k = ",".join(a["attack"]["technique_ids"]), (a["tfg"]["dataset_id"], a["device"]["hostname"])
        if "T1003" in tecnicas or "T1070" in tecnicas:
            flujo["P1", *k].append((a["time"], 0 if "T1003" in tecnicas else 1))
        flujo["P3", *k] += [(a["time"], n) for n, etapa in enumerate(ETAPAS_P3) if etapa.search(tecnicas)]
    salen = set()
    for (patron, *k), pruebas in flujo.items():
        tramos = []
        pruebas.sort()
        for (t, x), (u, y) in zip(pruebas, pruebas[1:]):
            if 0 in (x, y) and (u-t)//1000 <= 600:   # 0 es la etapa que ancla: credenciales en P1 y escalada en P3
                vale = patron == "P1" or x != y
                if tramos and t-tramos[-1][1] <= 600_000:
                    tramos[-1] = [tramos[-1][0], u, tramos[-1][2] or vale]
                else:
                    tramos.append([t, u, vale])
        salen |= {(patron, *k, t, u) for t, u, vale in tramos if vale}
    return salen


def publicar(host, alertas):
    fallos, p = [], Producer({"bootstrap.servers": host, "enable.idempotence": True, "compression.type": "snappy"})
    n = 0
    for n, a in enumerate(alertas, 1):
        while True:
            try:
                p.produce("det.alerts", key=a["device"]["hostname"].encode(), value=json.dumps(a).encode(), timestamp=a["time"],
                          on_delivery=lambda e, _: fallos.append(str(e)) if e else None)
                break
            except BufferError:
                p.poll(.1)
        p.poll(0)
    if p.flush(150) or fallos:
        raise RuntimeError(fallos[:2])
    return n


def leer(host, tema="det.campaigns"):
    c, docs = Consumer({"bootstrap.servers": host, "group.id": "linux", "enable.auto.commit": False}), []
    partes = [TopicPartition(tema, i, 0) for i in range(TOPICS[tema])]
    total = sum(c.get_watermark_offsets(t, timeout=15)[1] for t in partes)
    c.assign(partes)
    while len(docs) < total:
        m = c.poll(30)
        if m is None or m.error():
            raise RuntimeError("Lectura incompleta")
        docs.append(validar(json.loads(m.value())))
    c.close()
    return docs


def main(carpeta, parte="", puerto=19593):
    nombre = f"-{parte}" if parte else ""
    reglas = MotorLinux(CARPETAS).reglas
    señales = {i for i, r in reglas.items() if r.senal}
    propias = {i for i, r in reglas.items() if PROPIAS.as_posix() in r.fichero}
    alertas, tramo = ([], None) if parte else cam_lds()
    for f in sorted((SALIDA/f"casino{nombre}").glob("*.jsonl.gz")):
        with gzip.open(f, "rt", encoding="utf-8") as lineas:
            alertas += map(json.loads, lineas)
    todas = len(alertas)
    alertas = list(sin_repetir(alertas))
    print("alertas", todas, "sin repetidos", len(alertas), flush=True)
    carpeta = Path(carpeta)
    with broker(carpeta, puerto) as (dc, host):
        n = publicar(host, copias(alertas, señales, propias))
        print("alertas publicadas", n, flush=True)
        for paso in PASOS:
            sql(dc, carpeta, paso, *consulta(paso, temas=False))
        docs = leer(host)
    de_flink = {(d["tfg"]["pattern_id"], d["tfg"]["dataset_id"], d["tfg"]["devices"][0]["hostname"], d["start_time"], d["end_time"]) for d in docs}
    if de_flink != esperadas(copias(alertas, señales, propias)):
        raise RuntimeError("Flink y el cálculo aparte no dan las mismas campañas")
    (SALIDA/f"patrones{nombre}.json").write_text(json.dumps(dict(tramo_cam_lds=tramo, publicadas=n, campanas=docs), ensure_ascii=False), encoding="utf-8")
    for k, v in sorted(Counter((d["tfg"]["pattern_id"], d["tfg"]["dataset_id"].split("|")[1], d["tfg"]["dataset_id"][:3]) for d in docs).items()):
        print(*k, v)


if __name__ == "__main__":
    main(*sys.argv[1:])
