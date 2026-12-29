"""Interpretación reproducible de los registros locales de E5.4."""
import json
from pathlib import Path
import sys

from ..e53.compare.manifest import pinned
from .profiles import APT, BACKGROUND, FAULTS, PROFILES, duration

RAW = [f"raw.host.windows/{i}" for i in range(6)]
MIX = "1c0e85ce390d7b83398c43b36c4f1adc621b2dd442497debd69d5534422aefd3"
SOLO = "b75cc1587298331c96fdf0d41df8d81ca54bf41bc1040ce555209ee92ae6f6a2"


def raw(row):
    if "gap" in row:
        return None
    values = [row["lag"][k] for k in RAW]
    if min(values) < 0:
        raise ValueError("Cola negativa")
    return sum(values), max(values), sum(row["offsets"][k] for k in RAW)


def recovery(rows, nodes, since, restored):
    """Se exige avance durante la emisión, sin puentear huecos de muestreo."""
    streak = []
    for row in rows:
        t = row["ms"]
        lag = raw(row)
        if t < restored or not row["sending"] or lag is None or lag[0] > 6000 or lag[1] > 2000:
            streak.clear()
            continue
        node = min(nodes, key=lambda n: abs(n["ms"] - t))
        if abs(node["ms"] - t) > 6000 or not node["healthy"]:
            streak.clear()
            continue
        if streak and (not 4000 <= t - streak[-1][0] <= 7500 or lag[2] <= streak[-1][1]):
            streak.clear()
        streak.append((t, lag[2]))
        if len(streak) == 3:
            return (t - since) / 1000
    return None


def ramp(rows, start):
    levels = []
    for i, speed in enumerate((1, 2, 4, 8)):
        begin = start + i * 240000
        part = [(r["ms"] - begin, raw(r)) for r in rows
                if begin <= r["ms"] < begin + 240000 and r["sending"]]
        valid = [(t, v[0]) for t, v in part if v is not None]
        complete = (len(valid) == len(part) and bool(valid) and valid[0][0] <= 7500
                    and valid[-1][0] >= 232500
                    and all(0 < b[0] - a[0] <= 7500 for a, b in zip(valid, valid[1:])))
        growth = None
        if complete:
            # Cuatro cortes separados un minuto, con un máximo de media muestra de desfase.
            growth = False
            for t, n in valid:
                if t > 57500:
                    break
                cuts = [min(valid, key=lambda x: abs(x[0] - t - j * 60000)) for j in range(4)]
                if (all(abs(c[0] - t - j * 60000) <= 3000 for j, c in enumerate(cuts))
                        and all(b[1] > a[1] for a, b in zip(cuts, cuts[1:]))
                        and all(v > 0 for stamp, v in valid if t < stamp <= cuts[-1][0])):
                    growth = True
                    break
        levels.append(dict(speed=speed, sustained_growth=growth,
                           peak=max((n for _, n in valid), default=None)))
    return levels


def read(folder, name):
    return json.loads((folder / f"{name}.json").read_text())


def series(folder, name):
    rows = [json.loads(line) for line in (folder / f"{name}.jsonl").read_text().splitlines()]
    if not rows or any(a["ms"] >= b["ms"] for a, b in zip(rows, rows[1:])):
        raise ValueError(f"Serie incompleta o desordenada en {name}")
    return rows


def report(folder, control=None):
    plan, audit = read(folder, "plan"), read(folder, "audit")
    profile, sent = plan["profile"], audit["envio"]
    rows, nodes = series(folder, "lag"), series(folder, "node")
    start, end = audit["inicio_ms"], audit["enviado_ms"]
    solo = profile == "control"
    expected = {APT: 196081} if solo else {APT: 196081, BACKGROUND: 5255470}
    total = sum(expected.values())
    ref = json.loads(pinned("v4/referencia.json"))
    ref = {k: v for k, v in ref.items() if k not in ("reglas", "secuencias")}
    members = read(folder, "members")
    hpa = read(folder, "hpa")["spec"]
    latency = audit["datos"][APT]["alerts_v4"]
    if not (plan["live"] and plan["stages"] == [list(pair) for pair in PROFILES[profile]]
            and profile == audit["perfil"] and sent["logical_sha256"] == (SOLO if solo else MIX)
            and sent["scheduled_ns"] == duration(profile) * 10**9
            and sent["counts"] == expected and sent["sends"] == total):
        raise ValueError("Calendario distinto del registrado")
    if not (len(members) == 3 and all(members) and sorted(sum(members, [])) == list(range(6))
            and (hpa["minReplicas"], hpa["maxReplicas"]) == (3, 6)
            and hpa["scaleTargetRef"]["name"] == "servicio"
            and hpa["metrics"][0]["external"]["target"]["averageValue"] in ("2000", "2k")):
        raise ValueError("Reparto o política de escalado incorrectos")
    if not (latency["n"] == ref["alertas"] and 0 <= latency["p50"] <= latency["p95"] <= latency["p99"]
            and audit["datos"].keys() == expected.keys() and audit["datos"][APT]["eventos"] == ref["eventos"]
            and audit["apt29"] == ref):
        raise ValueError("APT29 difiere de la referencia v4")
    if not (len(audit["readback"]) == 6 and all(len(h) == 64 for h in audit["readback"])
            and sum(sent["partitions"].values()) == sent["send_delay"]["count"] == total
            and all(rows[-1]["offsets"][key] == sent["partitions"].get(str(i), 0) for i, key in enumerate(RAW))
            and sent["pending"] == 0 and sent["ack"]["count"] == total and rows[-1].get("drained")
            and raw(rows[-1]) == (0, 0, total) and not rows[-1]["sending"]):
        raise ValueError("Relectura o vaciado incompletos")
    if not (start < end and rows[-1]["start"] == start and rows[-1]["ms"] >= end
            and rows[0]["ms"] <= start + 7500 and nodes[0]["ms"] <= start + 7500
            and nodes[-1]["ms"] >= end and any(r["sending"] for r in rows)):
        raise ValueError("Muestreo fuera del intervalo")
    for key, n in expected.items():
        data = audit["datos"][key]
        if data["registros"] != n or data["eventos"] + sum(data["rechazos"].values()) != n:
            raise ValueError(f"Balance de eventos incorrecto en {key}")
    paired = None
    if control:
        if solo or read(control, "plan")["profile"] != "control":
            raise ValueError("Se necesita el control de APT29")
        baseline = report(control)
        paired = (baseline["timing_valid"] and read(control, "plan")["configuration"] == plan["configuration"]
                  and read(control, "audit")["apt29"] == audit["apt29"])
    delay = sent["send_delay"]
    valid = sent["timing_valid"] is True and delay["p99_ms"] <= 250 and delay["max_ms"] <= 1000
    recovered = None
    if profile in FAULTS:
        fault = read(folder, "fault")
        if profile != "node" and (not fault.get("replacement") or fault["replacement"] == fault["uid"]):
            raise ValueError("No consta la sustitución del pod")
        if profile == "node" and not (fault["resumed"] <= fault["restored"]
                                      and 60000 <= fault["resumed"] - fault["ms"] <= 80000):
            raise ValueError("Duración incorrecta de la pausa del nodo")
        if (fault["type"] != profile or not 900000 <= fault["ms"] - start <= 915000
                or not fault["ms"] < fault["restored"] < end):
            raise ValueError("Incidencia fuera del intervalo o sin restauración")
        recovered = recovery(rows, nodes, fault["ms"], fault["restored"])
    if profile == "spike":
        recovered = recovery(rows, nodes, start + 960000, start + 960000)
    finish = max(end, audit["guardado_ms"])
    measured = [n["memory"] for n in nodes if start <= n["ms"] <= finish and n["memory"] is not None]
    gaps = sum("gap" in r for r in rows)
    # Posiciones publicadas entre la primera y última observación de cada tramo.
    rates, begin = [], start
    for span, speed in PROFILES[profile]:
        stop = begin + span * 1000 // speed
        points = [(r["ms"], raw(r)) for r in rows if begin <= r["ms"] < stop and "gap" not in r]
        rate = None
        if len(points) > 1:
            (t0, v0), (t1, v1) = points[0], points[-1]
            rate = round(1000 * (v1[0] + v1[2] - v0[0] - v0[2]) / (t1 - t0), 2)
        rates.append(dict(speed=speed, observed_records_s=rate, samples=len(points)))
        begin = stop

    def max_gap(samples):
        return max((b["ms"] - a["ms"] for a, b in zip(samples, samples[1:])), default=None)

    return dict(profile=profile, timing_valid=valid, control_match=paired, apt29=audit["apt29"],
                records_s=round(total * 1000 / (finish - start), 2), send_delay_ms=delay,
                alerts_ms=audit["datos"][APT]["alerts_v4"], drain_s=(finish - end) / 1000,
                peak_memory_bytes=max(measured), max_memory_gap_ms=max_gap(nodes), rates=rates,
                max_lag_gap_ms=max_gap(rows),
                lag_gaps=gaps, peak_lag=max(raw(r)[0] for r in rows if raw(r) is not None),
                recovered_s=recovered, ramp=ramp(rows, start) if profile == "ramp" else None)


if __name__ == "__main__":
    print(json.dumps(report(*map(Path, sys.argv[1:])), indent=2, sort_keys=True, ensure_ascii=False))
