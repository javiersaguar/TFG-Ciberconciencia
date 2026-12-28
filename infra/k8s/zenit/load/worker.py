"""Consumidores acotados por barreras y offsets, independientes del silencio del emisor."""
import hashlib
import json
import os
import sys
import time
from collections import Counter, defaultdict

from confluent_kafka import Consumer, Producer, TopicPartition
from confluent_kafka.admin import AdminClient, NewTopic
from eval.load.common import require
from eval.load.emit import Times
from pipeline.jobs import detect_job as sigma, sink_clickhouse, sink_alerts, sink_campaigns
from pipeline.jobs.normalize_job import clave_particion, UnmappedEvent
from tasks import schema
from tasks.common import BROKER, TOPICS, warehouse
from tasks.contract import (RAW, NORM, ALERTS, CAMPAIGNS, DETECTORS, Ledger, drained,
                            mark, marks, route, trace)

CONFIG = {"bootstrap.servers": BROKER}
SINKS = {
    "sink-events": ("events", sink_clickhouse.COLUMNS, sink_clickhouse.to_row),
    "sink-alerts": ("alerts", sink_alerts.COLUMNS, sink_alerts.to_row),
    "sink-campaigns": ("campaigns_v2", sink_campaigns.COLUMNS, sink_campaigns.a_fila),
}
INPUTS = {
    "normalize": (RAW, "normalizer-v1", ["emit"]),
    "sink-events": (NORM, "ch-sink-v1", ["normalize"]),
    "sink-alerts": (ALERTS, "ch-alerts-v1", DETECTORS),
    "sink-campaigns": (CAMPAIGNS, "ch-campaigns-v1", []),
}


def prepare():
    schema.main()
    client = warehouse()
    client.command("CREATE TABLE e52_marks (stage String, data String) ENGINE=MergeTree ORDER BY stage")
    admin = AdminClient(CONFIG)
    topics = [NewTopic(name, parts, 1, config={"retention.ms": "-1"}) for name, parts in TOPICS.items()]
    for future in admin.create_topics(topics, request_timeout=60).values():
        future.result()
    mark(client, "prepared", {"retention_ms": -1})


def bounds(reader, topic, parts):
    result = {}
    for p in parts:
        low, high = reader.get_watermark_offsets(TopicPartition(topic, p), timeout=15)
        require(low == 0, "Retención insuficiente")
        result[p] = high
    return result


class Processor:
    def __init__(self, role, client):
        self.role, self.client = role, client
        self.rows, self.errors, self.rules = [], [], []
        self.producer = None
        self.stats = defaultdict(Ledger)
        self.latencies = defaultdict(Times)
        self.reasons = defaultdict(Counter)
        if role not in SINKS:
            self.producer = Producer({**CONFIG, "enable.idempotence": True,
                                      "compression.type": "snappy", "linger.ms": 5})
        if role in DETECTORS:
            rules, errors = sigma.load_rules([f"data/sigma/rules/windows/{d}" for d in sigma.DEFAULT_RULE_DIRS])
            self.rules = sigma.compile_rules(rules)
            require(len(self.rules) == 2093 and not errors, f"Reglas {len(self.rules)}, errores {len(errors)}")

    def delivered(self, error, msg):
        if error:
            self.errors.append(str(error))

    def publish(self, topic, key, doc, headers):
        payload = json.dumps(doc, ensure_ascii=False).encode()
        self.producer.produce(topic, key=key, value=payload, timestamp=doc.get("time") or 0,
                              headers=headers, on_delivery=self.delivered)

    def reject(self, msg, headers, exc):
        stage = "normalize" if self.role == "normalize" else "detect"
        reason = str(exc)[:200] if isinstance(exc, UnmappedEvent) else type(exc).__name__
        dataset = headers["dataset_id"]
        self.reasons[dataset][reason] += 1
        self.stats["rejected"].add(dataset, headers["line_no"].encode())
        self.producer.produce("dlq." + stage, key=msg.key(), value=msg.value(),
                              headers=dict(headers, stage=stage, error=reason), on_delivery=self.delivered)

    def process(self, msg):
        if self.role == "sink-campaigns":
            row = sink_campaigns.a_fila(json.loads(msg.value()))
            self.stats["stored"].add(row[2], row[0].encode())
            self.rows.append(row)
            return
        headers = trace(msg)
        dataset = headers["dataset_id"]
        line = headers["line_no"].encode()
        if self.role == "normalize":
            self.stats["input"].add(dataset, line)
            try:
                doc = route(json.loads(msg.value()), headers)
            except (UnmappedEvent, ValueError) as exc:
                self.reject(msg, headers, exc)
                return
            key = clave_particion(doc)
            self.publish(NORM, key, doc, dict(headers, class_uid=str(doc["class_uid"])))
            self.stats["accepted"].add(dataset, line)
            self.stats["events"].add(dataset, key)
            return
        doc = json.loads(msg.value())
        require(doc["tfg"]["dataset_id"] == dataset, "Origen incoherente")
        if self.role == "sink-alerts" and "sent_ns" in headers:
            elapsed = time.monotonic_ns() - int(headers["sent_ns"])
            require(elapsed >= 0, "Relojes de los lectores incompatibles")
            self.latencies[dataset].add(elapsed)
        if self.role in SINKS:
            key = clave_particion(doc) if self.role == "sink-events" else doc["alert_id"].encode()
            self.stats["stored"].add(dataset, key)
            self.rows.append(SINKS[self.role][2](doc))
            return
        require(msg.key() == clave_particion(doc), "Clave alterada")
        self.stats["events"].add(dataset, msg.key())
        try:
            hits = sigma.evaluate_all(self.rules, doc)
        except Exception as exc:
            self.reject(msg, headers, exc)
            return
        event_hash = hashlib.sha1(msg.value()).hexdigest()
        for rule, matched in hits:
            alert = sigma.build_alert(rule, matched, doc, dataset, event_hash)
            self.publish(ALERTS, (alert["device"]["hostname"] or "unknown").encode(), alert,
                         dict(headers, rule_level=alert["rule_level"] or ""))
            self.stats["alerts"].add(dataset, alert["alert_id"].encode())

    def flush(self):
        if self.producer is not None:
            require(self.producer.flush(90) == 0 and not self.errors, "Entrega incompleta")
        if self.rows:
            table, columns, _ = SINKS[self.role]
            self.client.insert(table, self.rows, column_names=columns)
            self.rows.clear()


def consume(client, role):
    if role == "detector":
        index = int(os.environ["JOB_COMPLETION_INDEX"])
        topic, group, parents = NORM, f"e5-part-{index}", ["normalize"]
        parts, role = [index], DETECTORS[index]
    else:
        topic, group, parents = INPUTS[role]
        parts = range(TOPICS[topic])
    task = Processor(role, client)
    reader = Consumer({**CONFIG, "group.id": group, "enable.auto.commit": False,
                       "enable.auto.offset.store": False, "auto.offset.reset": "error"})
    current = {p: 0 for p in parts}
    target, check_at = None, 0
    try:
        reader.assign([TopicPartition(topic, p, 0) for p in parts])
        require({p.partition for p in reader.assignment()} == set(parts), "Asignación incorrecta")
        bounds(reader, topic, parts)
        mark(client, "ready-" + role, {"parts": list(parts), "rules": len(task.rules)})
        while True:
            if target is None and time.monotonic() >= check_at:
                previous = marks(client)
                if all("done-" + name in previous for name in parents):
                    target = bounds(reader, topic, parts)
                check_at = time.monotonic() + 1
            if drained(current, target):
                break
            batch = reader.consume(500, timeout=0.5)
            for msg in batch:
                require(not msg.error(), str(msg.error()))
                p = msg.partition()
                require(msg.offset() == current[p], "Hueco o repetición en la entrada")
                task.process(msg)
                current[p] += 1
            if batch:
                task.flush()
                reader.commit(offsets=[TopicPartition(topic, p, n) for p, n in current.items()], asynchronous=False)
        task.flush()
        reader.commit(offsets=[TopicPartition(topic, p, n) for p, n in current.items()], asynchronous=False)
        mark(client, "done-" + role, {"offsets": current, "reasons": task.reasons,
                                     "closed_ns": time.monotonic_ns(),
                                     "latencies": {k: t.report() for k, t in task.latencies.items()},
                                     **{k: v.report() for k, v in task.stats.items()}})
    finally:
        reader.close()


def main(role, scenario):
    if role == "prepare":
        prepare()
    elif role == "observe":
        from tasks.observe import observe
        observe(warehouse(), INPUTS)
    elif role in ("emit", "transport"):
        from tasks.sender import run
        run(warehouse(), scenario, role == "transport")
    elif role == "audit":
        from tasks.audit import audit
        audit(warehouse(), scenario)
    else:
        consume(warehouse(), role)


if __name__ == "__main__":
    main(*sys.argv[1:])
