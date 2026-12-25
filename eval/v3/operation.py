"""Coste en operación de los cambios de v3 sobre el corte histórico. Solo lectura, sin Docker.

Se añadió después de leer la primera serie. Describe el filtro de servicio por separado y el volumen de P4.
"""
import argparse
from collections import Counter
import json

from detection.v3.engine import discovery, eligible
from eval.metrics import check
from eval.reserve.adapter import content, emit
from eval.reserve.detect import compile_snapshot
from eval.run_evaluation import Sources, digest, population, read_version
from eval.substeps import connect
from eval.v3.reference import OUT


def count(alerts, campaigns):
    """Unidades de revisión de P2, con una unidad por campaña y otra por alerta suelta."""
    ids = {a["alert_id"] for a in alerts}
    used = {uid for c in campaigns for uid in c["related_event_uids"]} & ids
    return dict(alerts=len(ids), evidence=len(used), campaigns=len(campaigns),
                units=len(ids)-len(used)+len(campaigns))


def evaluate():
    sources = Sources()
    with connect() as db:
        truth, _, groups = population(sources, db)
        _, _, campaigns, labels, _ = read_version(sources, db, "v2", truth)
        alerts = [json.loads(v) for v, in db.query(
            "SELECT raw FROM tfg.alerts_v2 FINAL ORDER BY time, alert_id").result_rows]
    check("tamaño", len(alerts), 6927)
    compile_snapshot()
    from eval.reserve.detect import RULES
    services = {r.summary["rule_id"]: r.rule.logsource.service for r in RULES}
    kept = [a for a in alerts if eligible(services[a["rule_id"]], a["source_event"]["channel"])]
    ids = {a["alert_id"] for a in kept}
    removed = [a for a in alerts if a["alert_id"] not in ids]
    evidence = {uid: c["campaign_id"] for c in campaigns for uid in c["related_event_uids"]}
    touched = {evidence[a["alert_id"]] for a in removed if a["alert_id"] in evidence}

    history = json.loads((OUT/"history.json").read_text())
    rows = {a["alert_id"]: a for a in alerts}
    causes = {}
    for c in campaigns:
        case = history["cases"].get(c["campaign_id"])
        if c["pattern_id"] != "P1" or case["candidate"]:
            continue
        found = [rows[k] for k in c["related_event_uids"] if k in rows and k in ids]
        if len({a["rule_id"] for a in found}) < 2:
            cause = "una sola regla"
        elif len({a["event_hash"] for a in found}) < 2:
            cause = "un solo evento"
        else:
            cause = "sin acceso, fichero ni limpieza"
        causes.setdefault(labels[c["campaign_id"]], Counter())[cause] += 1

    p4 = list(discovery(kept))
    origin = Counter(groups[d["tfg"]["dataset_id"]] for d in p4)
    captures = {}
    for d in p4:
        captures.setdefault(groups[d["tfg"]["dataset_id"]], set()).add(d["tfg"]["dataset_id"])
    lab = Counter(d["tfg"]["dataset_id"] for d in p4 if groups[d["tfg"]["dataset_id"]] == "fa_vm")
    titles = {k: Counter(e["name"] for d in p4 if d["tfg"]["dataset_id"] == k
                         for e in d["finding_info"]["related_events"]) for k in lab}
    benign = [a for a in kept if groups[a["tfg"]["dataset_id"]] == "fa_benigno"]
    return dict(
        archive=digest(alerts),
        service=dict(removed=Counter(a["rule_title"] for a in removed), touched=sorted(touched),
                     before=count(alerts, campaigns), after=count(kept, campaigns)),
        p1_lost={k: v for k, v in sorted(causes.items())},
        p4=dict(total=len(p4), lab=lab, lab_rules=titles, by_origin=origin, captures={k: len(v) for k, v in captures.items()},
                population=Counter(groups.values()), benign_alerts=len(benign)))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    result = evaluate()
    print(json.dumps(result, indent=1, ensure_ascii=False))
    emit(OUT/"operation.json", content(result), parser.parse_args().check)
