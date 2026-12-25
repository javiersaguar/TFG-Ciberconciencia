"""Mide Sigma sobre todas las líneas con los mismos componentes de producción, sin publicar en F3."""
import argparse
from collections import Counter
import hashlib
from itertools import batched
import json
import multiprocessing as mp
import os
from pathlib import Path

from eval.metrics import check
from eval.reserve.adapter import (CASES, OUT, WORK, content, emit, events, normalized, read_csv, sha)
from eval.reserve.reference import audit
from pipeline.jobs.detect_job import DEFAULT_RULE_DIRS, build_alert, compile_rules, evaluate_all, load_rules
from pipeline.normalize.registry import UnmappedEvent

RULES = None
FREEZE = "0648f4dc27f4b761fd439501d87cc021e8c6322c"


def compile_snapshot():
    global RULES
    ref = json.loads((OUT/"referencia.json").read_text())
    for name, value in audit().items():
        check(name, value, ref[name])
    for name in ("planes.csv", "evidencias.csv"):
        check(name, sha(OUT/name), ref[name])
    if os.getenv("TFG_SIGMA_PALABRAS_CLAVE") is not None:
        raise ValueError("Se requiere la configuración v2 por defecto")
    rules, errors = load_rules([f"data/sigma/rules/windows/{name}" for name in DEFAULT_RULE_DIRS])
    check("errores de carga", errors, [])
    RULES = compile_rules(rules)
    ids = sorted(r.summary["rule_id"] for r in RULES)
    check("reglas activas", len(ids), 2093)
    return ref, ids


def encode(obj):
    return json.dumps(obj, ensure_ascii=False).encode()


def evaluate(batch):
    case, records = batch
    results = []
    for line, event in records:
        try:
            obj = normalized(case, line, event)
        except UnmappedEvent as exc:
            results.append((line, None, str(exc), []))
            continue
        raw = encode(obj)
        fingerprint = hashlib.sha1(raw).hexdigest()
        hits = []
        for rule, matched in evaluate_all(RULES, obj):
            alert = build_alert(rule, matched, obj, obj["tfg"]["dataset_id"], fingerprint)
            # La hora de observación no es una variable de este ensayo de cobertura.
            alert["detected_at"] = obj["time"]
            hits.append(alert)
        results.append((line, raw, None, hits))
    return results


def detect(folder, case, ref, pool):
    selected = {int(r["line"]): r for r in read_csv(OUT/"evidencias.csv") if r["case"] == case}
    manifest, rejected, seen = {}, Counter(), set()
    n = 0
    batches = ((case, batch) for batch in batched(events(case), 256))
    with (folder/f"{case}.events").open("xb") as data, (folder/f"{case}.alerts").open("xb") as alerts:
        for batch in pool.imap(evaluate, batches):
            for line, raw, error, hits in batch:
                n += 1
                check("ordinal", line, n)
                if line in selected:
                    manifest[str(line)] = dict(error=error, sha1=hashlib.sha1(raw).hexdigest() if raw else "",
                                               alerts=sorted(a["alert_id"] for a in hits))
                if raw is None:
                    rejected[error] += 1
                    continue
                data.write(raw+b"\n")
                for a in hits:
                    check("alerta duplicada", a["alert_id"] in seen, False)
                    seen.add(a["alert_id"])
                    alerts.write(encode(a)+b"\n")
            if n % 25600 == 0:
                print(folder.name, case, n, flush=True)
    check("total", n, ref["lines"])
    check("descartes", dict(rejected), ref["rejected"])
    check("evidencias", len(manifest), len(selected))
    print(folder.name, case, n, "registros y", len(seen), "alertas", flush=True)
    return dict(lines=n, normalized=n-rejected.total(), alerts=len(seen), evidence=manifest,
                events_sha256=sha(folder/f"{case}.events"), alerts_sha256=sha(folder/f"{case}.alerts"))


def run(label, workers):
    if not label.isalnum() or not 1 <= workers <= 24:
        raise ValueError("Nombre alfanumérico y entre 1 y 24 procesos")
    os.umask(0o077)
    folder = WORK/label
    folder.mkdir(exist_ok=False, parents=True)
    ref, rules = compile_snapshot()
    result = dict(freeze=FREEZE, rules=rules)
    # Linux/WSL. Solo se comparte la compilación, los procesos reciben copias de los registros.
    with mp.get_context("fork").Pool(workers) as pool:
        for case in CASES:
            result[case] = detect(folder, case, ref[case], pool)
    emit(folder/"sigma.json", content(result))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("label")
    parser.add_argument("--workers", type=int, default=8)
    args = parser.parse_args()
    run(args.label, args.workers)
