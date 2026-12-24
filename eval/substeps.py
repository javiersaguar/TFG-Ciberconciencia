"""P4. Cruce de originales fijados con las salidas históricas de Zenit en modo de lectura."""
import argparse
import csv
import hashlib
import io
import json
import os
from collections import Counter, defaultdict
from pathlib import Path

import clickhouse_connect

from cti.attack_ids import AttackIds, PAQUETE
from detection.evaluator import compile_rules
from detection.loader import load_rules
from eval.apt29_reference import DAYS, REF, WORK, inventory, usable
from eval.metrics import DRAWS, SEED, check, summarize
from eval.run_evaluation import Sources, TRUTH, digest, population, read_version
from pipeline.jobs.detect_job import DEFAULT_RULE_DIRS

ORIGINALS = "8943e6e99a1b420c6ef31fd39fff77986ab7c33f595a7bbc937f5305d3ec879e"
OUT = Path("eval/resultados")


def connect():
    return clickhouse_connect.get_client(
        host=os.getenv("CH_HOST", "localhost"), port=int(os.getenv("CH_PORT", "8123")),
        username=os.getenv("CH_USER", "tfg"), password=os.getenv("CH_PASSWORD", "tfg"),
        database="tfg", settings={"readonly": 1})


def specific(sources, client):
    base = Path("data/sigma/rules/windows")
    cited = [p for p in sorted(Path("data/sigma").rglob("*.yml"))
             if "detection-hackathon-apt29" in p.read_text(encoding="utf-8").lower()]
    windows = [p for p in cited if p.is_relative_to(base)]
    paths = [p for p in windows if any(p.is_relative_to(base / d) for d in DEFAULT_RULE_DIRS)]
    for p in cited:
        sources.read(p)
    rules, errors = load_rules(paths)
    check("errores de carga", errors, [])
    ids = {r.summary["rule_id"] for r in compile_rules(rules)}
    stored = sources.query(client, "catalog", "SELECT rule_id FROM tfg.rules FINAL ORDER BY rule_id")
    check("reglas ausentes", ids - {r["rule_id"] for r in stored}, set())
    check("citas y reglas", (len(cited), len(windows), len(paths), len(ids)), (17, 10, 7, 7))
    return dict(cited_all=len(cited), cited_windows=len(windows), loaded=len(paths), compiled=sorted(ids))


def parent(attack, tid):
    status = attack.resolver(tid)
    if status.estado == "obsoleta" or not status.vigente:
        return None
    return attack.padre(tid)


def capture_coverage(attack, truth, alerts):
    """Una unidad por pareja captura y técnica padre, aunque haya varias subtécnicas."""
    observed = defaultdict(set)
    for a in alerts:
        observed[a["dataset_id"]].update(parent(attack, t) for t in a["tags"])
    techniques, tactics = defaultdict(Counter), defaultdict(Counter)
    skipped, counts = Counter(), []
    for row in truth:
        if row["origen"] not in ("corpus", "atomico") or row["verdad"] != "completa":
            continue
        ds = row["dataset_id"]
        expected = set()
        for tid in set(row["tecnicas"].split("|")) - {""}:
            t = parent(attack, tid)
            if t:
                expected.add(t)
            else:
                skipped[tid] += 1
        hits = expected & observed.get(ds, set())
        counts.append(dict(expected=len(expected), hits=len(hits), without_alerts=int(ds not in observed)))
        for t in expected:
            for c in [techniques[t], *(tactics[k] for k in attack.tacticas_de(t))]:
                c["expected"] += 1
                c["hits"] += int(t in hits)
    for c in techniques.values():
        if c["expected"] >= 3:
            c["percent"] = round(100 * c["hits"] / c["expected"], 2)
    return dict(total=summarize(counts, {"coverage": ("hits", "expected")}),
                techniques=techniques, tactics=tactics, excluded=skipped)


def load_day(client, sources, day, events):
    ds = DAYS[day][0]
    keys = sorted({e["sha1"] for e in events if e["sha1"]})
    hashes = sources.query(client, "events_" + day, f"""
        SELECT lower(hex(SHA1(raw))) AS h, count() AS n,
               any(concat(device_hostname, '|', source_channel, '|', toString(record_number))) AS uid
        FROM tfg.events WHERE dataset_id='{ds}' AND h IN {tuple(keys)} GROUP BY h ORDER BY h""")
    check("huellas ambiguas", [r["h"] for r in hashes if r["n"] != 1], [])
    rows = sources.query(client, "queue_" + day, f"""
        SELECT row_id, arraySort(alert_ids) AS ids FROM tfg.alert_rows FINAL WHERE dataset_id='{ds}'
        ORDER BY variety DESC, severity_id DESC, last_seen DESC, row_id""")
    positions = {}
    for i, row in enumerate(rows, 1):
        for uid in row["ids"]:
            if uid in positions:
                raise ValueError(f"Alerta en dos filas {uid}")
            positions[uid] = i
    return {r["h"]: r["uid"] for r in hashes}, positions, len(rows)


def trace_step(row, evidence, stored, alerts, campaigns, positions, attack, excluded):
    ds = DAYS[row["day"]][0]
    target = parent(attack, row["technique"])
    proofs, hits = [], {}
    linked, direct = {}, {}
    for e in evidence:
        present = e["sha1"] in stored
        matched = alerts.get((ds, e["sha1"]), [])
        if matched and not present:
            raise ValueError(f"Alerta sin evento {row['step']}")
        raw_cases = campaigns.get((ds, stored[e["sha1"]]), {}) if present else {}
        direct.update(raw_cases)
        proof = dict(**e, ocsf=present, alerts=[], direct_campaigns=raw_cases)
        for a in matched:
            check("equipo", a["host"].split(".")[0].upper(), row["host"])
            check("instante", a["ms"], e["utc_ms"])
            uid = a["id"]
            patterns = campaigns.get((ds, uid), {})
            linked.update(patterns)
            aligned = bool(target and any(parent(attack, t) == target for t in a["tags"]))
            hits[uid] = dict(id=uid, rule=a["rule"], parent_match=aligned, position=positions[uid],
                             campaigns=patterns, specific=a["rule"] in excluded)
            proof["alerts"].append(hits[uid])
        proofs.append(proof)
    confirmed = usable(row, evidence)
    normalized = [p for p in proofs if p["ocsf"]]
    if row["level"] in ("omitido", "sin_sensor"):
        stage = row["level"]
    elif not proofs:
        stage = "sin_rastro"
    elif not confirmed:
        stage = "indicio"
    elif not usable(row, normalized):
        stage = "ocsf_incompleto"
    elif not hits:
        stage = "sin_alerta"
    elif not linked:
        stage = "alerta_sin_campaña"
    else:
        stage = "campaña"
    strict = confirmed and usable(row, normalized)
    valid = list(hits.values()) if strict else []
    remaining = [a for a in valid if not a["specific"]]
    labels = sorted({p["pattern"] + "/" + p["label"] for p in (linked | direct).values()})
    result = dict(day=row["day"], step=row["step"], technique=row["technique"], parent=target or "",
                  execution="omitida" if stage == "omitido" else "confirmada" if confirmed else "desconocida",
                  raw=len(proofs), ocsf=len(normalized), stage=stage, confirmed=int(confirmed), normalized=int(strict),
                  alert=int(bool(valid)), aligned=int(any(a["parent_match"] for a in valid)),
                  without_specific=int(bool(remaining)), aligned_without=int(any(a["parent_match"] for a in remaining)),
                  campaign=int(strict and bool(linked)), direct_campaign=int(strict and bool(direct)),
                  any_campaign=int(strict and bool(linked or direct)), interpretation="|".join(labels) if strict else "",
                  first_position=min((a["position"] for a in valid), default=""))
    return result, proofs


def report(sources, client):
    data = sources.read(WORK / "originals.json")
    check("pruebas originales", hashlib.sha256(data).hexdigest(), ORIGINALS)
    frozen = json.loads(data)
    check("inventario", hashlib.sha256(sources.read(REF)).hexdigest(), frozen["reference"])
    rows = inventory()
    for path in (PAQUETE, "eval/substeps.py", "eval/apt29_reference.py", "eval/metrics.py",
                 "eval/run_evaluation.py", "cti/attack_ids.py", "docs/evaluation-protocol.md"):
        sources.read(path)
    attack = AttackIds.desde_fichero()
    rules = specific(sources, client)
    truth, _, _ = population(sources, client)
    _, ids, cases, labels, uncertain = read_version(sources, client, "v2", truth)
    campaigns = defaultdict(dict)
    for c in cases:
        ds, cid = c["dataset_id"], c["campaign_id"]
        for uid in c["related_event_uids"]:
            if uid in ids[ds] or "|" in uid:
                campaigns[ds, uid][cid] = dict(pattern=c["pattern_id"], label=labels[cid], uncertain=cid in uncertain)
    all_alerts = sources.query(client, "tags_v2", """
        SELECT dataset_id, alert_id AS id, event_hash AS h, rule_id AS rule, device_hostname AS host,
               toUnixTimestamp64Milli(time) AS ms, arraySort(technique_ids) AS tags
        FROM tfg.alerts_v2 FINAL ORDER BY dataset_id, id""")
    alerts = defaultdict(list)
    for a in all_alerts:
        alerts[a["dataset_id"], a["h"]].append(a)
    results, details, days = [], {}, {}
    for day, (ds, _) in DAYS.items():
        subset = [r for r in rows if r["day"] == day]
        evidence = frozen["events"]
        events = [e for row in subset for e in evidence.get(row["step"], [])]
        stored, positions, size = load_day(client, sources, day, events)
        check("cola de alertas", set(positions), ids[ds])
        summary, stages, unique = Counter(), Counter(), set()
        for row in subset:
            step = row["step"]
            result, proofs = trace_step(row, evidence.get(step, []), stored, alerts, campaigns, positions,
                                        attack, rules["compiled"])
            details[step] = proofs
            results.append(result)
            stages[result["stage"]] += 1
            if result["alert"]:
                unique.update(a["id"] for e in proofs for a in e["alerts"])
            for name in ("confirmed", "normalized", "alert", "aligned", "without_specific", "aligned_without",
                         "campaign", "direct_campaign", "any_campaign"):
                summary[name] += result[name]
        days[day] = dict(dataset=ds, queue=size, candidate=len(subset)-stages["omitido"],
                         stages=stages, counts=summary, distinct_alerts=len(unique),
                         specific_alerts=sum(a["rule"] in rules["compiled"] for a in all_alerts if a["dataset_id"] == ds))
    coverage = capture_coverage(attack, sources.csv(TRUTH), all_alerts)
    check("capturas", coverage["total"]["groups"], 104)
    stream = io.StringIO()
    writer = csv.DictWriter(stream, fieldnames=results[0], lineterminator="\n")
    writer.writeheader()
    writer.writerows(results)
    summary = dict(days=days, specific=rules, captures=coverage, sha256=sources.hashes, seed=SEED, draws=DRAWS,
                   trace_sha256=digest(details), rows_sha256=digest(results), reference_commit="be8b155")
    return {OUT / "subpasos.csv": stream.getvalue(),
            OUT / "subpasos.json": json.dumps(summary, indent=2, sort_keys=True, ensure_ascii=False)+"\n",
            WORK / "trazas.json": json.dumps(details, indent=2, sort_keys=True)+"\n"}, summary


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    with connect() as client:
        outputs, summary = report(Sources(), client)
    for path, content in outputs.items():
        if args.check:
            check(str(path), path.read_bytes() == content.encode(), True)
        else:
            path.write_bytes(content.encode())
    print(summary["days"], summary["captures"]["total"], digest(summary))


if __name__ == "__main__":
    main()
