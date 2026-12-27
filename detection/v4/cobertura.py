"""Técnicas de ATT&CK con al menos una regla que la v4 ejecuta, separando las que avisan de las que dejan señal.

  python -m detection.v4.cobertura

detection/coverage_matrix.py, de la v2, cuenta también las reglas de PowerShell, que la v2 no carga. No se corrige
allí porque la v2 está sellada (eval/check_apt3.py): aquí se da la cifra buena de las dos versiones.
"""
from collections import Counter
import json
from pathlib import Path

from detection.coverage_matrix import build_layer
from detection.loader import load_rules, rule_summary
from detection.v4.lote import CARPETAS
from detection.v4.motor import Motor
from pipeline.jobs.detect_job import DEFAULT_RULE_DIRS

SALIDA = Path("eval/resultados/v4")


def tecnicas(fichas):
    return Counter(t for ficha in fichas for t in ficha["techniques"])


def v2(*otras):
    reglas, _ = load_rules([f"data/sigma/rules/windows/{c}" for c in (*DEFAULT_RULE_DIRS, *otras)])
    return tecnicas(map(rule_summary, reglas)), len(reglas)


def main():
    reglas = [r for r, *_ in Motor(CARPETAS).reglas.values()]
    alertas, senales = (tecnicas(r.summary for r in reglas if r.senal is s) for s in (False, True))
    capas = {"alertas": (alertas, "Reglas que avisan."), "senales": (senales, "Reglas que solo dejan una señal.")}
    for nombre, (cuenta, texto) in capas.items():
        capa = build_layer(f"Zenit v4, potencial: {nombre}", f"{texto} La puntuación es el número de reglas de cada técnica.",
                           cuenta, max(cuenta.values()))
        (SALIDA/f"cobertura-{nombre}.json").write_text(json.dumps(capa, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")
    for titulo, (cuenta, n) in {"v2, como la contaba coverage_matrix": v2("powershell"), "v2, las que ejecuta": v2(),
                                "v4, alertas": (alertas, sum(not r.senal for r in reglas)),
                                "v4, alertas y señales": (alertas+senales, len(reglas))}.items():
        print(f"{titulo:38} {n:5} reglas {len(cuenta):4} técnicas")


if __name__ == "__main__":
    main()
