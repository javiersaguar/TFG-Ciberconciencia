"""Reparte los conjuntos descargados el 01-01-2027 entre ajuste y evaluación, antes de mirar ningún resultado.

Cada unidad (una partida, una técnica) va entera a un lado, según la huella SHA-256 de su nombre: no se puede elegir.
Lo que es una historia completa se reserva para evaluar. Se ejecuta una vez; la lista queda en eval/resultados/reparto-e4.csv.

    python -m eval.reparto
"""
import csv
import hashlib
from pathlib import Path
import re
import zipfile

EXTERNOS = Path("data/external")
DESTINO = Path("eval/resultados/reparto-e4.csv")
ENTEROS = {"flaws-cloud/hasta 2018": "ajuste", "flaws-cloud/desde 2019": "evaluación", "invictus-aws": "evaluación",
           "invictus-o365": "evaluación", "aincepcion-sl100": "sin decidir"}


def lado(conjunto, unidad):
    return "ajuste" if hashlib.sha256(f"{conjunto}/{unidad}".encode()).digest()[0] < 128 else "evaluación"


def unidades():
    with zipfile.ZipFile(EXTERNOS/"casinolimit/syslogs.zip") as z:
        yield from (("casinolimit", m[1]) for n in z.namelist() if (m := re.match(r"syslogs/([^/]+)/", n)))
    with zipfile.ZipFile(EXTERNOS/"tracee-attack/mitre_art_caldera_linux_tracee_logs.zip") as z:   # La técnica, sin el número de prueba
        yield from (("tracee-attack", m[1]) for n in z.namelist() if (m := re.match(r"mitre[^/]+/(T\d+(?:-\d{3})?)-\d+/", n)))
    for f in (EXTERNOS/"splunk-otras/datasets").glob("*/*/"):
        yield "splunk-otras", f.relative_to(EXTERNOS/"splunk-otras/datasets").as_posix()
    for f in (EXTERNOS/"macos-attack-dataset").glob("*/*.json"):
        yield "macos-attack-dataset", f.relative_to(EXTERNOS/"macos-attack-dataset").as_posix()


def main():
    filas = [(*c.partition("/")[::2], donde) for c, donde in ENTEROS.items()] + [(c, u, lado(c, u)) for c, u in set(unidades())]
    with DESTINO.open("w", encoding="utf-8", newline="") as f:
        salida = csv.writer(f, lineterminator="\n")
        salida.writerow(("conjunto", "unidad", "parte"))
        salida.writerows(sorted(filas))


if __name__ == "__main__":
    main()
