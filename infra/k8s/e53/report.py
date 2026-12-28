"""Validar las dos comprobaciones cortas y emitir un resumen sin identificadores del clúster."""
import argparse
import hashlib
import json
from pathlib import Path

import yaml


def require(condition, detail):
    if not condition:
        raise ValueError(detail)


def read_lag(path, metric, expected):
    # Puede haber lecturas transitorias mientras aparece la métrica o se vacía la cola.
    row = path.read_text().splitlines()[-1].split()
    require(row[:3] == ["KEDA", metric, "lag"] and len(row) == 4 and float(row[3]) == expected, path)
    return int(float(row[3]))


def report(folder, partitions, readers, automatic):
    hashes = {}
    for name in ("bus.yaml", "detector.yaml"):
        hashes[name] = hashlib.sha256((folder / name).read_bytes()).hexdigest()
    require((folder / "manifests.sha256").read_text().splitlines() ==
            [f"{value}  {key}" for key, value in hashes.items()], "Han cambiado los manifiestos")
    setup = json.loads((folder / "prepare.log").read_text())
    require(setup == {"input": "raw.host.windows", "memory": "det.memory.v4",
                      "partitions": partitions, "sent": 48}, "Preparación incorrecta")
    data = json.loads((folder / "verification.log").read_text())
    members = data.pop("members")
    require(len(members) == readers and all(members) and
            sorted(p for member in members for p in member) == list(range(partitions)), "Reparto incompleto")
    require(data == {"group": "zenit-v4", "committed": [48 // partitions] * partitions,
                     "unique": 48, "rejected": 0}, "Resultado incompleto")
    result = {**setup, **data, "partitions_per_reader": sorted(map(len, members)), "sha256": hashes}
    if automatic:
        hpa = yaml.safe_load((folder / "hpa.yaml").read_text())["spec"]
        require(hpa["scaleTargetRef"] == {"apiVersion": "apps/v1", "kind": "StatefulSet", "name": "servicio"}
                and (hpa["minReplicas"], hpa["maxReplicas"]) == (readers, partitions), "Destino o límites del HPA")
        metric, = hpa["metrics"]
        external = metric["external"]
        name = external["metric"]["name"]
        require(name == "s0-kafka-raw-host-windows" and metric["type"] == "External"
                and external["target"] == {"type": "AverageValue", "averageValue": "100"}, "Métrica inesperada")
        result["hpa"] = {"min": hpa["minReplicas"], "max": hpa["maxReplicas"], "metric": name,
                         "target": int(external["target"]["averageValue"]),
                         "initial_lag": read_lag(folder / "initial.log", name, 48),
                         "final_lag": read_lag(folder / "final.log", name, 0)}
    return result


def summarize(root):
    fixed, keda = root / "fija", root / "cola"
    image = (fixed / "detector.id").read_text().strip()
    require(image.startswith("sha256:") and image == (keda / "detector.id").read_text().strip(),
            "Las dos pruebas deben usar la misma imagen")
    return {"fixed": report(fixed, 3, 2, False), "keda": report(keda, 6, 1, True)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path, nargs="?", default=Path("data/e53"))
    print(json.dumps(summarize(parser.parse_args().folder), indent=2, sort_keys=True))
