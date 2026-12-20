"""Compara dos ejecuciones verificadas, excluyendo tiempos de proceso e identificadores de sesión."""
import argparse
import json
from pathlib import Path


def compare_runs(first, second):
    if first.resolve() == second.resolve():
        raise ValueError("Se necesitan dos carpetas de ejecución distintas")
    def load(directory, file):
        return json.loads((directory / file).read_text())

    a, b = [load(d, "result.json") for d in (first, second)]
    if not all(r.get("status") == "verified" for r in (a, b)):
        raise ValueError("Falta validación de una ejecución")
    files = ("analysis_versions.json", "campaigns.json", "oracle.json", "differences.json", "routes.json",
             "incidents.json", "view.json", "clock.json", "metrics.json")
    differences = [name for name in files if load(first, name) != load(second, name)]
    if a["sha256"] != b["sha256"] or differences:
        raise ValueError(f"Resultados distintos. Revisar {differences} y result.json")
    return a["sha256"]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("first", type=Path)
    parser.add_argument("second", type=Path)
    args = parser.parse_args()
    print("Resultados coincidentes:", compare_runs(args.first, args.second))
