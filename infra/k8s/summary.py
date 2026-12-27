"""Extrae las magnitudes reproducibles de los tres informes locales de E5.2c."""
import json
import sys
from pathlib import Path


def summarize(paths):
    result = {}
    manifest = set()
    for name, path in zip(("pilot", "control", "mixed"), paths, strict=True):
        report = json.loads((path / "report.json").read_text())
        if report["scenario"] != name or report["status"] != "verified" or not report["emit"]["timing_valid"]:
            raise ValueError(f"Corrida inválida para {name}")
        if report["queues"]["final_lag"] != 0:
            raise ValueError(f"Cola pendiente en {name}")
        calendar = report["calendar"]
        manifest.add(calendar["manifest_sha256"])
        result[name] = {key: report[key] for key in ("sources", "topics", "d1", "readback", "retention_ms")}
        result[name].update(seconds=calendar["seconds"], speed=calendar["speed"],
                            logical_sha256=report["emit"]["logical_sha256"])
    if len(manifest) != 1:
        raise ValueError("Las ventanas preparadas han cambiado entre corridas")
    for key in ("d1", "sources"):
        a, b = result["control"][key], result["mixed"][key]
        if key == "sources":
            a, b = a["SDWIN-200501225525"], b["SDWIN-200501225525"]
        if a != b:
            raise ValueError(f"Control y mezcla difieren en {key}")
    return result


if __name__ == "__main__":
    print(json.dumps(summarize(map(Path, sys.argv[1:])), indent=2, sort_keys=True, ensure_ascii=False))
