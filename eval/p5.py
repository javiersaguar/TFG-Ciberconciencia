"""F7 P5. Calibración por equipo y evaluación de ventanas con etiquetas externas a Sigma."""
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor
from datetime import datetime, timezone
from math import nextafter, inf

import numpy as np
from sklearn.ensemble import IsolationForest
from sklearn.metrics import average_precision_score, precision_recall_curve, roc_auc_score
from sklearn.preprocessing import StandardScaler

from eval.apt29_reference import DAYS, WORK, REF, inventory, usable
from eval.metrics import check, summarize
from eval.substeps import ORIGINALS
from ml.anomaly.features import WINDOW_QUERY
from ml.anomaly.train import FEATURES_CIRCULARES, marcar_indicios

LAB = "VM-TFGCIBER-20260730-"
MANIFEST = "data/emulation-lab/manifest.csv"
CAL = "cal"
SEEDS = tuple(range(10))
LEVELS = ("informational", "low", "medium", "high", "critical", "off")
BUDGETS = ("medium", "high")
MODELS = ("ml1", "volume")
FITS = ("complete", "filtered")
CLASSES = "(1007,1001,4001)"
SLOT = "intDiv(toUnixTimestamp64Milli(time),300000)"
DATASETS = f"""(dataset_id IN ('{LAB}ataque','{LAB}base','{DAYS["1"][0]}','{DAYS["2"][0]}')
    OR (startsWith(dataset_id,'COMISET-REAL-v2-') AND dataset_id IN
       (SELECT dataset_id FROM tfg.verdad_datasets FINAL WHERE origen='fa_benigno')))"""


def feature_sql():
    """Misma agregación de F2, sobre eventos FINAL y dentro de las tres clases comunes."""
    sql = WINDOW_QUERY.format(minutes=5)
    for old, new in (("tfg.events_dedup", f"tfg.events FINAL WHERE {DATASETS} AND class_uid IN {CLASSES}"),
                     ("toStartOfInterval(time, INTERVAL 5 MINUTE)", SLOT)):
        check(old, sql.count(old), 1)
        sql = sql.replace(old, new)
    return sql


def manifest_labels(records):
    labels = defaultdict(list)
    for r in records:
        start, end = [datetime.fromisoformat(r[k]).replace(tzinfo=timezone.utc) for k in ("InicioUtc", "FinUtc")]
        if end < start:
            raise ValueError("Intervalo invertido en el manifiesto")
        for slot in range(int(start.timestamp())//300, int(end.timestamp())//300+1):
            labels[slot].append(r["Tecnica"])
    return labels


def original_labels(sources):
    """Solo evidencia en bruto. No usar la tabla de detecciones ni las etiquetas inferidas."""
    path = WORK / "originals.json"
    frozen = sources.json(path)
    check("originales de P4", sources.hashes[str(path)], ORIGINALS)
    sources.read(REF)
    check("referencia P4", sources.hashes[str(REF)], frozen["reference"])
    labels = defaultdict(set)
    for r in inventory():
        events = frozen["events"].get(r["step"], [])
        if usable(r, events):
            for e in events:
                labels[DAYS[r["day"]][0], r["host"], e["utc_ms"]//300000].add(r["step"])
    check("confirmados", len(set.union(*labels.values())), 51)
    return labels


def read_windows(sources, client):
    labels = original_labels(sources)
    lab = manifest_labels(sources.csv(MANIFEST))
    check("manifiesto", (len(lab), sum(map(len, lab.values()))), (4, 29))
    features = sources.query(client, "p5_features", feature_sql())
    columns = [k for k in features[0] if k not in {*FEATURES_CIRCULARES, "host", "dataset_id", "ventana"}]
    check("configuración C", len(columns), 34)
    check("control de volumen", columns[0], "n_eventos")
    alerts = sources.query(client, "p5_alerts", f"""
        SELECT dataset_id, device_hostname AS host, {SLOT} AS slot, rule_level,
               src_class_uid IN {CLASSES} AS common, count() AS n
        FROM tfg.alerts_v2 FINAL WHERE {DATASETS} GROUP BY dataset_id, host, slot, rule_level, common
        ORDER BY dataset_id, host, slot, rule_level, common""")
    levels, full = Counter(), Counter()
    for a in alerts:
        key = a["dataset_id"], a["host"], a["slot"]
        lev = LEVELS.index(a["rule_level"])+1
        check("severidad", lev <= 5, True)
        full[key] = max(lev, full[key])
        if a["common"]:
            levels[key] = max(lev, levels[key])

    datasets = {ds: "day"+d for d, (ds, _) in DAYS.items()} | {LAB+"base": "base", LAB+"ataque": "lab"}
    ordered = sorted(features, key=lambda x: (x["host"], x["ventana"], x["dataset_id"]))
    hosts = sorted({r["host"] for r in ordered if r["dataset_id"] not in datasets})
    check("equipos COMISET", len(hosts), 15)
    check("fragmentos", len({r["dataset_id"] for r in ordered if r["host"] in hosts}), 106)
    seen, keys, seq = set(), set(), Counter()
    rows = []
    for r in ordered:
        ds, host, slot = r["dataset_id"], r["host"], r["ventana"]
        group = datasets.get(ds, CAL)
        key = ds, host, slot
        keys.add(key)
        unit = (group, host, slot)
        if unit in seen:
            raise ValueError("Dos fragmentos para la misma ventana")
        seen.add(unit)
        stamp = datetime.fromtimestamp(slot * 300, timezone.utc).strftime("%Y-%m-%d %H:%M")
        tag, detail = "unknown", ""
        if group == CAL:
            code = f"C{hosts.index(host)+1:02d}"
            seq[code] += 1
            name, tag = f"{code}-{seq[code]:03d}", "calibration"
        else:
            code = host.split(".")[0].upper() if group.startswith("day") else "VM"
            name = f"{group}-{code}-{stamp[-5:]}"
            if group == "lab":
                if slot in lab:
                    detail = "|".join(sorted(set(lab[slot])))
                    tag = "blocked" if detail == "T1055" else "test"
                else:
                    tag = "preparation"
            elif group == "base":
                tag = "residue" if stamp == "2026-07-30 10:50" else "reference"
            else:
                steps = labels.pop((ds, code, slot), set())
                if steps:
                    detail, tag = "|".join(sorted(steps)), "confirmed"
        rows.append(dict(name=name, host=code, group=group, label=tag, detail=detail,
                         sigma=levels[key], sigma_full=full[key], clean=not bool(marcar_indicios(r)),
                         values=[r[k] for k in columns]))
    check("alertas sin ventana", set(full)-keys, set())
    check("referencias sin ventana", len(labels), 0)
    check("identificadores de ventana", len({w["name"] for w in rows}), len(rows))
    check("cohortes", Counter(r["group"] for r in rows), dict(cal=440, lab=15, base=66, day1=28, day2=32))
    check("etiquetas VM", Counter(w["label"] for w in rows if w["host"] == "VM"),
          dict(reference=65, residue=1, preparation=11, test=3, blocked=1))
    return rows, columns


def folds(rows, filtered):
    """Los grupos de calibración nunca aportan ejemplos a su propio ajuste."""
    cal = np.array([r["group"] == CAL for r in rows])
    eligible = cal & np.array([r["clean"] or not filtered for r in rows])
    for host in sorted({w["host"] for w in rows if w["group"] == CAL}):
        held = np.array([w["host"] == host for w in rows])
        yield host, np.flatnonzero(eligible & ~held), np.flatnonzero(held & cal)
    yield "external", np.flatnonzero(eligible), np.flatnonzero(~cal)


def score_fold(job):
    """El paralelismo es entre ajustes. Cada bosque evalúa sus árboles en orden estable."""
    train, test = job
    scaler = StandardScaler().fit(train)
    train, test = scaler.transform(train), scaler.transform(test)
    scores = []
    for seed in SEEDS:
        model = IsolationForest(n_estimators=200, contamination=0.05, random_state=seed, n_jobs=1)
        scores.append(-model.fit(train).score_samples(test))
    return np.array(scores).T


def fit(rows, columns, workers):
    x = np.asarray([w["values"] for w in rows], dtype=float)
    check("variables finitas", bool(np.isfinite(x).all()), True)
    jobs, targets, sizes, result = [], [], {}, {}
    for mode in FITS:
        sizes[mode] = {}
        for model in MODELS:
            data = x if model == "ml1" else x[:, [columns.index("n_eventos")]]
            result[mode, model] = np.full((len(x), len(SEEDS)), np.nan)
            for key, train, test in folds(rows, mode == "filtered"):
                sizes[mode][key] = len(train)
                jobs.append((data[train], data[test]))
                targets.append((mode, model, test))
    with ProcessPoolExecutor(max_workers=workers) as pool:
        for (mode, model, test), scores in zip(targets, pool.map(score_fold, jobs), strict=True):
            result[mode, model][test] = scores
    for scores in result.values():
        check("puntuaciones finitas", bool(np.isfinite(scores).all()), True)
    return result, sizes


def majority(scores):
    """Sexto voto de diez. A igualdad con el umbral la ventana sí se marca."""
    if scores.ndim != 2 or scores.shape[1] != 10 or not np.isfinite(scores).all():
        raise ValueError("Se necesitan diez puntuaciones finitas por ventana")
    return np.sort(scores, axis=1)[:, -6]


def threshold(sigma, scores, budget):
    """Mínimo representable para >=. Las ventanas que ya marca Sigma no gastan plazas."""
    room = budget - int(sigma.sum())
    if room < 0:
        return None
    extra = np.sort(scores[~sigma])[::-1]
    return nextafter(float(extra[room]), inf) if room < len(extra) else 0.0


def curve(scores, labels):
    """Curva individual del detector en el laboratorio etiquetado, sin selección de umbral."""
    precision, recall, thresholds = precision_recall_curve(labels, scores)
    points = [dict(score=float(t), precision=float(p), recall=float(r))
              for t, p, r in zip(thresholds, precision[:-1], recall[:-1], strict=True)]
    return dict(ap=float(average_precision_score(labels, scores)), roc_auc=float(roc_auc_score(labels, scores)),
                points=points)


def masks(rows):
    def by(name):
        return np.array([w["label"] == name for w in rows])

    return dict(cal=by("calibration"), lab=by("test") | by("blocked"), base=by("reference"),
                blocked=by("blocked"), day1=by("confirmed") & np.array([w["group"] == "day1" for w in rows]),
                day2=by("confirmed") & np.array([w["group"] == "day2" for w in rows]),
                unknown1=by("unknown") & np.array([w["group"] == "day1" for w in rows]),
                unknown2=by("unknown") & np.array([w["group"] == "day2" for w in rows]))


def changes(rows, selected, reference, mask):
    return "|".join(rows[i]["name"] for i in np.flatnonzero(selected & ~reference & mask))


def measure(rows, selected, reference, groups):
    counts = {k: int((selected & mask).sum()) for k, mask in groups.items()}
    lab, base = counts["lab"], counts["base"]
    positive = groups["lab"] | groups["day1"] | groups["day2"]
    return dict(**counts, recall=round(lab/int(groups["lab"].sum()), 6),
                precision=round(lab/(lab+base), 6) if lab+base else None,
                within_test_cost=int(base <= int((reference & groups["base"]).sum())),
                gained=changes(rows, selected, reference, positive),
                lost=changes(rows, reference, selected, positive),
                base_added=changes(rows, selected, reference, groups["base"]),
                base_removed=changes(rows, reference, selected, groups["base"]))


def calibration_ci(rows, selected):
    hosts = defaultdict(Counter)
    for w, hit in zip(rows, selected, strict=True):
        if w["group"] == CAL:
            hosts[w["host"]]["n"] += 1
            hosts[w["host"]]["marked"] += int(hit)
    return summarize(list(hosts.values()), {"rate": ("marked", "n")})["metrics"]["rate"]


def sigma_cut(levels, level):
    return levels >= LEVELS.index(level)+1


def compare(rows, scores):
    groups = masks(rows)
    cal = groups["cal"]
    levels = np.array([w["sigma"] for w in rows])
    full_levels = np.array([w["sigma_full"] for w in rows])
    totals = {k: int(v.sum()) for k, v in groups.items()}
    majority_scores = {key: majority(a) for key, a in scores.items()}
    test = groups["base"] | groups["lab"]
    curves = {}
    for (mode, model), values in majority_scores.items():
        curves[mode+"_"+model] = curve(values[test], groups["lab"][test])
    curves["sigma"] = curve(levels[test], groups["lab"][test])
    table, votes, thresholds = [], [], {}
    for budget_level in BUDGETS:
        ref = sigma_cut(levels, budget_level)
        budget = int(ref[cal].sum())
        for cut in LEVELS:
            sig = sigma_cut(levels, cut)
            for mode, model in [("-", "off"), ("-", "all_sources"), *scores]:
                score = majority_scores.get((mode, model))
                limit = None
                if score is None:
                    selected = sig if model == "off" else sigma_cut(full_levels, cut)
                else:
                    limit = threshold(sig[cal], score[cal], budget)
                    if limit is None:
                        # Se publica el coste de Sigma aunque no quepa ni con el modelo desactivado.
                        continue
                    thresholds[budget_level, cut, mode, model] = limit
                    decision = (scores[mode, model] >= limit).sum(axis=1) >= 6
                    check("mayoría", bool(np.array_equal(decision, score >= limit)), True)
                    selected = sig | decision
                    check("presupuesto conjunto", int(selected[cal].sum()) <= budget, True)
                stats = measure(rows, selected, ref, groups)
                interval = calibration_ci(rows, selected)
                low, high = interval["ci95"] or (None, None)
                table.append(dict(budget=budget_level, cap=budget, sigma=cut, fit=mode, model=model,
                                  threshold=limit, admissible=int(stats["cal"] <= budget), **stats,
                                  cal_low=low, cal_high=high, draws=interval["valid_draws"]))
    for i, w in enumerate(rows):
        info = {k: w[k] for k in ("name", "group", "label", "detail", "sigma", "sigma_full")}
        for (mode, model), values in scores.items():
            decisions = {}
            for b in BUDGETS:
                for cut in LEVELS:
                    limit = thresholds.get((b, cut, mode, model))
                    if limit is not None:
                        decisions[f"votes_{b}_{cut}"] = "".join(str(int(v >= limit)) for v in values[i])
            votes.append(dict(**info, fit=mode, model=model, sixth=majority_scores[mode, model][i],
                              **{f"seed{s}": score for s, score in enumerate(values[i])}, **decisions))
    return dict(totals=totals, curves=curves, distributions=distributions(rows, scores)), table, votes


def label_audit(sources, client):
    """Diagnóstico posterior. Señales de nivel medio o superior en intervalos exactos de la VM."""
    records = sources.csv(MANIFEST)
    alerts = sources.query(client, "p5_lab_intervals", f"""
        SELECT toUnixTimestamp64Milli(time) AS ms, arraySort(technique_ids) AS tags, rule_level
        FROM tfg.alerts_v2 FINAL WHERE dataset_id='{LAB}ataque' AND src_class_uid IN {CLASSES}
        AND rule_level IN ('medium','high','critical') ORDER BY ms, alert_id""")
    intervals = defaultdict(list)
    for r in records:
        def millis(key):
            when = datetime.fromisoformat(r[key]).replace(tzinfo=timezone.utc)
            return int(when.timestamp())*1000 + when.microsecond//1000

        intervals[r["Tecnica"]].append((millis("InicioUtc"), millis("FinUtc")))
    audit = {}
    for tech, times in intervals.items():
        slots = {a//300000 for a, _ in times}
        check("una ventana por técnica", len(slots), 1)
        window = [a for a in alerts if a["ms"]//300000 in slots]
        inside = [a for a in window if any(lo <= a["ms"] <= hi for lo, hi in times)]
        match = [a for a in inside if any(t.split(".")[0] == tech.split(".")[0] for t in a["tags"])]
        audit[tech] = dict(tests=len(times), window_alerts=len(window), inside=len(inside),
                           parent_matches=len(match), tags=sorted({t for a in window for t in a["tags"]}),
                           last_test_ms=max(b for _, b in times), first_alert_ms=min((a["ms"] for a in window), default=None))
    return audit


def distributions(rows, scores):
    """Descriptivos para interpretar la transferencia del umbral entre máquinas."""
    x = np.array([w["values"] for w in rows])
    metrics = {}
    for group, mask in masks(rows).items():
        value = majority(scores["complete", "ml1"])[mask]
        metrics[group] = dict(events_median=float(np.median(x[mask, 0])), score_min=float(value.min()),
                              score_median=float(np.median(value)), score_max=float(value.max()))
    return metrics
