"""Contrasta productores, lectores, DLQ y contenido físico por conjunto de datos."""
import json
from collections import Counter, defaultdict

from confluent_kafka import Consumer, TopicPartition
from demo.report import query
from eval.load.common import require
from tasks.profiles import MATRIX
from tasks.common import BROKER
from tasks.contract import (APT, RAW, NORM, ALERTS, CAMPAIGNS, SOURCES, DETECTORS,
                            Ledger, marks, trace, union)
from tasks.verify import check_offsets, digest


def rejected(topic, count):
    ledger, reasons = Ledger(), defaultdict(Counter)
    if count:
        reader = Consumer({"bootstrap.servers": BROKER, "group.id": "e52-rejections", "enable.auto.commit": False})
        try:
            reader.assign([TopicPartition(topic, 0, 0)])
            for offset in range(count):
                msg = reader.poll(15)
                require(msg is not None and not msg.error() and msg.offset() == offset, "DLQ incompleta")
                headers = trace(msg)
                dataset = headers["dataset_id"]
                require(headers["source"] == SOURCES[dataset] and headers["stage"] == topic.split(".")[1]
                        and headers["error"], "Traza DLQ incompleta")
                reasons[dataset][headers["error"]] += 1
                ledger.add(dataset, headers["line_no"].encode())
        finally:
            reader.close()
    return ledger.report(), reasons


def table(client, name, key, expected, datasets):
    result = {dataset: {} for dataset in datasets}
    for suffix, label in [("", "before_final"), (" FINAL", "final")]:
        ledger = Ledger()
        sql = f"SELECT dataset_id, {key} FROM tfg.{name}{suffix}"
        with client.query_rows_stream(sql) as rows:
            for dataset, value in rows:
                ledger.add(dataset, value.encode())
        require(ledger.report() == expected, f"Identidades distintas en {name}{suffix}")
        for dataset in datasets:
            result[dataset][label] = ledger.data.get(dataset, [0])[0]
    for dataset, n in client.query(
            f"SELECT dataset_id, uniqExact({key}) FROM tfg.{name} FINAL GROUP BY dataset_id").result_rows:
        require(n == result[dataset]["final"], f"Identidades repetidas en {name}")
    return result


def compare_d1(client, sources):
    apt = sources[APT]
    require((apt["raw"], apt["events"]["final"], apt["rejections"], apt["alerts"]["final"],
             apt["campaigns_v2"]["final"]) == (196081, 194829, 1252, 742, 4), "Recuentos distintos de D1")
    ids = [row[0] for row in client.query(
        f"SELECT alert_id FROM tfg.alerts FINAL WHERE dataset_id='{APT}' ORDER BY alert_id").result_rows]
    rows = query(client, f"""SELECT campaign_id AS id, pattern_id AS pattern,
        arrayMap(h -> splitByChar('.', h)[1], devices) AS hosts, stages,
        toUnixTimestamp64Milli(first_seen) AS start_ms, toUnixTimestamp64Milli(last_seen) AS end_ms,
        confidence_score AS confidence, arraySort(related_event_uids) AS evidence
        FROM tfg.campaigns_v2 FINAL WHERE dataset_id='{APT}' ORDER BY first_seen, id""")
    require(digest(ids) == "df4491bb5256b7ab5f78926c3ac9ebedd6a8c82d872822de5513e80830721d9e",
            "Alertas distintas de P10")
    require(digest(rows) == "a93f180a391652dd1467aa0d03448fc7c6c6ae7ec661efb7c4fe8b678a34d1fc",
            "Campañas distintas de D1")
    return {"alerts_sha256": digest(ids), "campaigns_sha256": digest(rows)}


def audit(client, scenario):
    data = marks(client)
    emit, normal = data["done-emit"], data["done-normalize"]
    require(data["start"]["scenario"] == scenario and (scenario in MATRIX or emit["timing_valid"]), "Emisión fuera del protocolo")
    topics, consumed = check_offsets()
    require(topics[RAW] == data["readback"]["records"] == emit["sends"], "Entrada incompleta")
    require(consumed == topics[NORM] == topics[RAW] - topics["dlq.normalize"], "Recuento incoherente")
    require(topics["dlq.detect"] == 0, "Errores en detección")
    rejected_lines, reasons = rejected("dlq.normalize", topics["dlq.normalize"])
    require(reasons == normal["reasons"] and rejected_lines == normal.get("rejected", {}), "Rechazos distintos")
    require(emit["lines"] == normal["input"] == union(normal["accepted"], rejected_lines), "Líneas distintas")
    detectors = [data["done-" + role] for role in DETECTORS]
    events = data["done-sink-events"]["stored"]
    alerts = data["done-sink-alerts"].get("stored", {})
    campaigns = data["done-sink-campaigns"].get("stored", {})
    require(events == normal["events"] == union(*(d.get("events", {}) for d in detectors)), "Pérdida de eventos")
    require(alerts == union(*(d.get("alerts", {}) for d in detectors)), "Pérdida de alertas")
    sources = {dataset: {"raw": n, "rejections": rejected_lines.get(dataset, [0])[0],
                         "reasons": reasons.get(dataset, {})} for dataset, n in emit["counts"].items()}
    keys = {"events": ("concat(dataset_id,'|',device_hostname,'|',source_channel,'|',toString(record_number))", events),
            "alerts": ("alert_id", alerts), "campaigns_v2": ("campaign_id", campaigns)}
    for name, (key, ledger) in keys.items():
        require(ledger.keys() <= sources.keys(), "Origen inesperado")
        for dataset, counts in table(client, name, key, ledger, sources).items():
            sources[dataset][name] = counts
            sources[dataset][name]["id_sum"] = ledger.get(dataset, [0, None])[1]
    require(sum(s["alerts"]["final"] for s in sources.values()) == topics[ALERTS], "Alertas incompletas")
    require(sum(s["campaigns_v2"]["final"] for s in sources.values()) == topics[CAMPAIGNS], "Campañas incompletas")
    d1 = compare_d1(client, sources) if scenario not in ("pilot", "adjust", "background") else None
    metrics = {}
    if scenario in MATRIX:
        latencies = data["done-sink-alerts"]["latencies"]
        for dataset, source in sources.items():
            require(latencies.get(dataset, {}).get("count", 0) == source["alerts"]["final"],
                    "Faltan tiempos de alerta")
        closed = max(data["done-" + role]["closed_ns"] for role in ["normalize", "sink-events", "sink-alerts", *DETECTORS])
        metrics = {"alert_latency": latencies, "drain_ns": closed - emit["finished_ns"]}
        require(metrics["drain_ns"] >= 0, "Cierre anticipado")
    emit.pop("finished_ns", None)
    print(json.dumps({**metrics, "scenario": scenario, "status": "verified" if emit["timing_valid"] else "invalid-timing", "sources": sources, "topics": topics,
                      "emit": emit, "readback": data["readback"], "calendar": data["start"],
                      "retention_ms": data["prepared"]["retention_ms"], "d1": d1,
                      "offsets": {k[5:]: v["offsets"] for k, v in data.items() if "offsets" in v}}))
