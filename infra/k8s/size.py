"""Reserva de almacenamiento del nodo local y resumen de la corrida."""
import json
import math
import sys
from pathlib import Path


def size(scenario, pilot, free):
    if scenario == "pilot":
        broker, warehouse = 6, 5
    else:
        report = json.loads((pilot / "report.json").read_text())
        if report["scenario"] != "pilot" or report["status"] != "verified":
            raise ValueError("Se necesita un piloto validado")
        # Cota de 196.081 entradas de control más el fondo muestreado.
        count = 196081 if scenario == "control" else 400000

        def capacity(name):
            return 2 + math.ceil(report["storage"][name]["bytes_per_input"] * count * 2 / 2**30)

        broker, warehouse = capacity("redpanda"), capacity("warehouse")
    if free < (broker + warehouse + 10) * 2**20:
        raise ValueError("Espacio insuficiente para las dos reservas y 10 GiB de margen")
    return {"services": {"redpanda": {"size": f"{broker}Gi"}, "warehouse": {"size": f"{warehouse}Gi"}}}


def sustained(values):
    """Ventanas de 37 muestras cada cinco segundos, con el criterio de eval.perf.metrics."""
    return sum(1 for i in range(len(values)-36)
               if values[i] < values[i+12] < values[i+24] < values[i+36] and min(values[i:i+37]) > 0)


def queues(path):
    samples = [json.loads(line) for line in path.read_text().splitlines() if line.startswith("{")]
    if not samples or not samples[-1]["sent"]:
        raise ValueError("Muestreo incompleto")
    times = [s["seconds"] for s in samples]
    step = max((b-a for a, b in zip(times, times[1:])), default=0)
    if step > 7.5:
        raise ValueError("Intervalo excesivo entre muestras")
    stats = {}
    for key in samples[0]["offsets"]:
        values = [high-pos for pos, high in (s["offsets"][key] for s in samples)]
        if min(values) < 0 or values[-1] != 0:
            raise ValueError(f"Cola inválida en {key}")
        stats[key] = {"peak": max(values), "sustained_windows": sustained(values)}
    peaks = {}
    for group in ("normalize", "sink-events", "detector", "sink-alerts"):
        peaks[group] = max(sum(high-pos for k, (pos, high) in sample["offsets"].items()
                               if k.startswith(group)) for sample in samples)
    first_sent = next(s["seconds"] for s in samples if s["sent"])
    # Cota inferior del silencio final con el emisor todavía abierto.
    active = [s for s in samples if s["started"] and not s["sent"]]
    idle_s = 0
    if active:
        def emitted(sample):
            return sum(value[1] for key, value in sample["offsets"].items() if key.startswith("normalize/"))

        last = emitted(samples[-1])
        quiet = [s["seconds"] for s in active if emitted(s) == last]
        if quiet:
            idle_s = round(quiet[-1]-quiet[0], 3)
    return {"peak_by_stage": peaks, "silent_tail_sampled_s": idle_s, "ticks": len(samples), "max_gap_s": round(step, 3), "final_lag": 0,
            "drain_sampled_s": round(times[-1]-first_sent, 3), "partitions": stats}


def report(run):
    result = json.loads((run / "audit.log").read_text().splitlines()[-1])
    before, drained, after = [list(map(int, (run / (name + ".kib")).read_text().split()))
                              for name in ("before", "drained", "after")]
    result["storage"] = {"free_kib": [before[2], drained[2], after[2]],
                         "requests": json.loads((run / "size.json").read_text())["services"]}
    for index, name in enumerate(("redpanda", "warehouse")):
        readings = [v[index] for v in (before, drained, after)]
        delta = (max(readings) - readings[0]) * 1024
        if delta <= 0:
            raise ValueError("Medición de volumen insuficiente")
        result["storage"][name] = {"kib": readings, "bytes_per_input": math.ceil(delta / result["emit"]["sends"])}
    result["queues"] = queues(run / "samples.log")
    if result["scenario"] not in ("pilot", "adjust"):
        if result["scenario"] in ("control", "mixed", "apt") and result["queues"]["silent_tail_sampled_s"] < 10:
            raise ValueError("No se comprobó el silencio final de diez segundos")
        steps = [line.split() for line in (run / "sql.ms").read_text().splitlines()]
        result["sql_ms"] = {name: int(ms) for name, ms in steps}
        if len(result["sql_ms"]) != 6:
            raise ValueError("Faltan SQL")
    if "drain_ns" in result:
        from infra.k8s.matrix import measurements
        measurements(run, result)
    return result


if __name__ == "__main__":
    path = Path(sys.argv[2])
    data = report(path) if sys.argv[1] == "report" else size(sys.argv[1], path, int(sys.argv[3]))
    print(json.dumps(data, ensure_ascii=False, sort_keys=True, indent=2))
