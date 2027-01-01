"""Mide las reglas de Linux con dos conjuntos de técnicas sueltas: Splunk (auditd y Sysmon) y Tracee.

    python -m eval.linux.otros leer splunk|tracee     guarda sus sucesos en data/linux/otros, una vez
    python -m eval.linux.otros medir splunk|tracee

Cada unidad es una captura de una sola técnica. Solo abre las de ajuste de eval/resultados/reparto-e4.csv.
"""
from collections import Counter, defaultdict
import csv
import gzip
import json
from multiprocessing import Pool
import re
import sys
import zipfile

from detection.linux.motor import MotorLinux
from eval.embudo import fila, tabla
from eval.linux.casino import REPARTO
from eval.linux.medir import CARPETAS, EXTERNOS, PROPIAS, SALIDA
from pipeline.normalize import auditd, sysmon_linux
from pipeline.normalize.tracee import Tracee

OTROS = SALIDA/"otros"
SPLUNK = EXTERNOS/"splunk-otras/datasets"
TRACEE = EXTERNOS/"tracee-attack/mitre_art_caldera_linux_tracee_logs.zip"


def de_ajuste(conjunto):
    with REPARTO.open(encoding="utf-8") as f:
        return sorted(x["unidad"] for x in csv.DictReader(f) if x["conjunto"] == conjunto and x["parte"] == "ajuste")


def capturas_splunk():
    """(nombre, técnica, fichero) de cada registro de Linux. El formato se decide por lo que hay dentro."""
    for unidad in de_ajuste("splunk-otras"):
        if not (m := re.search(r"/(T\d{4}(\.\d{3})?)", unidad)):
            continue
        for f in sorted((SPLUNK/unidad).rglob("*")):
            if f.is_file() and f.suffix != ".yml":
                with f.open("rb") as h:
                    cabeza = h.read(4000)
                if b"Linux-Sysmon" in cabeza or b"type=" in cabeza and b"msg=audit" in cabeza:
                    yield f.relative_to(SPLUNK/unidad.split("/")[0]).as_posix(), m[1], f


def capturas_tracee():
    """Una por prueba: T1016-001-2 son todos los ficheros de la segunda prueba de T1016.001."""
    dentro, suyas = defaultdict(list), set(de_ajuste("tracee-attack"))
    with zipfile.ZipFile(TRACEE) as z:
        for n in sorted(z.namelist()):
            if (m := re.match(r"mitre[^/]+/((T\d+(?:-\d{3})?)-\d+)/[^/]+\.log$", n)) and m[2] in suyas:
                dentro[m[1]].append(n)
    return [(prueba, prueba.rsplit("-", 1)[0], nombres) for prueba, nombres in dentro.items()]


def leer(tarea):
    nombre, tecnica, de = tarea
    if isinstance(de, list):
        lector = Tracee(nombre)
        with zipfile.ZipFile(TRACEE) as z:
            eventos = sorted((e for n in de for linea in z.open(n) if (e := lector(linea))), key=lambda e: e["time"])
    else:
        texto = de.read_text(encoding="utf-8", errors="replace")
        eventos = [e for e in (sysmon_linux.normalizar(texto, nombre) if "Linux-Sysmon" in texto[:4000] else
                               auditd.normalizar(texto.splitlines(True), "equipo", nombre)) if e]
    with gzip.open(OTROS/f"{nombre.replace('/', '__')}.jsonl.gz", "wt", encoding="utf-8", compresslevel=3) as f:
        for e in eventos:
            f.write(json.dumps(e, ensure_ascii=False)+"\n")
    return nombre, len(eventos)


def medir(tarea):
    """(nombre, técnica, si se leyó algo, reglas que saltan)."""
    nombre, tecnica, _ = tarea
    motor, salen, leido = MotorLinux(CARPETAS), set(), False
    with gzip.open(OTROS/f"{nombre.replace('/', '__')}.jsonl.gz", "rt", encoding="utf-8") as f:
        for e in map(json.loads, f):
            leido |= e["class_uid"] != 0
            salen |= {r.id for r, _ in motor.detectar(e)}
    return nombre, tecnica, leido, salen


def del_lanzador(capturas):
    """Reglas que saltan en más de la mitad de las capturas: las dispara el programa que lanza las pruebas, no la técnica."""
    veces = Counter(i for *_, salen in capturas for i in salen)
    return {i for i, n in veces.items() if n > len(capturas)/2}


def main(que, conjunto):
    OTROS.mkdir(parents=True, exist_ok=True)
    tareas = sorted(capturas_splunk() if conjunto == "splunk" else capturas_tracee(), key=lambda t: -len(t[2]) if isinstance(t[2], list) else 0)
    with Pool(9 if que == "leer" else 16) as p:
        salen = p.map(leer if que == "leer" else medir, tareas, chunksize=1)
    if que == "leer":
        return print(conjunto, len(salen), "capturas,", sum(n for _, n in salen), "sucesos,", sum(n == 0 for _, n in salen), "vacías")
    reglas, fuera = MotorLinux(CARPETAS).reglas, del_lanzador(salen)
    filas = {n: fila(t, True, leido, [reglas[i] for i in ids-fuera], PROPIAS.as_posix()) for n, t, leido, ids in sorted(salen, key=lambda s: s[0])}
    (SALIDA/f"{conjunto}.json").write_text(json.dumps(filas, ensure_ascii=False), encoding="utf-8")
    print("No cuentan, saltan con cualquier prueba:", [reglas[i].sigma.title for i in sorted(fuera)])
    print(tabla(list(filas.values())))


if __name__ == "__main__":
    main(*sys.argv[1:])
