"""Contrasta dos preparaciones independientes y los calendarios completos sin enviar tráfico."""
import argparse
import os
from pathlib import Path

from .common import HOURS, ROOT, read, require, save, sha
from .run import run


def compare(first, second):
    require(first.resolve() != second.resolve(), "Usar dos preparaciones distintas")
    a, b = [read(folder / "manifest.json") for folder in (first, second)]
    for key in ("schema", "date", "timezone", "series", "control", "totals"):
        require(a[key] == b[key], f"No se repite {key}")
    require(len(a["series"]) == 26, "Faltan series")
    for info in [a["control"], *a["series"]]:
        file = info["file"]
        require(Path(file).name == file, "Ruta de serie no válida")
        require(sha(second / file) == info["sha256"], f"No se repite {file}")
    # run comprueba las huellas de la primera preparación al abrir cada hora.
    return a


def check(first, second, folder):
    manifest = compare(ROOT / first, ROOT / second)
    folder.mkdir(parents=True, exist_ok=False)
    results = {}

    def calendar(key, prepared, hour, speed=1, hosts=13, start=0, seconds=3600, mode="mixed"):
        args = argparse.Namespace(prepared=prepared, hour=hour, mode=mode, start=start,
                                  seconds=seconds, seed=5202, hosts=hosts, speed=speed,
                                  broker=None, topic=None)
        result = run(args)
        require(result["duration_ns"] == seconds * 10**9 // speed, "Duración de reloj incorrecta")
        results[key] = result["logical_sha256"]
        save(folder / f"{key}.json", result)
        print(key, result["sends"], results[key], flush=True)

    for hour in HOURS:
        calendar(f"h{hour}", first, hour)
    calendar("double", second, 6, speed=2)
    require(results["h6"] == results["double"], "Cambio de identidad al acelerar")
    calendar("control", first, 6, mode="control")
    calendar("pilot", first, 6, start=600, seconds=10)
    calendar("replicas", first, 6, hosts=50, start=600, seconds=10)
    calendar("replicas-repeat", second, 6, hosts=50, start=600, seconds=10)
    require(results["replicas"] == results["replicas-repeat"], "Cambio de réplicas")
    totals = {h: {key: value for key, value in stats.items() if key != "per_second"}
              for h, stats in manifest["totals"].items()}
    save(folder / "summary.json", dict(status="verified", totals=totals, calendar_sha256=results,
                                       control_sha256=manifest["control"]["logical_sha256"]))


if __name__ == "__main__":
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("first")
    parser.add_argument("second")
    parser.add_argument("folder", type=Path)
    args = parser.parse_args()
    check(args.first, args.second, args.folder)
