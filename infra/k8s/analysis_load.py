"""Resumen publicable. Los registros originales y los logs de pods permanecen locales."""
import hashlib
import json
import statistics
import sys
from pathlib import Path

from infra.k8s.series import APT, ROOT, save


def collect(tag):
    index = json.loads((ROOT / f"{tag}-series.json").read_text())
    rows, code = [], {}
    for run_id in index["runs"] + index["discarded"]:
        directory = ROOT / run_id
        report = json.loads((directory / "report.json").read_text())
        files = report.pop("code")
        key = hashlib.sha256(json.dumps(files, sort_keys=True).encode()).hexdigest()
        code[key] = files
        row = dict(id=run_id, code=key, **report)
        row["digests"] = {p.name: hashlib.sha256(p.read_bytes()).hexdigest()
                          for p in (directory / n for n in ("samples.log", "disk.tsv", "node.tsv", "sql.ms",
                                                             "emit.log", "audit.log")) if p.exists()}
        rows.append(row)
    return dict(schema=1, complete=index["complete"], manifests=code, runs=rows)


def number(n, places=2):
    if n is None:
        return "—"
    return f"{n:,.{places}f}".translate(str.maketrans(",.", ".,"))


def percentiles(t):
    return " / ".join(number(t.get(key)) for key in ("p50_ms", "p95_ms", "p99_ms", "max_ms"))


def markdown(doc):
    rows = doc["runs"]
    lines = ["# E5.2d · Mediciones por corrida", "",
             "[Método](e5-2d-matriz.md) · [Informe en JSON](../eval/resultados/e52d.json)", "",
             "Serie completa." if doc["complete"] else "Serie en curso. Resultados provisionales.", ""]
    primary = [r for r in rows if r["scenario"] == "h6" and r["status"] == "verified"]
    if len(primary) == 3:
        speeds = [r["rates"]["processed_eps"] for r in primary]
        hits = sum(bool(r["saturation"]) for r in primary)
        lines += [f"En las tres mezclas de la hora 06 a 1×, la mediana fue de {number(statistics.median(speeds))} "
                  f"eventos normalizados/s hasta vaciar el circuito (mínimo {number(min(speeds))}, "
                  f"máximo {number(max(speeds))}). Se observó acumulación sostenida en {hits} de 3 corridas.", ""]
    lines += ["## Tráfico y fidelidad", "",
              "Tasas en registros/s. Los cuatro tiempos de envío son p50, p95, p99 y máximo en ms. "
              "Las filas de bus miden exclusivamente emisión, confirmación y relectura independiente. "
              "Las filas fuera de tolerancia se excluyen del análisis de capacidad.", "",
              "| Corrida | Circuito | Entradas | Programada | Enviada | Confirmada | Procesada | Retraso de envío | Estado |",
              "|---|---|---:|---:|---:|---:|---:|---|---|"]
    for r in rows:
        mode = "Bus" if r.get("transport") else "Zenit"
        rates = " | ".join(number(r["rates"].get(k + "_eps")) for k in ("scheduled", "sent", "acked", "processed"))
        state = "Válida" if r["status"] == "verified" else "Fuera de tolerancia"
        lines.append(f'| {r["id"]} | {mode} | {number(r["emit"]["sends"], 0)} | {rates} | '
                     f'{percentiles(r["emit"]["send_delay"])} | {state} |')
    lines += ["", "## Recursos del nodo y colas", "",
              "CPU en núcleos medios y memoria máxima muestreada en GiB, incluida caché. Los picos de cada etapa "
              "suman sus particiones por instante. Drenaje y SQL en segundos.", "",
              "| Corrida | CPU | Memoria | Normalizador | Sigma | Escritura de eventos | Escritura de alertas | Saturación | Drenaje | SQL |",
              "|---|---:|---:|---:|---:|---:|---:|---|---:|---:|"]
    for r in rows:
        peaks = r.get("queues", {}).get("peak_by_stage", {})
        counts = " | ".join(number(peaks.get(k), 0) for k in ("normalize", "detector", "sink-events", "sink-alerts"))
        sat = "—" if not peaks else ("Sí" if r["saturation"] else "No")
        drain = number(r["drain_ns"]/1e9) if peaks else "—"
        sql = number(sum(r["sql_ms"].values())/1000) if r.get("sql_ms") else "—"
        lines.append(f'| {r["id"]} | {number(r["node"]["cores_mean"])} | '
                     f'{number(r["node"]["memory_peak_bytes"]/2**30)} | {counts} | {sat} | {drain} | {sql} |')
    lines += ["", "## Integridad por origen", "",
              "Latencia desde la entrega al productor hasta la lectura de la alerta, en ms, con p50, p95, p99 y máximo. "
              "Los controles completos de APT29 se validan por las dos huellas de D1. El piloto solo contiene un tramo.", "",
              "| Corrida | Origen | Entrada | Eventos únicos | Rechazos | Alertas | Campañas | Latencia de alerta |",
              "|---|---|---:|---:|---:|---:|---:|---|"]
    for r in rows:
        for dataset, s in sorted(r.get("sources", {}).items()):
            values = [s["raw"], s["events"]["final"], s["rejections"], s["alerts"]["final"], s["campaigns_v2"]["final"]]
            origin = "APT29" if dataset == APT else dataset
            counts = " | ".join(number(v, 0) for v in values)
            latency = r["alert_latency"].get(dataset)
            times = percentiles(latency) if latency else "—"
            lines.append(f'| {r["id"]} | {origin} | {counts} | {times} |')
    return "\n".join(lines) + "\n"


def export(tag):
    doc = collect(tag)
    save(ROOT / f"{tag}-summary.json", doc)
    (ROOT / f"{tag}-summary.md").write_text(markdown(doc))


if __name__ == "__main__":
    export(sys.argv[1])
