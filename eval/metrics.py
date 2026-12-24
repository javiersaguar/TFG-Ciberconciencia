"""Métricas de F7. La unidad de remuestreo es la captura o el equipo completo."""
from collections import Counter, defaultdict

import numpy as np

PATTERNS = ("P1", "P2", "P3")
SEED = 20261224
DRAWS = 10_000


def check(name, actual, expected):
    if actual != expected:
        raise ValueError(f"{name}: se esperaba {expected}, se obtuvo {actual}")


def index(rows, key):
    result = {}
    for row in rows:
        k = row[key]
        if k in result:
            raise ValueError(f"{key} duplicado: {k}")
        result[k] = row
    return result


def classify(campaigns, truth, reviews):
    """Una revisión expresa prevalece sobre la suposición de la ficha."""
    observed = index(campaigns, "campaign_id")
    labels = {}
    if reviews.keys() - observed.keys():
        raise ValueError(f"Revisiones sin campaña: {reviews.keys() - observed.keys()}")
    for uid, c in observed.items():
        ds, pattern = c["dataset_id"], c["pattern_id"]
        if ds not in truth or pattern not in PATTERNS:
            raise ValueError(f"Captura o patrón desconocido en {uid}")
        if uid in reviews:
            r = reviews[uid]
            check(uid, (ds, pattern), (r["dataset_id"], r["pattern_id"]))
            if r["category"] not in ("V", "M", "R"):
                raise ValueError(f"Etiqueta inválida en {uid}")
            labels[uid] = r["category"]
        elif pattern in truth[ds]:
            labels[uid] = "V"
        else:
            raise ValueError(f"Campaña inesperada sin revisión: {uid}")
    return labels


def per_capture(truth, alerts, campaigns, labels, uncertain, patterns):
    """Una fila de conteos por captura, también cuando no hay ninguna alerta."""
    by_dataset = defaultdict(list)
    for c in campaigns:
        if c["pattern_id"] in patterns:
            by_dataset[c["dataset_id"]].append(c)
    results = []
    for ds in sorted(truth):
        rows = by_dataset[ds]
        observed, correct, evidence = set(), set(), set()
        counts = Counter()
        for row in rows:
            uid, pattern = row["campaign_id"], row["pattern_id"]
            category = labels[uid]
            counts[category] += 1
            counts["flipped"] += (category == "V") != (uid in uncertain)
            observed.add(pattern)
            if category == "V":
                correct.add(pattern)
            evidence.update(row["related_event_uids"])
        expected = truth[ds].intersection(patterns)
        available = alerts.get(ds, set())
        used = len(evidence & available)
        results.append(dict(alerts=len(available), evidence=used, ungrouped=len(available) - used,
                            campaigns=len(rows), saved=used - len(rows),
                            V=counts["V"], M=counts["M"], R=counts["R"], flipped=counts["flipped"],
                            malicious=counts["V"] + counts["M"], expected=len(expected),
                            matched=len(expected & observed), confirmed=len(expected & correct)))
    return results


def bootstrap(rows):
    """Suma las columnas sobre las mismas extracciones, incluso si hay grupos sin casos."""
    rng = np.random.default_rng(SEED)
    n = len(rows)
    if not n:
        raise ValueError("Muestra vacía")
    matrix = np.array([[r[k] for k in rows[0]] for r in rows], dtype=float)
    weights = rng.multinomial(n, [1 / n] * n, size=DRAWS)
    return dict(zip(rows[0], (weights @ matrix).T, strict=True))


def estimate(point, values):
    interval = None
    if len(values) and np.ptp(values) > 1e-12:
        interval = np.percentile(values, [2.5, 97.5]).round(6).tolist()
    return {"value": round(point, 6) if point is not None else None, "ci95": interval,
            "valid_draws": len(values)}


def ratio(totals, draws, numerator, denominator):
    valid = draws[denominator] > 0
    point = totals[numerator] / totals[denominator] if totals[denominator] else None
    return estimate(point, draws[numerator][valid] / draws[denominator][valid])


def summarize(rows, ratios):
    totals = {k: sum(r[k] for r in rows) for k in rows[0]}
    draws = bootstrap(rows)
    return {"groups": len(rows), "counts": totals,
            "metrics": {k: ratio(totals, draws, *pair) for k, pair in ratios.items()}}


RATIOS = {
    "precision": ("V", "campaigns"),
    "precision_flipped": ("flipped", "campaigns"),
    "malicious_share": ("malicious", "campaigns"),
    "recall": ("confirmed", "expected"),
    "raw_recall": ("matched", "expected"),
    "reduction_global": ("saved", "alerts"),
    "reduction_evidence": ("saved", "evidence"),
}


def cohort(truth, alerts, campaigns, labels, uncertain):
    return {name: summarize(per_capture(truth, alerts, campaigns, labels, uncertain, patterns), RATIOS)
            for name, patterns in [("total", PATTERNS), *((p, [p]) for p in PATTERNS)]}


def paired_difference(before, after):
    """Los dos vectores contienen las mismas capturas en el mismo orden, incluidas las vacías."""
    check("Parejas de F3", len(before), len(after))
    rows = [{tag + k: v for tag, row in (("a_", a), ("b_", b)) for k, v in row.items()}
            for a, b in zip(before, after, strict=True)]
    draws = bootstrap(rows)
    totals = {k: sum(row[k] for row in rows) for k in rows[0]}
    differences = {}
    for key in ("precision", "recall", "reduction_global", "reduction_evidence"):
        num, den = RATIOS[key]
        valid = (draws["a_" + den] > 0) & (draws["b_" + den] > 0)
        values = [draws[p + num][valid] / draws[p + den][valid] for p in ("a_", "b_")]
        point = None
        if totals["a_" + den] and totals["b_" + den]:
            point = totals["b_" + num] / totals["b_" + den] - totals["a_" + num] / totals["a_" + den]
        differences[key] = estimate(point, values[1] - values[0])
    return differences


def alert_changes(common, old_ids, alerts, campaigns):
    """Diagnóstico posterior de la diferencia de denominadores entre versiones."""
    evidence = {(c["dataset_id"], uid) for c in campaigns for uid in c["related_event_uids"]}
    previous = {(ds, uid) for ds in common for uid in old_ids.get(ds, set())}
    current = set()
    added = {}
    for alert in alerts:
        key = (alert["dataset_id"], alert["alert_id"])
        if key[0] not in common:
            continue
        current.add(key)
        if key not in previous:
            rule = added.setdefault(alert["rule_id"], {"title": alert["rule_title"], "added": 0, "evidence": 0})
            rule["added"] += 1
            rule["evidence"] += key in evidence
    return {"retained": len(current & previous), "removed": len(previous - current), "new_by_rule": added}


def comiset(exposure, alerts, campaigns, datasets):
    """Agrupa fragmentos v2 por equipo antes del remuestreo. Excluye el piloto y las pruebas."""
    by_host = defaultdict(Counter)
    hosts = {}
    for row in exposure:
        ds, host = row["dataset_id"], row["device_hostname"]
        if ds in hosts or not host or row["ms"] < 0:
            raise ValueError(f"Exposición no válida en {ds}")
        hosts[ds] = host
        by_host[host]["ms"] += row["ms"]
    check("Fragmentos COMISET", set(hosts), datasets)
    rules = set()
    for a in alerts:
        ds = a["dataset_id"]
        if ds in hosts:
            host = hosts[ds]
            check(f"Equipo de {ds}", a["device_hostname"], host)
            rules.add(a["rule_id"])
            by_host[host]["alerts"] += 1
            by_host[host]["high"] += a["rule_level"] in {"high", "critical"}
    for c in campaigns:
        if c["dataset_id"] in hosts:
            by_host[hosts[c["dataset_id"]]]["campaigns"] += 1
    rows = [dict(hours=c["ms"] / 3_600_000, alerts=c["alerts"], high=c["high"], campaigns=c["campaigns"])
            for _, c in sorted(by_host.items())]
    return {"fragments": len(hosts), "rules": len(rules),
            **summarize(rows, {k + "_per_hour": (k, "hours") for k in ("alerts", "high", "campaigns")})}
