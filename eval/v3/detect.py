"""Una serie, dos detectores. El resultado previo de APT3 v2 se importa de su corte."""
import argparse
import json
import os

from detection.v3.batch import batch
from eval.metrics import check
from eval.reserve.adapter import OUT as OLD, sha
from eval.reserve.detect import compile_snapshot
from eval.v3.reference import ROOT


def inputs(version):
    folder = ROOT/"inputs"
    names = ["reserve"] if version == "v2" else ["reserve", "caldera", "empire"]
    return [folder/name for name in names]


def run(label, version, workers):
    if not label.isalnum():
        raise ValueError(label)
    os.umask(0o077)
    _, rules = compile_snapshot()
    check("inventario", rules, (OLD/"compiladas.txt").read_text().splitlines())
    index = json.loads((ROOT/"inputs/index.json").read_text())
    for path in inputs(version):
        check("entrada congelada", sha(path), index["hashes"][path.name])
    stats = batch(inputs(version), ROOT/label/version, version, workers)
    check("reglas", stats["rules"], rules)
    check("eventos", stats["counts"], {k: v for k, v in index["counts"].items()
                                      if version == "v3" or k.startswith("splunk-")})


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("label")
    parser.add_argument("version", choices=("v2", "v3"))
    parser.add_argument("--workers", type=int, default=8)
    args = parser.parse_args()
    run(args.label, args.version, args.workers)
