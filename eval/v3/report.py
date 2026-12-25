"""Audita series y reconstruye los resultados reducidos sin Docker, red ni capturas."""
import argparse
from collections import Counter, defaultdict
import gzip
import hashlib
import json
from pathlib import Path

from detection.v3.engine import eligible
from eval.metrics import check
from eval.reserve.adapter import OUT as OLD, content, emit, read_csv, sha, table
from eval.reserve.detect import compile_snapshot
from eval.reserve.report import PACKAGE as APT3
from eval.run_evaluation import digest
from eval.v3.reference import CODE, OUT, ROOT
from pipeline.jobs.sink_campaigns import validar

REFERENCE = "ac6b52ea31ad17f73f58daa34f5a37cb87077d17"
ENGINE = "a90f931b65e52ef6120bfb66f60d0b934ce96115"
PACKAGE = OUT/"runs.json.gz"
VERSIONS = ("v2", "v3")


def fingerprints():
    paths = [APT3, OLD/"referencia.json", OLD/"compiladas.txt", OUT/"reference.csv",
             OUT/"sources.json", OUT/"separation.json", OUT/"history.json", CODE/"sources.json",
             Path("docs/v3-metodo.md"), Path("demo/compose.d1.yaml"), Path("eval/perf/requirements.txt"),
             Path("pipeline/jobs/normalize_job.py"), Path("pipeline/jobs/sink_campaigns.py"),
             Path("eval/reserve/detect.py")]
    for root in ("detection/v3", "eval/v3"):
        paths.extend(p for p in Path(root).glob("*.py") if not p.name.startswith("test_"))
    files = {str(p): sha(p) for p in paths}
    for path, value in json.loads((OLD/"referencia.json").read_text())["files"].items():
        if not path.startswith("data/"):
            check(path, sha(Path(path)), value)
    return files


def read_run(label, version, index):
    folder = ROOT/label/version
    stats = json.loads((folder/"batch.json").read_text())
    check("versión", stats["version"], version)
    check("Sigma", stats["rules"], (OLD/"compiladas.txt").read_text().splitlines())
    counts = {k: v for k, v in index["counts"].items() if version == "v3" or k.startswith("splunk-")}
    check("normalizados", stats["counts"], counts)
    transport = json.loads((folder/"transport.json").read_text())
    check("entrada", transport["counts"]["norm.events"], sum(counts.values()))
    alerts, campaigns = {}, {}
    with (folder/"alerts.jsonl").open() as stream:
        for a in map(json.loads, stream):
            ds = a["tfg"]["dataset_id"]
            check("origen", ds in counts, True)
            alerts[a["alert_id"]] = [ds, a["rule_id"], a["event_hash"], a["source_event"]["channel"]]
    check("identificadores de alerta", len(alerts), stats["alerts"])
    check("alertas publicadas", transport["counts"]["det.alerts"], len(alerts))
    with (folder/"campaigns.jsonl").open() as stream:
        for doc in map(json.loads, stream):
            validar(doc)
            ds, info = doc["tfg"]["dataset_id"], doc["finding_info"]
            check("origen de campaña", ds in counts, True)
            check("campaña única", info["uid"] in campaigns, False)
            campaigns[info["uid"]] = [ds, doc["tfg"]["pattern_id"], doc["start_time"], doc["end_time"],
                                      sorted(x["uid"] for x in info["related_events"])]
    return dict(alerts=alerts, campaigns=campaigns, transport=transport,
                alerts_sha256=sha(folder/"alerts.jsonl"))


def pack(first, second, control):
    if not first.isalnum() or not second.isalnum() or first == second:
        raise ValueError("Se necesitan dos series diferentes")
    index = json.loads((ROOT/"inputs/index.json").read_text())
    for name, value in index["hashes"].items():
        check("entrada", sha(ROOT/"inputs"/name), value)
    runs = [{v: read_run(label, v, index) for v in VERSIONS} for label in (first, second)]
    check("reproducción", runs[0] == runs[1], True)
    compile_snapshot()
    from eval.reserve.detect import RULES
    services = {r.summary["rule_id"]: r.rule.logsource.service for r in RULES}
    payload = dict(inputs=index, versions=runs[0], signatures=list(map(digest, runs)),
                   services=services, files=fingerprints(), control=json.loads(control.read_text()))
    return gzip.compress(json.dumps(payload, sort_keys=True, separators=(",", ":")).encode(), mtime=0)


def baseline(data):
    """Añadir la medición previa de APT3 v2, excluyendo su control de transporte."""
    previous = json.loads(gzip.decompress(APT3.read_bytes()))
    for name in ("caldera", "empire"):
        ds, old = "APT3-"+name, previous[name]
        check("misma entrada APT3", data["inputs"]["hashes"][name], old["event_hash"])
        base = data["versions"]["v2"]
        for uid, (rule, _, _, h, channel, _) in old["alerts"].items():
            check("identidad de alerta", uid in base["alerts"], False)
            base["alerts"][uid] = [ds, rule, h, channel]
        for uid, d in old["cep"]["campaigns"].items():
            base["campaigns"][uid] = [ds, d["pattern"], d["start"], d["end"], d["evidence"]]


def scope(ds):
    if ds.startswith("splunk-T"):
        return "atomic"
    if ds == "splunk-sim":
        return "simulation"
    return ds


def analyze(data):
    marks, services = data["inputs"]["marks"], data["services"]
    units = {tuple(v) for v in marks.values()}
    check("unidades por grupo", Counter(scope(k) for k, _ in units),
          {"atomic": 10, "simulation": 7, "APT3-caldera": 23, "APT3-empire": 45})
    keys = defaultdict(set)
    for p in read_csv(OLD/"evidencias.csv"):
        if p["eid"] in ("4103", "4104"):
            key = "|".join(p[k] for k in ("host", "channel", "record"))
            keys[("APT3-"+p["case"], key)].add(p["step"])
    versions = data["versions"]
    hits, links, details = defaultdict(set), defaultdict(set), []
    for version, record in versions.items():
        alerts = record["alerts"]
        for uid, (ds, rule, h, channel) in alerts.items():
            check("identificador de alerta", uid, hashlib.sha1(f"{h}|{rule}".encode()).hexdigest())
            if h in marks:
                check("captura", marks[h][0], ds)
                hits[ds, marks[h][1], version].add(uid)
        for cid, (ds, pattern, start, end, evidence) in record["campaigns"].items():
            related = set()
            for uid in evidence:
                if uid in alerts:
                    check("evidencia de campaña", alerts[uid][0], ds)
                    h = alerts[uid][2]
                    if h in marks:
                        related.add(marks[h][1])
                else:
                    check("clave de evento", pattern in ("P2", "P3") and "|" in uid, True)
                    related.update(keys[ds, uid])
            for mark in related:
                links[ds, mark, version].add(cid)
            details.append(dict(version=version, dataset=ds, campaign=cid, pattern=pattern, start=start,
                                end=end, evidence=len(evidence), units="|".join(sorted(related))))
    a, b = [versions[k]["alerts"] for k in VERSIONS]
    check("solo cambia el servicio", {uid: row for uid, row in a.items()
                                      if eligible(services[row[1]], row[3])} == b, True)
    removed = Counter((ds, rule, services[rule], channel) for uid, (ds, rule, _, channel) in a.items() if uid not in b)
    filtered = [dict(dataset=k, rule=r, service=s, channel=c, alerts=n)
                for (k, r, s, c), n in sorted(removed.items())]
    rows = []
    for ds, unit in sorted(units):
        row = dict(dataset=ds, unit=unit)
        for v in VERSIONS:
            row[v+"_alerts"] = len(hits[ds, unit, v])
            row[v+"_campaigns"] = "|".join(sorted(links[ds, unit, v]))
        rows.append(row)
    summary = {}
    for group in ("atomic", "simulation", "APT3-caldera", "APT3-empire"):
        subset = [r for r in rows if scope(r["dataset"]) == group]
        item = dict(units=len(subset), normalized=sum(n for k, n in data["inputs"]["counts"].items()
                                                    if scope(k) == group))
        for v in VERSIONS:
            cs = [c for c in details if scope(c["dataset"]) == group and c["version"] == v]
            item[v] = dict(alerts=sum(scope(t[0]) == group for t in versions[v]["alerts"].values()),
                           exact=sum(r[v+"_alerts"] > 0 for r in subset),
                           linked=sum(bool(r[v+"_campaigns"]) for r in subset),
                           patterns=Counter(c["pattern"] for c in cs),
                           unlinked=sum(not c["units"] for c in cs))
        item["lost"] = [r["unit"] for r in subset if r["v2_alerts"] and not r["v3_alerts"]]
        summary[group] = item
    return summary, rows, details, filtered


def outputs(bundle):
    data = json.loads(gzip.decompress(bundle))
    check("huellas", data["files"], fingerprints())
    check("dos series", data["signatures"], [digest(data["versions"])]*2)
    check("reglas", sorted(data["services"]), (OLD/"compiladas.txt").read_text().splitlines())
    test = data["control"]
    check("control", test["bytes"] > 3306151 and test["pages"] > 1 and
          test["identical"] and test["largest"] < 1048576, True)
    baseline(data)
    summary, rows, details, filtered = analyze(data)
    result = dict(reference=REFERENCE, engine=ENGINE, runs=data["signatures"], groups=summary, control=test,
                  history=json.loads((OUT/"history.json").read_text()),
                  transport={k: v["transport"] for k, v in data["versions"].items()})
    return {"summary.json": content(result), "units.csv": table(rows), "campaigns.csv": table(details),
            "filtered.csv": table(filtered)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--series", nargs=2)
    mode.add_argument("--compare", nargs=2)
    parser.add_argument("--control", type=Path)
    args = parser.parse_args()
    if not args.check and not args.control:
        parser.error("Indicar --control con el JSON de control")
    bundle = PACKAGE.read_bytes() if args.check else pack(*(args.series or args.compare), args.control)
    products = outputs(bundle)
    if args.compare:
        check("coincidencia completa", gzip.decompress(bundle) == gzip.decompress(PACKAGE.read_bytes()), True)
    if args.series:
        emit(PACKAGE, bundle)
    for name, raw in products.items():
        emit(OUT/name, raw, not args.series)
    print(products["summary.json"].decode())
