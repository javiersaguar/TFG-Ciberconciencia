"""Cruce de los dos pases de APT3. --check solo necesita los resultados públicos."""
import argparse
from collections import Counter, defaultdict
from datetime import datetime, timezone
import gzip
import hashlib
import json
from pathlib import Path

from cti.attack_ids import AttackIds
from eval.metrics import check
from eval.reserve.adapter import CASES, CODE, OUT, WORK, content, emit, read_csv, sha, table, utc
from eval.reserve.detect import FREEZE
from eval.run_evaluation import digest
from eval.substeps import parent
from scoring.cargar_alertas import construir

PACKAGE = OUT/"mediciones.json.gz"


def raw_key(proof):
    return "|".join(proof[k] for k in ("host", "channel", "record"))


def reduce_run(label):
    if not label.isalnum():
        raise ValueError(label)
    folder = WORK/label
    sigma = json.loads((folder/"sigma.json").read_text())
    check("referencia", sigma["freeze"], FREEZE)
    ref = json.loads((OUT/"referencia.json").read_text())
    attack = AttackIds.desde_fichero()
    result = dict(rules=sigma["rules"], freeze=FREEZE)
    for case in CASES:
        record = sigma[case]
        check("eventos", sha(folder/f"{case}.events"), record["events_sha256"])
        path = folder/f"{case}.alerts"
        check("alertas", sha(path), record["alerts_sha256"])
        cep = json.loads((folder/f"{case}.cep.json").read_text())
        keyset = set()
        for campaign in (cep["campaigns"] | cep.get("transport_only", {})).values():
            keyset.update(campaign["evidence"])
        with (folder/f"{case}.events").open() as stream:
            for line in stream:
                obj = json.loads(line)
                if obj["class_uid"] == 1009:
                    tfg = obj["tfg"]
                    keyset.discard("|".join((obj["device"]["hostname"], tfg["source_channel"],
                                             str(tfg["record_number"]))))
        rules, alerts = {}, {}
        with path.open() as stream:
            for line in stream:
                a = json.loads(line)
                uid, rule = a["alert_id"], a["rule_id"]
                keyset.discard(uid)
                check("captura", a["tfg"]["dataset_id"], "APT3-"+case)
                check("alerta única", uid in alerts, False)
                item = dict(title=a["rule_title"], level=a["rule_level"], tags=a["attack"]["technique_ids"])
                if rule not in rules:
                    item["parents"] = sorted({p for t in item["tags"] if (p := parent(attack, t))})
                    rules[rule] = item
                alerts[uid] = [rule, a["time"], a["device"]["hostname"], a["event_hash"],
                               a["source_event"]["channel"], a["source_event"]["event_id"]]
        check("campañas sin origen", len(keyset), 0)
        check("alertas", len(alerts), record["alerts"])
        check("normalizados", record["normalized"], ref[case]["normalized"])
        result[case] = dict(cep=cep, rules=rules, alerts=alerts, evidence=record["evidence"],
                            event_hash=record["events_sha256"], alert_hash=record["alerts_sha256"])
    return result


def pack(first, second):
    if first == second:
        raise ValueError("Se requieren dos series independientes")
    a, b = reduce_run(first), reduce_run(second)
    check("doble ejecución", a == b, True)
    a["runs"] = [digest(a), digest(b)]
    a["inputs"] = {str(p): sha(p) for p in (OUT/"referencia.json", OUT/"historico.json",
                   CODE/"detect.py", CODE/"correlate.py", CODE/"history.py", CODE/"training.py",
                   OUT/"entrada-ml1.json", Path("ml/anomaly/features.py"), Path("demo/compose.d1.yaml"),
                   Path("eval/substeps.py"), Path("eval/perf/requirements.txt"),
                   Path("eval/perf/capacity.py"), Path("pipeline/jobs/normalize_job.py"),
                   Path("pipeline/jobs/sink_campaigns.py"), Path("cti/attack_ids.py"))}
    raw = json.dumps(a, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False)
    return gzip.compress(raw.encode(), compresslevel=6, mtime=0)


def queue(case, data):
    alerts = []
    for uid, (rule, stamp, host, _, _, _) in data["alerts"].items():
        d = data["rules"][rule]
        alerts.append(dict(alert_id=uid, dataset_id="APT3-"+case, device_hostname=host, ms=stamp,
                           rule_id=rule, rule_title=d["title"], rule_level=d["level"], technique_ids=d["tags"]))
    alerts.sort(key=lambda a: (a["ms"], a["alert_id"]))
    rows = construir(alerts, {}, datetime(1970, 1, 1, tzinfo=timezone.utc))
    rows.sort(key=lambda r: (-r["variety"], -r["severity_id"], -r["last_seen"].timestamp(), r["row_id"]))
    positions = {uid: i for i, row in enumerate(rows, 1) for uid in row["alert_ids"]}
    check("cola completa", len(positions), len(alerts))
    return rows, positions


def totals(rows):
    return dict(steps=len(rows), confirmed=sum(r["confirmed"] for r in rows),
                normalized=sum(r["ocsf"] > 0 for r in rows), complete=sum(r["complete"] for r in rows),
                alerted=sum(r["alert"] for r in rows), aligned=sum(r["aligned"] for r in rows),
                comparable=sum(r["confirmed"] and bool(r["parents"]) for r in rows),
                campaign_alert=sum(bool(r["campaign_alert"]) for r in rows),
                campaign_event=sum(bool(r["campaign_event"]) for r in rows),
                campaign=sum(bool(r["campaign_alert"] or r["campaign_event"]) for r in rows))


def stage(plan, proof, mapped, hits, campaigns):
    if plan in ("sin_plan", "solo_hoja"):
        return plan
    if not proof:
        return "sin_evidencia_anotada"
    if not mapped:
        return "sin_normalizar"
    if campaigns:
        return "campaña"
    if not hits:
        return "sin_alerta"
    return "alerta_sin_campaña"


def breakdown(cases, index, alerts):
    return {uid: dict(pattern=c["pattern"], evidence=len(c["evidence"]),
                      rules=Counter(alerts[k][0] for k in c["evidence"] if k in alerts),
                      steps=sorted({index[k] for k in c["evidence"] if k in index}))
            for uid, c in cases.items()}


def evaluate(case, data, ref, plans, proofs):
    rows, positions = queue(case, data)
    by_key, by_step, by_hash = defaultdict(set), defaultdict(list), defaultdict(list)
    for uid, camp in data["cep"]["campaigns"].items():
        for key in camp["evidence"]:
            by_key[key].add(camp["pattern"]+"/"+uid)
    for uid, a in data["alerts"].items():
        check("identificador de alerta", uid, hashlib.sha1(f"{a[3]}|{a[0]}".encode()).hexdigest())
        by_hash[a[3]].append(uid)
    check("líneas únicas", len(data["evidence"]), len(proofs))
    check("registros", set(data["evidence"]), {p["line"] for p in proofs})
    for p in proofs:
        by_step[p["step"]].append(p)
    results, links = [], []
    for plan in plans:
        step = plan["step"]
        proof = by_step[step]
        parents = set(filter(None, plan["parents"].split("|")))
        linked, direct, hits, aligned = set(), set(), set(), set()
        mapped = 0
        for p in proof:
            manifest = data["evidence"][p["line"]]
            h = manifest["sha1"]
            check("rechazo explícito", bool(h), manifest["error"] is None)
            check("alertas sobre la misma línea", sorted(by_hash.get(h, [])), manifest["alerts"])
            mapped += bool(h)
            if h:
                direct.update(by_key[raw_key(p)])
            for uid in manifest["alerts"]:
                rule, ms, host, event_hash, channel, eid = data["alerts"][uid]
                check("enlace", (host, utc(ms), event_hash, channel, eid),
                      (p["host"], p["utc"], h, p["channel"], int(p["eid"])))
                hits.add(uid)
                linked.update(by_key[uid])
                if parents.intersection(data["rules"][rule]["parents"]):
                    aligned.add(uid)
                links.append(dict(case=case, step=step, line=p["line"], rule=rule, alert_id=uid,
                                  aligned=int(uid in aligned), position=positions[uid],
                                  campaigns="|".join(sorted(by_key[uid]))))
        results.append(dict(case=case, step=step, plan=plan["plan"], parents=plan["parents"],
                            confirmed=int(bool(proof)), raw=len(proof), ocsf=mapped,
                            complete=int(bool(proof) and mapped == len(proof)), alert=int(bool(hits)),
                            alerts=len(hits), aligned=int(bool(aligned)),
                            campaign_alert="|".join(sorted(linked)), campaign_event="|".join(sorted(direct)),
                            first_position=min((positions[u] for u in hits), default=""),
                            stage=stage(plan["plan"], proof, mapped, hits, linked or direct)))
    check("evidencias asociadas", sum(r["raw"] for r in results), len(proofs))
    check("recuento Flink", data["cep"]["counts"]["det.alerts"], len(positions))
    check("entrada Flink", data["cep"]["counts"]["norm.events"], ref["normalized"])
    counts, channels, groups = Counter(), defaultdict(Counter), Counter(r["rule_id"] for r in rows)
    for rule, _, _, _, channel, eid in data["alerts"].values():
        counts[rule] += 1
        channels[rule][f"{channel}/{eid}"] += 1
    distribution = [dict(case=case, rule=rule, title=data["rules"][rule]["title"],
                         alerts=n, rows=groups[rule], sources=json.dumps(channels[rule], sort_keys=True))
                    for rule, n in sorted(counts.items(), key=lambda x: (-x[1], x[0]))]
    index = {x["alert_id"]: x["step"] for x in links}
    check("atribución única", len(index), len(links))
    index.update({raw_key(p): p["step"] for p in proofs if data["evidence"][p["line"]]["sha1"]})
    cep = data["cep"]
    check("campañas publicadas", len(cep["campaigns"]), cep["counts"]["det.campaigns"])
    extra = cep.get("transport_only", {})
    check("control separado", bool(extra), bool(cep["failure"]))
    check("identificadores de control", set(extra).isdisjoint(cep["campaigns"]), True)
    if extra:
        check("control P1", {v["pattern"] for v in extra.values()}, {"P1"})
        check("límite de transporte", cep["failure"]["size"] > cep["failure"]["limit"], True)
    budget = {str(n): sum(r["alert"] and r["first_position"] <= n for r in results)
              for n in (5, 10, 20, 50)}
    report = dict(cases=breakdown(cep["campaigns"], index, data["alerts"]),
                  transport_only=breakdown(extra, index, data["alerts"]), steps_by_budget=budget,
                  transport_failure=cep["failure"], mapped_evidence=sum(r["ocsf"] for r in results),
                  evidence=len(proofs), lines=ref["lines"], normalized=ref["normalized"], rejected=sum(ref["rejected"].values()),
                  alerts=len(positions), distinct_events=len(by_hash), active_rules=len(counts),
                  rows=len(rows), campaigns=len(data["cep"]["campaigns"]), offsets=data["cep"]["counts"],
                  fully_mapped=totals([r for r in results if r["complete"]]),
                  main=totals([r for r in results if r["plan"] != "solo_hoja"]),
                  explicit_plan=totals([r for r in results if r["plan"] in ("directo", "hoja")]),
                  stages=Counter(r["stage"] for r in results), attributed_alerts=len(links))
    return report, results, links, distribution


def outputs(bundle):
    doc = json.loads(gzip.decompress(bundle))
    hashes = doc.pop("inputs")
    runs = doc.pop("runs")
    check("dos series", runs, [digest(doc)]*2)
    check("corte", doc["freeze"], FREEZE)
    ref = json.loads((OUT/"referencia.json").read_text())
    training = json.loads((OUT/"entrada-ml1.json").read_text())
    check("entrada ML-1", training["features"], sha(Path("ml/anomaly/features.py")))
    check("inventario de ML-1", len(set(training["names"])), training["datasets"])
    for case in CASES:
        check("separación", ref[case]["last"] < training["first"], True)
    for name in ("planes.csv", "evidencias.csv"):
        check(name, sha(OUT/name), ref[name])
    for name, value in (hashes | ref["files"]).items():
        if not name.startswith("data/"):
            check(name, sha(Path(name)), value)
    check("reglas", len(set(doc["rules"])), 2093)
    check("orden", doc["rules"], sorted(set(doc["rules"])))
    plans, proofs = read_csv(OUT/"planes.csv"), read_csv(OUT/"evidencias.csv")
    report = dict(freeze=FREEZE, run_hashes=runs, rules=len(doc["rules"]), specific=ref["specific"],
                  analysis=sha(CODE/"report.py"))
    rows, alerts, rules = [], [], []
    for case in CASES:
        data = doc[case]
        check("reglas de salida", set(data["rules"]).issubset(doc["rules"]), True)
        report[case], r, a, d = evaluate(case, data, ref[case], [p for p in plans if p["case"] == case],
                                         [p for p in proofs if p["case"] == case])
        rows.extend(r)
        alerts.extend(a)
        rules.extend(d)
    return {"resumen.json": content(report), "subpasos.csv": table(rows), "vinculos.csv": table(alerts),
            "reglas.csv": table(rules), "compiladas.txt": ("\n".join(doc["rules"])+"\n").encode()}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--series", nargs=2)
    mode.add_argument("--compare", nargs=2)
    args = parser.parse_args()
    bundle = PACKAGE.read_bytes() if args.check else pack(*(args.series or args.compare))
    products = outputs(bundle)
    if args.compare:
        check("reproducción", gzip.decompress(bundle) == gzip.decompress(PACKAGE.read_bytes()), True)
    if args.series:
        emit(PACKAGE, bundle)
    for name, raw in products.items():
        emit(OUT/name, raw, not args.series)
    print(products["resumen.json"].decode())
