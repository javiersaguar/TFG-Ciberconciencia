"""Reduce las mediciones privadas a tiempos, conteos y huellas publicables, sin eventos."""
import csv
import json
from pathlib import Path

import numpy as np

from eval.metrics import check
from eval.perf.inputs import ROOT, file_hash, load
from eval.run_evaluation import digest

PUBLIC = Path("eval/resultados")
READERS = ["norm", "events", "alerts", *(f"detect{i}" for i in range(6))]
PERCENTILES = (50, 95, 99)


def steps(day, meta, sent, linked, kafka, storage):
    check("trazas P4", digest(linked), load(PUBLIC/"subpasos.json")["trace_sha256"])
    records = []
    with (PUBLIC/"subpasos.csv").open() as f:
        for row in csv.DictReader(f):
            if row["day"] != day:
                continue
            key = row["step"]
            record = dict(step=key, technique=row["technique"], status=row["execution"],
                          published_ns=None, visible_ns=None, aligned_ns=None)
            records.append(record)
            if row["confirmed"] != "1":
                continue
            evidence = linked[key]
            start = min(int(sent[e["line"]-1]) for e in evidence)
            exact, aligned = [], []
            for event in evidence:
                for a in event["alerts"]:
                    uid = a["id"]
                    check("enlace exacto", meta["alert_lines"][uid], event["line"])
                    exact.append(uid)
                    if a["parent_match"]:
                        aligned.append(uid)
            check(key, bool(exact), row["alert"] == "1")
            check(key, bool(aligned), row["aligned"] == "1")
            if exact:
                record.update(published_ns=min(kafka[u] for u in exact)-start,
                              visible_ns=min(storage[u] for u in exact)-start)
            if aligned:
                record["aligned_ns"] = min(kafka[u] for u in aligned)-start
    return records


def ranks(errors):
    """Solo hacen falta los vecinos de cada cuantil para interpolar sin redondear los umbrales."""
    values = np.sort(errors)
    indices = {0, len(values)-1}
    for p in PERCENTILES:
        left = (len(values)-1)*p//100
        indices.update([left, min(left+1, len(values)-1)])
    return {str(k): int(values[k]) for k in sorted(indices)}


def extract_live(folder, day, meta, jobs):
    send = jobs["send"]
    times = np.load(ROOT/f"clock{day}.npy")
    sent = np.load(folder/"sent.npy")
    order = np.argsort(times, kind="stable")
    check("envíos", (len(sent), int(sent.min()), int(sent.max())), (meta["n"], send["first_ns"], send["last_ns"]))
    check("orden", bool(np.all(np.diff(sent[order]) >= 0)), True)
    jitter = sent-send["origin"]-(times-times.min())*1_000_000
    kafka, storage = (jobs[n]["clocks"] for n in ("observe", "alerts"))
    for data in (kafka, storage):
        check("mismas alertas", digest(sorted(data)), meta["alert_hash"])
    latencies = []
    for uid, line in sorted(meta["alert_lines"].items()):
        start = int(sent[line-1])
        latencies.append([start-send["origin"], kafka[uid]-start, storage[uid]-start])
    linked = load(ROOT.parent/"trazas.json")
    return dict(emitter_ns=ranks(jitter), sent_sha256=file_hash(folder/"sent.npy"),
                latencies_ns=latencies, steps=steps(day, meta, sent, linked, kafka, storage))


def extract(folder, meta, live):
    done = load(folder/"complete.json")
    verified = load(folder/"verified.json")
    check("cierre", done["verified"], verified)
    check("huella", verified["alert_hash"], meta["alert_hash"])
    check("eventos guardados", verified["count"], sum(meta["norm"]))
    names = ["send", *READERS, "observe" if live else "detect_single"]
    jobs = {name: load(folder/f"{name}.json") for name in names}
    check("descartes", jobs["norm"]["rejected_lines"], meta["rejected_lines"])
    samples = [json.loads(line) for line in (folder/"samples.jsonl").read_text().splitlines()]
    if live:
        details = extract_live(folder, meta["day"], meta, jobs)
    else:
        details = dict(patterns=load(folder/"patterns.json"), single=load(folder/"single.json"))
        check("un proceso", details["single"]["alert_hash"], meta["alert_hash"])
    stamps = {name: {k: record[k] for k in ("first_ns", "last_ns", "end_ns", "count")}
              for name, record in jobs.items()}
    stamps["send"]["origin"] = jobs["send"]["origin"]
    return dict(jobs=stamps, samples=samples, verified=verified, **details)


def collect(live, capacity, extras):
    for series in (live, capacity, extras):
        if not series.isalnum():
            raise ValueError("Serie no válida")
    dirs = {"live": ROOT/live, "capacity": ROOT/capacity, "extras": ROOT/extras}
    runs, sources, versions = {}, {}, {}
    for day in "12":
        meta = load(ROOT/f"inputs{day}.json")
        for key in ("clock", "hosts"):
            check(key, file_hash(ROOT/f"{key}{day}.npy"), meta[key])
        times = np.load(ROOT/f"clock{day}.npy")
        sources[day] = {k: v for k, v in meta.items() if k not in ("alert_lines", "reasons")}
        sources[day].update(alerts=len(meta["alert_lines"]), reasons_sha256=digest(meta["reasons"]),
                            peak_s=int(np.unique(times//1000, return_counts=True)[1].max()),
                            peak_min=int(np.unique(times//60000, return_counts=True)[1].max()))
        for mode in (["live", "capacity"] if day == "1" else ["live"]):
            for r in range(1, 4):
                name = f"{mode}-d{day}-r{r}"
                runs[name] = extract(dirs[mode]/name, meta, mode == "live")
    for mode, directory in dirs.items():
        path = "versions.json" if mode == "extras" else mode+"-versions.json"
        versions[mode] = load(directory/path)
    check("series A y B", versions["live"]["sigma"], versions["capacity"]["sigma"])
    check("imágenes", versions["live"]["images"], versions["capacity"]["images"])
    for current in versions.values():
        for path, sha in current["files"].items():
            check(path, file_hash(Path(path)), sha)
    load(dirs["extras"]/"complete.json")
    additional = {k: load(dirs["extras"]/f"{k}.json") for k in ("cpu", "gpu", "http")}
    return dict(format=1, runs=runs, inputs=sources, versions=versions, **additional)
