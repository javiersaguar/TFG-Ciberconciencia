"""Comparación emparejada de resultados guardados, sin Docker ni acceso al clúster."""
import argparse
import json
from pathlib import Path
from statistics import median

from manifest import BASE, PARTITIONS, pinned

APT = "SDWIN-200501225525"
PILOT = "578d06844442ce208900b0af199db3c272ec889d3a1f4b5459e77621fb62ef46"
SHORT = "4aacc68f6d4ecab43cfc6df80024b794ba73889a5c24e158be619340f4bf6534"


def require(ok, detail):
    if not ok:
        raise ValueError(detail)


def read(path):
    return json.loads(path.read_text())


def series(path):
    return [json.loads(row) for row in path.read_text().splitlines()]


def queues(samples, partitions):
    names = {f"raw.host.windows/{p}" for p in range(partitions)}
    rows = []
    for sample in samples:
        lag = {k: v for k, v in sample["colas"].items() if k.startswith("raw.host.windows/")}
        require(lag.keys() == names and min(lag.values()) >= 0, "Muestra de particiones incompleta")
        rows.append([lag[f"raw.host.windows/{p}"] for p in range(partitions)])
    require(rows and not any(rows[-1]), "Cola de entrada no vacía al cierre")
    require(all(0 < b["s"] - a["s"] <= 10 for a, b in zip(samples, samples[1:])), "Hueco en las muestras")
    peaks, runs = [], []
    for values in zip(*rows):
        peaks.append(max(values))
        # Duración mínima observada, desde la primera hasta la última muestra consecutiva sobre el objetivo.
        since, longest = None, 0
        for row, value in zip(samples, values):
            if value > 2000:
                if since is None:
                    since = row["s"]
                longest = max(longest, row["s"] - since)
            else:
                since = None
        runs.append(round(longest, 1))
    return dict(peak_total=max(map(sum, rows)), peak_partition=max(peaks), by_partition=peaks,
                over_target_s=runs, samples=len(rows), final=0)


def resources(samples, start, end, mode):
    """Integrar solo la intersección con el envío y el drenaje, excluyendo Flink y la relectura."""
    require(end > start and samples[0]["ms"] <= start and samples[-1]["ms"] >= end, "Muestreo fuera del intervalo")
    cpu, readers, peak, seen = 0, 0, 0, []
    for a, b in zip(samples, samples[1:]):
        dt = b["ms"] - a["ms"]
        require(0 < dt <= 15000 and b["cpu_us"] >= a["cpu_us"], "Muestreo de CPU inválido")
        width = min(end, b["ms"]) - max(start, a["ms"])
        if width <= 0:
            continue
        require(3 <= a["desired"] <= 6 and 0 <= a["ready"] <= 6, "Fuera del presupuesto de lectores")
        if mode == "fixed":
            require(a["desired"] == a["ready"] == 6, "La referencia fija cambió de tamaño")
        cpu += (b["cpu_us"] - a["cpu_us"]) * width / dt
        readers += a["ready"] * width
        peak = max(peak, a["memory"], b["memory"])
        seen.append(a["ready"])
    return dict(cpu_s=round(cpu / 1e6, 3), memory_peak_gib=round(peak / 2**30, 3),
                reader_s=round(readers / 1000, 3), min_ready=min(seen), max_ready=max(seen))


def measure(folder, profile, mode, n):
    audit = read(folder / "audit.json")
    send, data = audit["envio"], audit["datos"]
    delay, count = send["send_delay"], send["sends"]
    require(profile == audit["perfil"] and count > 0 and count == send["ack"]["count"] == delay["count"]
            and not send["pending"] and sum(send["partitions"].values()) == count, "Entrega incompleta")
    require(len(audit["readback"]) == n and set(send["partitions"]) <= {str(i) for i in range(n)}
            and all(len(h) == 64 for h in audit["readback"]), "Relectura incompleta")
    require(send["scheduled_ns"] == (10 if profile == "pilot" else 1050) * 10**9, "Ritmo distinto")
    require(set(audit["identities"]) == {"alerts_v4", "signals_v4"}, "Faltan huellas de salidas")
    require(send["counts"] == {d: stats["registros"] for d, stats in data.items()}
            and sum(send["counts"].values()) == count, "Entradas por origen diferentes")
    for item in data.values():
        require(item["registros"] == item["eventos"] + sum(item["rechazos"].values()), "Pérdida o duplicado")
    readers = read(folder / "members.json")
    require(len(readers) == (6 if mode == "fixed" else 3) and all(readers) and
            sorted(p for group in readers for p in group) == list(range(n)), "Reparto inicial incorrecto")
    if profile == "pilot":
        require(send["logical_sha256"] == PILOT and audit["apt29"] is None
                and send["counts"] == {APT: 107, "COMISET-20220706-06-R00": 14058}
                and not any(item["rechazos"] for item in data.values()), "Piloto diferente del de E5.2")
    else:
        expected = json.loads(pinned("v4/referencia.json"))
        for key in ("reglas", "secuencias"):
            del expected[key]
        require(audit["apt29"] == expected, "APT29 difiere de la v4 congelada")
        if profile == "short":
            require(send["logical_sha256"] == SHORT, "Mezcla distinta de la referencia")
        else:
            require(set(data) == {APT}, "Control con fondo")
    start, stop = audit["inicio_ms"], audit["enviado_ms"]
    end = max(stop, audit["guardado_ms"])
    latencies = data[APT]["alerts_v4"]
    if profile != "pilot":
        require(latencies.get("n") == expected["alertas"] and
                0 <= latencies["p50"] <= latencies["p95"] <= latencies["p99"], "Faltan latencias de APT29")
    footprint = resources(series(folder / "node.jsonl"), start, end, mode)
    status = []
    if mode == "keda":
        hpa = read(folder / "hpa.json")
        spec = hpa["spec"]
        metric, = spec["metrics"]
        require((spec["minReplicas"], spec["maxReplicas"]) == (3, 6)
                and spec["scaleTargetRef"]["name"] == "servicio"
                and metric["external"]["metric"]["name"] == "s0-kafka-raw-host-windows"
                and metric["external"]["target"]["type"] == "AverageValue"
                and metric["external"]["target"]["averageValue"] in ("2000", "2k"),
                "Política de escalado incorrecta")
        for name, window, period in (("scaleUp", 0, 15), ("scaleDown", 30, 30)):
            behavior = spec["behavior"][name]
            require(behavior["stabilizationWindowSeconds"] == window and
                    behavior["policies"] == [{"type": "Pods", "value": 1, "periodSeconds": period}], name)
        status = sorted((e["firstTimestamp"], e["message"], e.get("count", 1))
                        for e in read(folder / "events.json")["items"]
                        if e["reason"] == "SuccessfulRescale" and e["involvedObject"]["uid"] == hpa["metadata"]["uid"])
    return dict(profile=profile, mode=mode, partitions=n, count=count,
                valid=send["timing_valid"] is True and delay["p99_ms"] <= 250 and delay["max_ms"] <= 1000,
                sender=delay, schedule=send["logical_sha256"], sent_ns=send["scheduled_ns"],
                readback=audit["readback"], identities=audit["identities"], apt29=audit["apt29"],
                sent_by_partition=[send["partitions"].get(str(i), 0) for i in range(n)],
                counts={d: {k: item[k] for k in ("registros", "eventos", "rechazos", "campanas")}
                        for d, item in data.items()},
                throughput=round(count * 1000 / (end - start), 2), drain_ms=end-stop,
                alert_ms=latencies, queues=queues(series(folder / "lag.jsonl"), n), resources=footprint,
                changes=status)


def paired(fixed, automatic):
    require(fixed["mode"] == "fixed" and automatic["mode"] == "keda", "Falta una condición")
    require(fixed["valid"] and automatic["valid"], "Emisor fuera de tolerancia")
    for key in ("profile", "partitions", "count", "schedule", "sent_ns", "readback", "sent_by_partition", "apt29", "counts"):
        require(fixed[key] == automatic[key], f"Pareja no comparable: {key}")
    require(fixed["identities"] == automatic["identities"], "Diferencias en alertas o señales de la mezcla")

    def primary(m):
        return dict(throughput=m["throughput"], drain_ms=m["drain_ms"], peak_total=m["queues"]["peak_total"],
                    peak_partition=m["queues"]["peak_partition"], cpu_s=m["resources"]["cpu_s"],
                    reader_s=m["resources"]["reader_s"], memory_peak_gib=m["resources"]["memory_peak_gib"],
                    **{f"alert_{p}_ms": m["alert_ms"].get(p) for p in ("p50", "p95", "p99")})

    a, b = primary(fixed), primary(automatic)
    delta = {key: round(b[key] - x, 3) if None not in (x, b[key]) else None for key, x in a.items()}
    return dict(fixed=a, keda=b, delta=delta, automatic_changes=automatic["changes"],
                peak_by_partition={m["mode"]: m["queues"]["by_partition"] for m in (fixed, automatic)},
                over_target_s={m["mode"]: m["queues"]["over_target_s"] for m in (fixed, automatic)})


def compare(suite):
    from run import schedule
    plan = read(suite / "plan.json")
    kind, n = plan["kind"], plan["partitions"]
    require(kind in ("matrix", "pilot") and plan["base"] == BASE and n in PARTITIONS, "Plan sin ejecutar o base incorrecta")
    expected = schedule(kind, n)
    require(expected == list(map(tuple, plan["rows"])), "Plan incompleto")
    metrics = {}
    for profile, pair, mode in expected:
        folder = suite / f"{profile}-{pair}-{mode}"
        item = measure(folder, profile, mode, n)
        require(item["valid"], f"Envío inválido: {folder.name}")
        metrics[pair, mode] = item
    pairs = []
    for pair in range(1, 4 if kind == "matrix" else 2):
        fixed, automatic = (metrics[pair, mode] for mode in ("fixed", "keda"))
        if kind == "matrix":
            require(fixed["apt29"] == metrics[0, "fixed"]["apt29"], "APT29 difiere del control aislado")
        for key in ("schedule", "sent_by_partition", "readback", "identities", "counts"):
            require(fixed[key] == metrics[1, "fixed"][key], f"Repetición distinta: {key}")
        pairs.append(paired(fixed, automatic))
    medians = {k: median(p["delta"][k] for p in pairs) for k in pairs[0]["delta"]
               if all(p["delta"][k] is not None for p in pairs)} if kind == "matrix" else None
    return dict(kind=kind, partitions=n, pairs=pairs, median_delta=medians,
                count=fixed["count"], schedule=fixed["schedule"], sent_by_partition=fixed["sent_by_partition"],
                apt29=fixed["apt29"], environment=read(suite / "environment.json"))


def matrix(suites):
    rows = sorted((compare(s) for s in suites), key=lambda r: r["partitions"])
    require(tuple(r["partitions"] for r in rows) == PARTITIONS, "Faltan series de 6, 12 o 24 particiones")
    for row in rows:
        require(row["kind"] == "matrix", "El piloto no entra en la comparación de carga")
        for key in ("environment", "count", "schedule", "apt29"):
            require(row[key] == rows[0][key], f"Series incompatibles: {key}")
    return rows


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("suite", type=Path, nargs="+")
    suites = parser.parse_args().suite
    result = compare(suites[0]) if len(suites) == 1 else matrix(suites)
    print(json.dumps(result, indent=2, ensure_ascii=False, sort_keys=True))
