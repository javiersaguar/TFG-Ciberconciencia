"""Comprueba la cadena aislada D1 y genera una exportación posterior al cierre."""
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
import hashlib
import json
import os
import re
import sys

import clickhouse_connect
from confluent_kafka import Consumer, TopicPartition
from demo.presentation import build_view, render
from graph import pipeline
from scoring import score, factors

BROKER_PORT = int(os.getenv("D1_BROKER_PORT", "19092"))
SQL_PORT = int(os.getenv("D1_SQL_PORT", "18123"))
GRAPH_PORT = int(os.getenv("D1_GRAPH_PORT", "17687"))
SCENARIO = "apt29-day1"
# Referencia del inventario v2 de APT29 día 1 antes del ensayo.
EXPECTED = {
    "8959033dce5c3738135f1db84e6244de": ("P3", ["SCRANTON"], 90),
    "bd92a84c8a7746f7cbb7f63bcaaaf568": ("P1", ["SCRANTON"], 85),
    "07c1426c17179d180b24073e097edfdc": ("P2", ["SCRANTON", "NASHUA"], 100),
    "585dd85597067feb6f034d6745061d50": ("P1", ["NASHUA"], 80),
}


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def write(path, value):
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False, sort_keys=True) + "\n")


def offsets():
    c = Consumer({"bootstrap.servers": f"127.0.0.1:{BROKER_PORT}", "group.id": "d1-audit",
                  "enable.auto.commit": False})
    try:
        topics = c.list_topics(timeout=10).topics
        result = {}
        for topic in ("raw.host.windows", "norm.events", "dlq.normalize", "dlq.detect",
                      "det.alerts", "det.p1_flujo", "det.p2_flujo", "det.p3_flujo", "det.campaigns"):
            sizes = []
            for part in sorted(topics[topic].partitions):
                low, high = c.get_watermark_offsets(TopicPartition(topic, part), timeout=10)
                require(low == 0, f"Partición recortada: {topic}/{part}")
                sizes.append(high)
            result[topic] = sizes
        return result
    finally:
        c.close()


def rejection_reasons(count):
    reader = Consumer({"bootstrap.servers": f"127.0.0.1:{BROKER_PORT}", "group.id": "d1-dlq",
                       "enable.auto.commit": False})
    reasons = Counter()
    try:
        reader.assign([TopicPartition("dlq.normalize", 0, 0)])
        for _ in range(count):
            message = reader.poll(10)
            require(message is not None and not message.error(), "DLQ incompleta")
            reason = dict(message.headers() or []).get("error")
            require(reason, "Registro rechazado sin motivo")
            reasons[reason.decode()] += 1
        return dict(reasons)
    finally:
        reader.close()


def validate_counts(counts, normalized, consumed, alerts):
    require(counts["raw.host.windows"] == 196081, "Replay incompleto o repetido")
    require(normalized == counts["norm.events"] == consumed == 194829, "No cuadran eventos y detección")
    require(counts["dlq.normalize"] == 1252 and counts["dlq.detect"] == 0, "DLQ inesperada")
    require(alerts == counts["det.alerts"] > 0, "No cuadra la salida de Sigma")
    require(counts["det.campaigns"] == 4, "Campañas ausentes o repetidas")
    for n in range(1, 4):
        require(counts[f"det.p{n}_flujo"] > 0, f"Flujo intermedio P{n} vacío")


def graph_and_score(client, directory):
    # Limitar las conexiones y los destinos a este proceso, sin llamar al cargador de F6.
    os.environ.update(CH_HOST="127.0.0.1", CH_PORT=str(SQL_PORT), NEO4J_URI=f"bolt://127.0.0.1:{GRAPH_PORT}",
                      NEO4J_USER="neo4j", NEO4J_PASSWORD="d1-local-only")
    pipeline.DATOS = directory / "graph"
    pipeline.exportar.SALIDA = pipeline.razonar.TRABAJO = pipeline.DATOS / "datalog"
    for step in (pipeline.inventario, pipeline.sintetica, pipeline.hechos):
        step(SCENARIO)
    graph = pipeline.rutas(SCENARIO)
    campaigns, _ = score.leer_campanas(client)
    context = factors.leer_contexto(SCENARIO, datos=pipeline.DATOS)
    matrix = factors.tacticas()
    incidents = score.ordenar([score.puntuar(c, context, matrix) for c in campaigns])
    require(graph["campanas_explicadas"] == len(incidents) == 4 and graph["rutas"],
            "Grafo o prioridades incompletos")
    return graph, incidents


def query(client, sql):
    return list(client.query(sql).named_results())


def compare(rows, oracle):
    observed = {r["id"]: (r["pattern"], r["hosts"], r["confidence"]) for r in rows}
    require(len(rows) == 4 and observed == EXPECTED, f"Cambió la referencia de Flink: {observed}")
    differences = []
    remaining = oracle.copy()
    for row in rows:
        matches = [r for r in remaining if (r["pattern"], r["hosts"]) == (row["pattern"], row["hosts"])]
        require(len(matches) == 1, f"Falta correspondencia unívoca: {row['id']}")
        other = matches[0]
        remaining.remove(other)
        differences.append({"id": row["id"], "confidence_delta": row["confidence"] - other["confidence"],
                            "start_delta_ms": row["start_ms"] - other["start_ms"],
                            "end_delta_ms": row["end_ms"] - other["end_ms"]})
    require(not remaining, "Campañas adicionales en ClickHouse")
    return differences


def analyze(client, directory):
    rows = query(client, """SELECT campaign_id AS id, pattern_id AS pattern,
        arrayMap(h -> splitByChar('.', h)[1], devices) AS hosts, stages,
        toUnixTimestamp64Milli(first_seen) AS start_ms, toUnixTimestamp64Milli(last_seen) AS end_ms,
        confidence_score AS confidence, arraySort(related_event_uids) AS evidence
        FROM tfg.campaigns_v2 FINAL ORDER BY first_seen, id""")
    oracle = []
    for pattern, hosts, start, end, confidence in (
        ("P1", "[host]", "inicio", "fin", "confianza"),
        ("P2", "[host_origen,host_destino]", "first_seen", "last_seen", "confidence"),
        ("P3", "[host]", "first_seen", "last_seen", "confidence"),
    ):
        oracle += query(client, f"""SELECT '{pattern}' AS pattern,
            arrayMap(h -> splitByChar('.', h)[1], {hosts}) AS hosts,
            toUnixTimestamp64Milli({start}) AS start_ms, toUnixTimestamp64Milli({end}) AS end_ms,
            toInt32(round({confidence} * 100)) AS points FROM tfg.{pattern.lower()}_campanas_v2""")
    for row in oracle:
        row["confidence"] = row.pop("points")
    write(directory / "oracle.json", oracle)
    write(directory / "campaigns.json", rows)
    delta = compare(rows, oracle)
    write(directory / "differences.json", delta)
    graph, incidents = graph_and_score(client, directory)
    write(directory / "routes.json", graph["rutas"])
    write(directory / "incidents.json", incidents)
    evidence = dict(client.query("SELECT alert_id, toString(detected_at) FROM alerts FINAL").result_rows)
    stored = dict(client.query("SELECT campaign_id, toString(ingested_at) FROM campaigns_v2 FINAL").result_rows)
    timeline = []
    for r in rows:
        ids = r["evidence"]
        times = [evidence[k] for k in ids if k in evidence]
        require(times, f"Sin evidencia Sigma enlazada: {r['id']}")
        marker, = directory.glob(r["pattern"].lower() + "_*_emision.end")
        timeline.append({"campaign": r["id"], "first_event_utc": datetime.fromtimestamp(
            r["start_ms"] / 1000, timezone.utc).isoformat(), "first_sigma_utc": min(times),
            "last_sigma_utc": max(times), "sql_finished_utc": marker.read_text().strip(),
            "persisted_utc": stored[r["id"]], "linked_alerts": len(times), "related_events": len(ids)})
    write(directory / "timeline.json", timeline)
    return rows, delta, graph, incidents


def main(directory):
    files = [Path(__file__), Path("demo/presentation.py"), Path("scoring/score.py"), Path("scoring/factors.py"),
             Path("graph/pipeline.py"), Path("graph/seed/apt29.json"), Path("eval/portal/attack-catalogo-v19.json")]
    write(directory / "analysis_versions.json", {
        str(path.resolve().relative_to(Path.cwd())): hashlib.sha256(path.read_bytes()).hexdigest() for path in files
    })
    client = clickhouse_connect.get_client(host="127.0.0.1", port=SQL_PORT, username="tfg",
                                            password="tfg", database="tfg")
    parts = offsets()
    counts = {k: sum(v) for k, v in parts.items()}
    logs = [(directory / f"detect-{i}.log").read_text() for i in range(1, 7)]
    def total(key):
        return sum(int(re.search(rf"(?m)^  {key} +: (\d+)", log)[1]) for log in logs)
    per_reader = [int(re.search(r"(?m)^  Eventos +: (\d+)", log)[1]) for log in logs]
    require(per_reader == parts["norm.events"], f"Reparto de particiones inesperado: {per_reader}")
    require(all("Reglas cargadas : 2093  (errores: 0)" in log for log in logs), "Cambió la carga de reglas")
    events = client.query("SELECT count() FROM tfg.events FINAL").first_row[0]
    validate_counts(counts, events, total("Eventos"), total("Alertas"))
    clock = json.loads((directory / "clock.json").read_text())
    require(clock["records"] == counts["raw.host.windows"] and not clock["missing"], "Reloj incompleto")
    metrics = {"topics": counts, "partitions": parts, "clock": clock, "events": events,
               "alerts": client.query("SELECT count() FROM tfg.alerts FINAL").first_row[0]}
    metrics["rejections"] = rejection_reasons(counts["dlq.normalize"])
    write(directory / "metrics.json", metrics)
    require(metrics["alerts"] == 742, "El total consolidado de alertas difiere de la referencia v2")
    rows, delta, graph, incidents = analyze(client, directory)
    view = build_view(rows, graph["rutas"], incidents)
    write(directory / "view.json", view)
    (directory / "summary.md").write_text(render(view))
    stable = {"campaigns": rows, "incidents": incidents, "routes": graph["rutas"],
              "differences": delta, "counts": counts, "clock": clock, "alerts": metrics["alerts"]}
    fingerprint = hashlib.sha256(json.dumps(stable, sort_keys=True).encode()).hexdigest()
    result = {"sha256": fingerprint, "patterns": [c["pattern"] for c in rows],
              "routes": len(graph["rutas"]), "explained": graph["campanas_explicadas"],
              "alerts": metrics["alerts"], "status": "verified"}
    write(directory / "result.json", result)
    print(json.dumps(result))


if __name__ == "__main__":
    main(Path(sys.argv[1]))
