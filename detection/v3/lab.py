"""Flink y Redpanda efímeros para procesar un lote. No usa los servicios del portal."""
from contextlib import contextmanager
import json
import os
import secrets
import subprocess as sp

from confluent_kafka import Consumer, Producer, TopicPartition
from confluent_kafka.admin import AdminClient, NewTopic

from detection.v3.batch import lines
from detection.v3.flink import BASE, TOPIC, assemble, init_sql, job_sql
from pipeline.jobs.normalize_job import clave_particion
from pipeline.jobs.sink_campaigns import validar

STEPS = ("p1_06_flujo", "p1_08_emision", "p2_02_flujo", "p2_04_emision", "p3_01_flujo", "p3_03_emision")
TOPICS = {"norm.events": 6, "det.alerts": 3, "det.campaigns": 3, TOPIC: 3,
          **{f"det.p{i}_flujo": 3 for i in range(1, 4)}}


@contextmanager
def broker(folder, port):
    if not 1024 <= port <= 65535:
        raise ValueError(port)
    folder.mkdir(mode=0o700, exist_ok=False)
    project = "zenitv3"+secrets.token_hex(7)
    (folder/"project").write_text(project)
    host = f"127.0.0.1:{port}"
    env = dict(os.environ, D1_BROKER_PORT=str(port))
    for k in ("COMPOSE_FILE", "COMPOSE_PROFILES", "COMPOSE_PROJECT_NAME"):
        env.pop(k, None)

    def dc(*args, **kwargs):
        return sp.run(["docker", "compose", "-p", project, "-f", "demo/compose.d1.yaml", *args],
                      env=env, check=True, **kwargs)

    try:
        dc("up", "-d", "--wait", "--wait-timeout", "160", "redpanda", "flink-jobmanager", "flink-taskmanager")
        if dc("port", "redpanda", "9092", capture_output=True, text=True).stdout.strip() != host:
            raise RuntimeError("Puerto no aislado")
        client = AdminClient({"bootstrap.servers": host})
        topics = [NewTopic(k, n, 1, config={"retention.ms": "-1"}) for k, n in TOPICS.items()]
        for future in client.create_topics(topics).values():
            future.result(timeout=30)
        yield dc, host
    finally:
        dc("down", "-v", "--timeout", "12")


def sql(dc, folder, step, init, job):
    print(folder, step, flush=True)
    for name, text in (("init", init), ("job", job)):
        (folder/f"{step}-{name}.sql").write_text(text)
        dc("exec", "-T", "flink-jobmanager", "tee", f"/tmp/{name}.sql",
           input=text.encode(), stdout=sp.DEVNULL)
    path = folder/f"{step}.log"
    with path.open("wb") as stream:
        dc("exec", "-T", "flink-jobmanager", "./bin/sql-client.sh", "-i", "/tmp/init.sql",
           "-f", "/tmp/job.sql", timeout=480, stdout=stream, stderr=sp.STDOUT)
    result = path.read_text()
    if ("[ERROR]" in result or "Could not execute SQL" in result
            or "Complete execution of the SQL update statement" not in result):
        raise RuntimeError(f"Fallo de Flink, consultar {path}")


def send(host, paths, folder, stats):
    producer = Producer({"bootstrap.servers": host, "enable.idempotence": True, "compression.type": "snappy"})
    errors = []

    def callback(err, _):
        if err:
            errors.append(str(err))

    for topic, files, count in (("norm.events", paths, sum(stats["counts"].values())),
                                ("det.alerts", [folder/"alerts.jsonl"], stats["alerts"])):
        n = 0
        for n, line in enumerate(lines(files), 1):
            obj = json.loads(line)
            key = clave_particion(obj) if topic == "norm.events" else obj["device"]["hostname"].encode()
            while True:
                try:
                    producer.produce(topic, key=key, value=line.rstrip(b"\n"), timestamp=obj["time"],
                                     on_delivery=callback)
                    break
                except BufferError:
                    producer.poll(.1)
            if n % 500 == 0:
                producer.poll(0)
        if producer.flush(150) or errors or n != count:
            raise RuntimeError((topic, n, count, errors[:2]))


def read(host, version):
    reader = Consumer({"bootstrap.servers": host, "group.id": "zenit-batch", "enable.auto.commit": False})
    topic = TOPIC if version == "v3" else "det.campaigns"
    counts, messages = {}, []
    try:
        for name, size in TOPICS.items():
            ends = [reader.get_watermark_offsets(TopicPartition(name, i), timeout=15) for i in range(size)]
            if any(lo != 0 or hi < 0 for lo, hi in ends):
                raise ValueError(name)
            counts[name] = sum(hi for _, hi in ends)
        reader.assign([TopicPartition(topic, i, 0) for i in range(TOPICS[topic])])
        for _ in range(counts[topic]):
            msg = reader.poll(30)
            if msg is None or msg.error():
                raise RuntimeError("Lectura incompleta")
            messages.append(msg.value())
    finally:
        reader.close()
    docs = assemble(messages) if version == "v3" else [validar(json.loads(m)) for m in messages]
    return counts, docs, max(map(len, messages), default=0)


def format_p4(folder):
    """Completa metadatos de presentación OCSF. Conserva identificadores, instantes y evidencias."""
    with (folder/"p4.jsonl").open() as stream:
        docs = [validar(json.loads(line)) for line in stream]
    required = {r["uid"] for d in docs for r in d["finding_info"]["related_events"]}
    if not required:
        return docs
    with (folder/"alerts.jsonl").open() as stream:
        alerts = {a["alert_id"]: a for a in map(json.loads, stream) if a["alert_id"] in required}
    levels = {"critical": 5, "high": 4, "medium": 3, "low": 2}
    for doc in docs:
        info = doc["finding_info"]
        doc.update(class_name="Detection Finding", category_uid=2, category_name="Findings", activity_name="Create")
        doc["metadata"]["product"]["name"] = "tfg-ciberconciencia"
        for rel in info["related_events"]:
            src = alerts[rel["uid"]]
            rel.update(title=rel.pop("name"), first_seen_time=rel.pop("time"), severity=src["rule_level"])
        doc["severity_id"] = max(levels.get(r["severity"], 1) for r in info["related_events"])
        for stage in doc["tfg"]["stages"]:
            stage["technique_ids"] = sorted({t for uid in stage["evidence_uids"]
                                             for t in alerts[uid]["attack"]["technique_ids"]})
        for item in info["attacks"]:
            code = item["technique"]["uid"]
            if "." in code:
                item["sub_technique"] = dict(uid=code)
                item["technique"] = dict(uid=code.partition(".")[0])
        validar(doc)
    return docs


def correlate(paths, folder, port):
    stats = json.loads((folder/"batch.json").read_text())
    version = stats["version"]
    logs = folder/("flink"+secrets.token_hex(4))
    with broker(logs, port) as (dc, host):
        send(host, paths, folder, stats)
        for step in STEPS:
            if version == "v3":
                init, job = init_sql(step[:2]), job_sql(step)
            else:
                init, job = (BASE/(step[:2]+"_comun.sql")).read_text(), (BASE/(step+".sql")).read_text()
            sql(dc, logs, step, init, job)
        counts, docs, largest = read(host, version)
    if counts["norm.events"] != sum(stats["counts"].values()) or counts["det.alerts"] != stats["alerts"]:
        raise RuntimeError(counts)
    docs.extend(format_p4(folder))
    if len({d["finding_info"]["uid"] for d in docs}) != len(docs):
        raise ValueError("Campaña duplicada")
    with (folder/"campaigns.jsonl").open("x") as sink:
        for doc in sorted(docs, key=lambda x: x["finding_info"]["uid"]):
            print(json.dumps(doc, ensure_ascii=False), file=sink)
    (folder/"transport.json").write_text(json.dumps(dict(counts=counts, largest=largest), indent=2)+"\n")
