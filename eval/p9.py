"""F7 P9. Hitos distintos en la cola de F6.3, con esperanza exacta en los empates."""
from collections import Counter, defaultdict
from fractions import Fraction
from math import comb, isfinite

from eval.apt29_reference import DAYS, WORK
from eval.metrics import check, index
from eval.run_evaluation import digest
from eval.substeps import OUT

LIMITS = (5, 10, 20, 50)
ORDERS = ("variety", "severity")


def top_k(rows, order, k):
    """Calcula E[hitos], E[alertas] y E[filas sin hito] sin recurrir al segundo criterio del portal."""
    if not 0 < k <= len(rows):
        raise ValueError(f"Presupuesto inválido {k}")
    threshold = sorted((r[order] for r in rows), reverse=True)[k-1]
    fixed = [r for r in rows if r[order] > threshold]
    tied = [r for r in rows if r[order] == threshold]
    n, take = len(tied), k-len(fixed)
    probability = {step: Fraction(1) for r in fixed for step in r["steps"]}
    count = Counter(step for r in tied for step in r["steps"])
    for step, m in count.items():
        if step not in probability:
            probability[step] = 1 - Fraction(comb(n-m, take), comb(n, take))

    def expected(fn):
        return sum(map(fn, fixed)) + Fraction(take, n) * sum(map(fn, tied))

    return dict(order=order, k=k, cutoff=threshold, guaranteed_rows=len(fixed), tied_rows=n, take=take,
                steps=float(sum(probability.values())), alerts=float(expected(lambda r: r["alerts"])),
                unlinked=float(expected(lambda r: not r["steps"])),
                probability={s: float(p) for s, p in sorted(probability.items())})


def attach(rows, steps, details):
    """Una alerta solo puede estar en una fila del día. Un hito puede aparecer en varias."""
    by_alert = {}
    index(rows, "row_id")
    for pos, r in enumerate(rows, 1):
        if not isfinite(r["variety"]) or not 1 <= r["severity"] <= 5:
            raise ValueError("Puntuación inválida")
        check("Tamaño de la fila", len(r["ids"]), r["alerts"])
        r["steps"] = set()
        for uid in r["ids"]:
            if uid in by_alert:
                raise ValueError("Alerta en dos filas de la misma cola")
            by_alert[uid] = pos
    links = defaultdict(set)
    for step in steps:
        if step["confirmed"] != "1" or step["alert"] != "1":
            continue
        name = step["step"]
        for e in details[name]:
            for a in e["alerts"]:
                pos = by_alert.get(a["id"])
                check(f"Posición de la alerta en {name}", pos, a["position"])
                rows[pos-1]["steps"].add(name)
                links[name].add(a["id"])
        if not links[name]:
            raise ValueError(f"Hito sin alerta vinculada {name}")
    return len(set().union(*links.values())), len(links)


def evaluate(sources, client):
    p4 = sources.json(OUT / "subpasos.json")
    details = sources.json(WORK / "trazas.json")
    check("Trazas de P4", digest(details), p4["trace_sha256"])
    steps = sources.csv(OUT / "subpasos.csv")
    check("Subpasos", set(index(steps, "step")), set(details))
    check("Inventario de P4", len(steps), 140)
    result, table = {}, []
    for day, (ds, _) in DAYS.items():
        rows = sources.query(client, "p9_"+day, f"""
            SELECT row_id, variety, severity_id AS severity, alert_count AS alerts, arraySort(alert_ids) AS ids
            FROM tfg.alert_rows FINAL WHERE dataset_id='{ds}'
            ORDER BY variety DESC, severity_id DESC, last_seen DESC, row_id""")
        expected = p4["days"][day]
        check("Filas", len(rows), expected["queue"])
        queue = [dict(row_id=r["row_id"], ids=r["ids"]) for r in rows]
        check("Cola congelada de P4", digest(queue), p4["sha256"]["tfg/queue_"+day])
        n_alerts, n_steps = attach(rows, [s for s in steps if s["day"] == day], details)
        check("Hitos y alertas", (n_steps, n_alerts), (expected["counts"]["alert"], expected["distinct_alerts"]))
        points = [top_k(rows, order, k) for k in LIMITS for order in ORDERS]
        result[day] = dict(rows=len(rows), alerts=sum(r["alerts"] for r in rows), linked_alerts=n_alerts,
                           steps=n_steps, linked_rows=sum(bool(r["steps"]) for r in rows), points=points)
        for p in points:
            compact = {key: round(v, 6) if isinstance(v, float) else v for key, v in p.items() if key != "probability"}
            table.append(dict(day=day, **compact))
    return result, table
