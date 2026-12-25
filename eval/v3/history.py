"""Control retrospectivo P1 y P4. Solo lee las alertas persistidas en el corte de F7."""
import argparse
from collections import Counter
import json
import os
import secrets

from detection.v3.engine import discovery, eligible
from detection.v3.flink import BASE, init_sql, job_sql
from detection.v3.lab import STEPS, broker, read, send, sql
from eval.metrics import check
from eval.reserve.adapter import content, emit
from eval.reserve.detect import compile_snapshot
from eval.run_evaluation import Sources, digest, population, read_version
from eval.substeps import connect
from eval.v3.reference import OUT, ROOT


def evaluate():
    os.umask(0o077)
    sources = Sources()
    with connect() as db:
        truth, _, _ = population(sources, db)
        _, _, rows, labels, uncertain = read_version(sources, db, "v2", truth)
        alerts = [json.loads(v) for v, in db.query(
            "SELECT raw FROM tfg.alerts_v2 FINAL ORDER BY time, alert_id").result_rows]
    check("tamaño", len(alerts), 6927)
    before = {c["campaign_id"]: c["related_event_uids"] for c in rows if c["pattern_id"] == "P1"}
    check("P1", len(before), 41)
    compile_snapshot()
    from eval.reserve.detect import RULES
    services = {r.summary["rule_id"]: r.rule.logsource.service for r in RULES}
    subset = [a for a in alerts if eligible(services[a["rule_id"]], a["source_event"]["channel"])]
    result = dict(archive=digest(alerts), alerts=len(alerts), kept=len(subset), p4=len(list(discovery(subset))))
    retained = {a["alert_id"] for a in alerts}
    missing = {uid: [key for key in ids if key not in retained] for uid, ids in before.items()}
    result["unavailable"] = {uid: ids for uid, ids in missing.items() if ids}
    rerun = {}
    for version, batch in (("v2", alerts), ("v3", subset)):
        folder = ROOT/("history"+version+secrets.token_hex(4))
        folder.mkdir(mode=0o700)
        with (folder/"alerts.jsonl").open("x") as stream:
            for a in batch:
                print(json.dumps(a), file=stream)
        with broker(folder/"flink", 49238) as (dc, host):
            send(host, [], folder, dict(counts={}, alerts=len(batch)))
            for step in STEPS[:2]:
                init = init_sql("p1") if version == "v3" else (BASE/"p1_comun.sql").read_text()
                job = job_sql(step) if version == "v3" else (BASE/(step+".sql")).read_text()
                sql(dc, folder, step, init, job)
            counts, docs, _ = read(host, version)
            check("entradas", counts["det.alerts"], len(batch))
        actual = {d["finding_info"]["uid"]: sorted(e["uid"] for e in d["finding_info"]["related_events"])
                  for d in docs}
        check("campañas sin duplicados", len(actual), len(docs))
        if version == "v2":
            available = {k: [uid for uid in ids if uid in retained] for k, ids in before.items()}
            check("réplica sobre alertas conservadas", actual == available, True)
            rerun = actual
        else:
            result["replay_overlap"] = sum(rerun.get(k) == v for k, v in actual.items())
        print(version, len(actual), len(actual.keys()-before.keys()), len(before.keys()-actual.keys()), flush=True)
        emit(folder/"cases.json", content(actual))
        same = {k for k, v in actual.items() if before.get(k) == v}
        result[version] = dict(total=len(actual), unchanged=len(same),
                               labels=Counter(labels[k] for k in same),
                               needs_review=len(actual)-len(same),
                               missing=Counter(labels[k] for k in before.keys()-actual.keys()),
                               uncertain=len(same & uncertain), evidence=digest(actual))
    result["archive_labels"] = Counter(labels[k] for k in before)
    result["cases"] = {k: dict(label=labels[k], uncertain=k in uncertain,
                           archived=len(ids), replay=len(rerun.get(k, [])), candidate=len(actual.get(k, [])),
                           identical=actual.get(k) == ids)
                       for k, ids in sorted(before.items())}
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    result = evaluate()
    print(result["v2"], result["v3"])
    emit(OUT/"history.json", content(result), args.check)
