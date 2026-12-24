"""Publica o verifica P10 sin acceso a los servicios ni a los eventos para la comprobación pública."""
import argparse
import csv
import gzip
import hashlib
import io
import json
from pathlib import Path

from eval.metrics import check
from eval.perf.archive import collect, PUBLIC
from eval.perf.inputs import file_hash
from eval.perf.metrics import evaluate

BUNDLE = "p10-muestras.json.gz"


def encoded(value, **kwargs):
    return (json.dumps(value, sort_keys=True, ensure_ascii=False, allow_nan=False, **kwargs)+"\n").encode()


def table(rows):
    out = io.StringIO()
    writer = csv.DictWriter(out, list(rows[0]), lineterminator="\n")
    writer.writeheader()
    writer.writerows(rows)
    return out.getvalue().encode()


def outputs(bundle):
    doc = json.loads(gzip.decompress(bundle))
    check("formato", doc["format"], 1)
    for name in ("subpasos.csv", "subpasos.json"):
        path = PUBLIC/name
        check(name, file_hash(path), doc["versions"]["live"]["files"][str(path)])
    stats, queues, costs, steps = evaluate(doc)
    files = {"p10-colas.csv": table(queues), "p10-recursos.csv": table(costs),
             "p10-subpasos.csv": table(steps), BUNDLE: bundle}
    sha = {k: hashlib.sha256(v).hexdigest() for k, v in files.items()}
    for path in ("eval/perf/archive.py", "eval/perf/report.py", "eval/perf/metrics.py", "docs/f7-p10-metodo.md"):
        sha[path] = file_hash(Path(path))
    check("método", sha["docs/f7-p10-metodo.md"], doc["versions"]["live"]["files"]["docs/f7-p10-metodo.md"])
    for record in doc["versions"].values():
        for path, expected in record["files"].items():
            if path.startswith("eval/perf/"):
                check(path, file_hash(Path(path)), expected)
    gpu = doc["gpu"]
    versions = doc["versions"]["live"]
    results = dict(stats, inputs=doc["inputs"], sha256=sha, base=versions["code"], sigma=versions["sigma"],
                   host={k: versions[k] for k in ("cores", "os", "python", "packages", "images")},
                   inference={k: gpu[k] for k in ("report", "sentences", "techniques", "history_s", "gpu",
                                                  "load_ns", "warmup_ns", "cuda", "torch", "transformers")},
                   endpoints={k: v["path"] for k, v in doc["http"][0].items()})
    files["p10.json"] = encoded(results, indent=2)
    return files


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--series", nargs=3, metavar=("LIVE", "CAPACITY", "EXTRAS"))
    parser.add_argument("--output", type=Path, default=PUBLIC)
    args = parser.parse_args()
    folder = args.output
    if args.check:
        raw = (folder/BUNDLE).read_bytes()
    else:
        folder.mkdir(parents=True, exist_ok=True)
        raw = gzip.compress(encoded(collect(*args.series), separators=(",", ":")), compresslevel=9, mtime=0)
    for name, content in outputs(raw).items():
        target = folder/name
        if args.check:
            check(name, target.read_bytes() == content, True)
        else:
            target.write_bytes(content)
        print(name, hashlib.sha256(content).hexdigest())


if __name__ == "__main__":
    main()
