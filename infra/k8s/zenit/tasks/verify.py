"""Prueba de aceptación D1. Se ejecuta dentro del pod de la API en modo lectura."""
import hashlib
import json
from urllib.request import urlopen

from confluent_kafka import Consumer, TopicPartition
from demo.report import EXPECTED, query, require, validate_counts
from tasks.common import BROKER, TOPICS, warehouse


def digest(data):
    return hashlib.sha256(json.dumps(data, sort_keys=True, allow_nan=False).encode()).hexdigest()


def check_offsets():
    totals = {}
    consumed = 0
    groups = {"raw.host.windows": "normalizer-v1", "norm.events": "ch-sink-v1",
              "det.alerts": "ch-alerts-v1", "det.campaigns": "ch-campaigns-v1"}
    for topic, amount in TOPICS.items():
        total = 0
        for part in range(amount):
            readers = [groups.get(topic, "e5-audit")]
            if topic == "norm.events":
                readers.append(f"e5-part-{part}")
            for group in readers:
                reader = Consumer({"bootstrap.servers": BROKER, "group.id": group, "enable.auto.commit": False})
                try:
                    tp = TopicPartition(topic, part)
                    low, high = reader.get_watermark_offsets(tp, timeout=15)
                    require(low == 0, f"Partición recortada {topic}/{part}")
                    if topic in groups:
                        position = reader.committed([tp], timeout=15)[0].offset
                        if group.startswith("e5-part-"):
                            consumed += max(0, position)
                        require(position == high or (high == 0 and position < 0),
                                f"Cola pendiente en {group}, {topic}/{part} ({position}/{high})")
                finally:
                    reader.close()
            total += high
        totals[topic] = total
    return totals, consumed


def get(path):
    with urlopen("http://portal:8080/api/" + path, timeout=20) as response:
        return json.load(response)


def verify():
    counts, consumed = check_offsets()
    client = warehouse()
    events = client.command("SELECT count() FROM tfg.events FINAL")
    ids = [row[0] for row in client.query("SELECT alert_id FROM tfg.alerts ORDER BY alert_id").result_rows]
    validate_counts(counts, events, consumed, len(ids))
    # Referencia de P10, eval/resultados/p10.json → inputs → 1 → alert_hash.
    require(len(set(ids)) == 742 and digest(ids) == "df4491bb5256b7ab5f78926c3ac9ebedd6a8c82d872822de5513e80830721d9e",
            f"Alertas distintas de P10 {digest(ids)}")
    rows = query(client, """SELECT campaign_id AS id, pattern_id AS pattern,
        arrayMap(h -> splitByChar('.', h)[1], devices) AS hosts, stages,
        toUnixTimestamp64Milli(first_seen) AS start_ms, toUnixTimestamp64Milli(last_seen) AS end_ms,
        confidence_score AS confidence, arraySort(related_event_uids) AS evidence
        FROM tfg.campaigns_v2 FINAL ORDER BY first_seen, id""")
    require(digest(rows) == "a93f180a391652dd1467aa0d03448fc7c6c6ae7ec661efb7c4fe8b678a34d1fc",
            f"Campañas distintas de D1 {digest(rows)}")
    with urlopen("http://portal:8080/", timeout=15) as page:
        require(b'<!doctype html>' in page.read().lower() and page.headers.get("Content-Security-Policy"),
                "No se sirve el portal con su política de seguridad")
    require(get("health")["status"] == "ok", "Servicios degradados")
    items = get("incidents")["items"]
    require(len(items) == 4 and {i["incident_id"] for i in items} == set(EXPECTED), "Incidentes distintos de D1")
    routes = set()
    for incident in items:
        path = get("incidents/" + incident["incident_id"] + "/path")
        require(path["has_graph"] and incident["attack_group"], "Falta el grafo")
        routes.update(p["path_id"] for p in path["paths"])
    require(len(routes) == 5, "Rutas distintas de D1")
    require(get("scenarios/apt29-day1") and get("alerts/datasets")[0]["alerts"] == 742, "Portal incompleto")
    for route in ("alerts", "coverage", "stats/overview", "scenarios/apt29-day1/activity",
                  "dashboards/platform", "dashboards/quality", "dashboards/detection"):
        get(route)
    print(json.dumps({"topics": counts, "alerts_sha256": digest(ids), "campaigns_sha256": digest(rows),
                      "incidents": len(items), "routes": len(routes), "status": "verified"}, sort_keys=True))


if __name__ == "__main__":
    verify()
