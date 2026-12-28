"""Reservas y métricas de los ensayos largos de E5.2d."""
import json
import math
import sys
from pathlib import Path

from infra.k8s.zenit.load.profiles import MATRIX

GIB = 2**30
# Recuentos del manifiesto de ajuste. Las copias incluyen 13 + 13 + 13 + 11 equipos.
LIMITS = {"apt": 196081, "adjust": 481641, "background": 5255470, "h7": 4488652,
          "h6": 5451551, "double": 5451551, "quad": 5451551, "copies": 20554213}


def limits(name, pilot, free_kib, transport=False):
    count = LIMITS[name]
    if name == "adjust":
        broker, warehouse, drain = 16, 16, 3300
    else:
        data = json.loads((pilot / "report.json").read_text())
        if data["scenario"] != "adjust" or data["status"] != "verified":
            raise ValueError("Se necesita el piloto de cinco minutos verificado")

        def reserve(service, floor):
            bpe = max(floor, data["storage"][service]["bytes_per_input"])
            return 4 + math.ceil(2 * bpe * count / GIB)

        broker, warehouse = reserve("redpanda", 1800), reserve("warehouse", 2600)
        rate = data["rates"]["processed_eps"]
        drain = max(1800, math.ceil(2 * count / rate))
    if transport:
        warehouse = 5
        drain = 3600 if name != "copies" else 14400
    if free_kib < (broker + warehouse + 20) * 2**20:
        raise ValueError("Espacio insuficiente para las reservas y el margen de 20 GiB")
    profile = MATRIX[name]
    deadline = 900 + profile.seconds // profile.speed + drain
    return {"services": {"redpanda": {"size": f"{broker}Gi"}, "warehouse": {"size": f"{warehouse}Gi"}},
            "load": {"deadline": deadline, "drain": drain, "transport": transport}}


def resources(path):
    samples = [list(map(float, s.split())) for s in path.read_text().splitlines()]
    if len(samples) < 2:
        raise ValueError("Muestreo de recursos incompleto")
    periods = [((b[1]-a[1])/1e6, b[0]-a[0]) for a, b in zip(samples, samples[1:])]
    if any(cpu < 0 or seconds <= 0 for cpu, seconds in periods):
        raise ValueError("Reinicio de contador")
    duration = sum(s for _, s in periods)
    cpu = sum(c for c, _ in periods)
    return {"ticks": len(samples), "duration_s": round(duration, 3), "cpu_seconds": round(cpu, 3),
            "cores_mean": round(cpu/duration, 3), "cores_peak": round(max(c/s for c, s in periods), 3),
            "memory_peak_bytes": int(max(r[2] for r in samples)),
            "anonymous_peak_bytes": int(max(r[3] for r in samples))}


def measurements(run, result):
    name = result["scenario"]
    emit = result["emit"]
    if emit["sends"] != LIMITS[name]:
        raise ValueError("Cuenta distinta del manifiesto")
    reference = json.loads(Path("eval/resultados/e52.json").read_text())["calendar_sha256"]
    key = {"apt": "control", "double": "h6", "quad": "h6"}.get(name, name)
    if key in reference and reference[key] != emit["logical_sha256"]:
        raise ValueError("Huella distinta de E5.2b")
    result["node"] = resources(run / "node.tsv")
    result["limits"] = json.loads((run / "size.json").read_text())["load"]
    result["code"] = {"base": (run / "base").read_text().strip(),
                      "sha256": {s.split()[1]: s.split()[0] for s in (run / "files.sha256").read_text().splitlines()}}
    result["storage"]["observed_kib"] = [max(col) for col in list(zip(*(
        list(map(int, row.split())) for row in (run / "disk.tsv").read_text().splitlines())))[1:3]]
    for i, service in enumerate(("redpanda", "warehouse")):
        stats = result["storage"][service]
        peak = max(result["storage"]["observed_kib"][i], *stats["kib"])
        stats["bytes_per_input"] = math.ceil((peak-stats["kib"][0])*1024/emit["sends"])
    # Duración de emisión incluye la última confirmación. El reloj de drenaje excluye la relectura y Flink.
    wall = emit["duration_ns"] / 1e9
    delivered = emit["ack"]["count"]
    result["rates"] = {"scheduled_eps": emit["sends"]*1e9/emit["scheduled_ns"],
                       "sent_eps": emit["sends"]/wall, "acked_eps": delivered/wall}
    if result.get("transport"):
        return
    processed = result["topics"]["norm.events"]
    result["rates"]["processed_eps"] = processed/(wall+result["drain_ns"]/1e9)
    result["saturation"] = [k for k, v in result["queues"]["partitions"].items() if v["sustained_windows"]]


def transport_report(run):
    records = {}
    for line in (run / "emit.log").read_text().splitlines():
        stage, _, body = line.partition(" ")
        if stage in ("start", "done-emit", "readback"):
            records[stage] = json.loads(body)
    emit, readback = records["done-emit"], records["readback"]
    if emit["sends"] != readback["records"] or emit["counts"] != records["start"]["expected"]:
        raise ValueError("Relectura incompleta")
    emit.pop("finished_ns")
    result = {"scenario": records["start"]["scenario"], "transport": True,
              "calendar": records["start"], "emit": emit, "readback": readback,
              "status": "verified" if emit["timing_valid"] else "invalid-timing", "storage": {}}
    for i, service in enumerate(("redpanda", "warehouse")):
        result["storage"][service] = {"kib": [int((run / f"{stage}.kib").read_text().split()[i])
                                               for stage in ("before", "drained", "after")]}
    measurements(run, result)
    return result


if __name__ == "__main__":
    if sys.argv[1] == "transport":
        report = transport_report(Path(sys.argv[2]))
    else:
        report = limits(sys.argv[1], Path(sys.argv[2]), int(sys.argv[3]), sys.argv[4:] == ["transport"])
    print(json.dumps(report, indent=2))
