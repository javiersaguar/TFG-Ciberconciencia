"""Detección sobre un lote OCSF cerrado en JSONL. Un evento por línea, sin reformatear."""
from collections import Counter
import hashlib
from itertools import batched
import json
import multiprocessing as mp
import os

from detection.v3.engine import Detector, discovery
from pipeline.jobs.detect_job import DEFAULT_RULE_DIRS, build_alert, compile_rules, evaluate_all, load_rules


def init(compiled, version):
    global engine, rules
    rules = compiled
    engine = Detector(compiled) if version == "v3" else None


def evaluate(lines):
    out = []
    counts = Counter()
    for line in lines:
        raw = line.removesuffix(b"\n")
        obj = json.loads(raw)
        dataset = obj["tfg"]["dataset_id"]
        counts[dataset] += 1
        hits = engine.detect(obj) if engine else evaluate_all(rules, obj)
        if hits:
            fingerprint = hashlib.sha1(raw).hexdigest()
            for rule, fields in hits:
                alert = build_alert(rule, fields, obj, dataset, fingerprint)
                alert["detected_at"] = obj["time"]  # Reloj lógico para el modo por lotes
                if engine:
                    alert["tfg"]["detector"] = "sigma-v3"
                out.append(alert)
    return counts, out


def lines(paths):
    for path in paths:
        with path.open("rb") as stream:
            yield from stream


def batch(paths, folder, version="v3", workers=8):
    if version not in ("v2", "v3") or not 1 <= workers <= 24:
        raise ValueError("Versión o concurrencia no válida")
    if os.getenv("TFG_SIGMA_PALABRAS_CLAVE") is not None:
        raise ValueError("Se requiere la semántica estándar de Sigma")
    folder.mkdir(mode=0o700, parents=True, exist_ok=False)
    loaded, errors = load_rules(["data/sigma/rules/windows/"+d for d in DEFAULT_RULE_DIRS])
    compiled = compile_rules(loaded)
    if errors or not compiled or len(loaded) != len(compiled):
        raise ValueError(f"Reglas incompletas {len(loaded)}, {len(compiled)}, {len(errors)} errores")
    counts, ids, alerts = Counter(), set(), []
    with mp.get_context("fork").Pool(workers, initializer=init, initargs=(compiled, version)) as pool:
        with (folder/"alerts.jsonl").open("xb") as stream:
            for n, (totals, hits) in enumerate(pool.imap(evaluate, batched(lines(paths), 256)), 1):
                counts.update(totals)
                for a in hits:
                    if a["alert_id"] in ids:
                        raise ValueError("Evento repetido en la entrada normalizada")
                    ids.add(a["alert_id"])
                    stream.write(json.dumps(a, ensure_ascii=False).encode()+b"\n")
                    if version == "v3":
                        alerts.append(a)
                if n % 100 == 0:
                    print(version, counts.total(), flush=True)
    stats = dict(version=version, counts=counts, alerts=len(ids),
                 rules=sorted(c.summary["rule_id"] for c in compiled))
    with (folder/"p4.jsonl").open("x") as sink:
        for doc in discovery(alerts):
            print(json.dumps(doc, sort_keys=True, ensure_ascii=False), file=sink)
    (folder/"batch.json").write_text(json.dumps(stats, sort_keys=True, indent=2)+"\n")
    return stats
