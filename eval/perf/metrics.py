"""Métricas puras de P10. Los intervalos de cola usan exclusivamente las muestras periódicas."""
from collections import defaultdict
import statistics

import numpy as np

from eval.metrics import check
from eval.perf.archive import PERCENTILES
from eval.perf.inputs import RAW, NORM, ALERT


def sustained(values):
    """Número de ventanas solapables de tres minutos, sin ningún cero observado."""
    return sum(1 for i in range(len(values)-36)
               if values[i] < values[i+12] < values[i+24] < values[i+36] and min(values[i:i+37]) > 0)


def percentile(values, p):
    if not values or min(values) < 0:
        raise ValueError("Duraciones negativas o vacías")
    return float(np.percentile(values, p, method="linear"))


def latencies(prefix, ns):
    return {f"{prefix}_p{p}_ms": percentile(ns, p)/1e6 for p in PERCENTILES}


def emitter(ranks, n):
    check("envío anticipado", ranks["0"] >= 0, True)
    summary = {"emitter_max_ms": ranks[str(n-1)]/1e6}
    for p in PERCENTILES:
        left, fraction = divmod((n-1)*p, 100)
        a, b = ranks[str(left)], ranks[str(min(left+1, n-1))]
        summary[f"emitter_p{p}_ms"] = (a*(100-fraction) + b*fraction)/1e8
    return summary


def complies(row):
    return (row["emitter_p99_ms"] <= 250 and row["emitter_max_ms"] <= 1000 and
            row["sustained_windows"] == 0 and row["final_lag"] == 0)


def backlog(sample, skew=None):
    water, positions = sample["high"], sample["positions"]
    row = {}
    for name, topic in [("norm", RAW), ("detect", NORM), ("events", NORM), ("alerts", ALERT), ("observe", ALERT)]:
        for i, stop in enumerate(water[topic]):
            reader = f"detect{i}" if name == "detect" else name
            lag = stop-positions[reader][i]
            if lag < 0:
                # Para lectores posteriores del mismo tema, el extremo puede haberse leído antes.
                later = name in ("events", "observe") or (name == "detect" and i > 0)
                if skew is None or not later or sample["reason"] == "closed":
                    raise ValueError("El lector supera el extremo del topic")
                skew[name, i].append(-lag)
                lag = 0
            row[name, i] = lag
    check("particiones", len(row), 21)
    return row


def queue(run, samples, rows):
    active = [s for s in samples if s["stage"] == "live"]
    ticks = [s for s in active if s["reason"] == "tick"]
    gaps = np.diff([s["ns"] for s in ticks])/1e9
    check("reloj de muestreo", len(gaps) >= 36 and bool(np.all(gaps > 0)), True)
    skew = defaultdict(list)
    for a, b in zip(active, active[1:]):
        for topic in (RAW, NORM, ALERT):
            for i, stop in enumerate(b["high"][topic]):
                names = {RAW: ["norm"], NORM: ["events", f"detect{i}"], ALERT: ["alerts", "observe"]}
                if any(a["positions"][name][i] > stop for name in names[topic]):
                    raise ValueError("Posición posterior a la siguiente muestra")
    series = [backlog(s, skew) for s in ticks]
    released, = [backlog(s, skew) for s in active if s["reason"] == "published"]
    final, = [backlog(s) for s in active if s["reason"] == "closed"]
    all_samples = [*series, released, final]
    total = 0
    for name, i in final:
        key = name, i
        hits = sustained([s[key] for s in series])
        total += hits
        rows.append(dict(run=run, reader=name, partition=i, peak=max(s[key] for s in all_samples),
                         skew_samples=len(skew[key]), max_skew=max(skew[key], default=0),
                         after_flush=released[key], final=final[key], sustained_windows=hits))
    result = dict(ticks=len(ticks), skew_samples=sum(map(len, skew.values())), max_gap_s=float(max(gaps)), sustained_windows=total, final_lag=sum(final.values()))
    for name, _ in final:
        totals = [sum(v for (reader, _), v in s.items() if reader == name) for s in all_samples]
        result[name+"_peak"] = max(totals)
        result[name+"_after_flush"] = totals[-2]
    return result


def resources(run, samples):
    series = defaultdict(list)
    for s in samples:
        for name, (cpu, size) in s["cpu_s_rss"].items():
            series[name].append((s["ns"], cpu, size))
    records = []
    for name, read in sorted(series.items()):
        # Los contadores son acumulados. La separación mínima evita tasas espurias en dos fotos casi simultáneas.
        rates = [(b[1]-a[1])*1e9/(b[0]-a[0]) for a, b in zip(read, read[1:]) if b[0]-a[0] >= 1e9]
        elapsed = (read[-1][0]-read[0][0])/1e9
        used = read[-1][1]-read[0][1]
        records.append(dict(run=run, service=name, samples=len(read), peak_mib=max(r[2] for r in read)/2**20,
                            measured_s=elapsed, cpu_s=used if elapsed else None, mean_cores=used/elapsed if elapsed else None,
                            peak_cores=max(rates, default=None)))
    return records


def live(run, data, src, queues, substeps):
    jobs = data["jobs"]
    check("alertas", len(data["latencies_ns"]), src["alerts"])
    start, published, visible = zip(*data["latencies_ns"])
    send = jobs["send"]
    end = max(max(j["end_ns"] for j in jobs.values()),
              send["origin"]+max(a+b for a, b in zip(start, visible)))
    row = dict(drain_s=(end-send["last_ns"])/1e9, duration_s=(send["last_ns"]-send["first_ns"])/1e9)
    row.update(emitter(data["emitter_ns"], src["n"]))
    row.update(latencies("published", published))
    row.update(latencies("visible", visible))
    row.update(queue(run, data["samples"], queues))
    valid = [s for s in data["steps"] if s["status"] == "confirmada"]
    delays = [s["published_ns"] for s in valid if s["published_ns"] is not None]
    aligned = sum(s["aligned_ns"] is not None for s in valid)
    check("P4", (len(valid), len(delays), aligned), (33, 6, 5) if src["day"] == "1" else (18, 7, 4))
    row.update(latencies("step", delays))
    row.update(confirmed=len(valid), detected=len(delays), aligned=aligned, passed=complies(row))
    for step in data["steps"]:
        substeps.append({"run": run, **{k.removesuffix("_ns")+("_ms" if k.endswith("_ns") else ""):
                         v/1e6 if k.endswith("_ns") and v is not None else v for k, v in step.items()}})
    return row


def capacity(data, src):
    jobs = data["jobs"]
    patterns = data["patterns"]
    check("mismas alertas", data["single"]["alert_hash"], src["alert_hash"])
    row = {}
    for stage in ("send", "norm", "detect_single", "six", "events", "alerts"):
        group = [jobs[f"detect{i}"] for i in range(6)] if stage == "six" else [jobs[stage]]
        n = sum(s["count"] for s in group)
        expected = src["n"] if stage in ("send", "norm") else src["alerts"] if stage == "alerts" else sum(src["norm"])
        check(stage, n, expected)
        duration = (max(s["end_ns"] for s in group)-min(s["first_ns"] for s in group))/1e9
        row.update({stage+"_s": duration, stage+"_per_s": n/duration})
    row["speedup"] = row["six_per_s"]/row["detect_single_per_s"]
    check("SQL", len(patterns["runs"]), 6)
    for key, result in patterns["runs"].items():
        row[key+"_s"] = result["flink_ms"]/1000
        row[key+"_wall_s"] = result["wall_ns"]/1e9
    row["patterns_s"] = sum(r["flink_ms"] for r in patterns["runs"].values())/1000
    row["patterns_wall_s"] = sum(r["wall_ns"] for r in patterns["runs"].values())/1e9
    return row


def summary(records):
    check("repeticiones", len(records), 3)
    result = {}
    for key in records[0]:
        x = [r[key] for r in records]
        if isinstance(x[0], bool):
            result[key] = sum(x)
        else:
            result[key] = dict(mean=statistics.mean(x), sd=statistics.stdev(x), min=min(x), max=max(x))
    return dict(runs=records, statistics=result)


def evaluate(archive):
    groups, queues, costs, steps = defaultdict(list), [], [], []
    for name, data in sorted(archive["runs"].items()):
        mode, day, _ = name.split("-")
        src = archive["inputs"][day[-1]]
        check("identidad", data["verified"]["alert_hash"], src["alert_hash"])
        if mode == "live":
            groups[day].append(live(name, data, src, queues, steps))
        else:
            groups["capacity"].append(capacity(data, src))
        costs.extend(resources(name, data["samples"]))
    check("subpasos", len(steps), 420)
    check("colas", len(queues), 126)
    for rep in archive["http"]:
        stats = {}
        for key, q in rep.items():
            check("peticiones", (len(q["ns"]), q["warmup"]), (200, 20))
            check("respuesta", q["sha256"], archive["http"][0][key]["sha256"])
            stats.update(latencies(key, q["ns"]))
        check("consultas", len(rep), 9)
        groups["http"].append(stats)
    gpu = archive["gpu"]
    for i, cpu in enumerate(archive["cpu"]["records"]):
        forest = cpu["forests_ns"]
        check("semillas", len(forest), 10)
        groups["models"].append(dict(ml1_first_ms=(cpu["scale_ns"]+forest[0])/1e6,
            ml1_all_ms=(cpu["scale_ns"]+sum(forest))/1e6, ml3_ms=cpu["recommender_ns"]/1e6,
            ml2_ms=gpu["records"][i]["ns"]/1e6, ml2_mib=gpu["records"][i]["bytes"]/2**20))
    return {key: summary(rows) for key, rows in groups.items()}, queues, costs, steps
