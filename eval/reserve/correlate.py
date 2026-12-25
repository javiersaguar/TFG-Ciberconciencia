"""Correlación sobre salidas cerradas. Cada captura tiene su propio broker y su propio Flink."""
import argparse
from contextlib import contextmanager
import fcntl
import json
import os
import secrets
import re
from pathlib import Path
import signal
import subprocess as sp

from confluent_kafka import Consumer, Producer, TopicPartition
from confluent_kafka.admin import AdminClient, NewTopic

from eval.metrics import check
from eval.perf.capacity import STEPS
from eval.reserve.adapter import CASES, WORK, emit, sha, content
from pipeline.jobs.normalize_job import clave_particion
from pipeline.jobs.sink_campaigns import validar

BROKER = "127.0.0.1:49103"
TOPICS = {"norm.events": 6, "det.alerts": 3, "det.campaigns": 3, **{f"det.p{i}_flujo": 3 for i in range(1, 4)}}


@contextmanager
def isolated(folder):
    project = "zenitapt3"+secrets.token_hex(7)
    folder.mkdir(mode=0o700, exist_ok=False)
    (folder/"project").write_text(project)
    env = dict(os.environ, D1_BROKER_PORT="49103")
    for key in ("COMPOSE_FILE", "COMPOSE_PROFILES", "COMPOSE_PROJECT_NAME"):
        env.pop(key, None)

    def dc(*args, **kwargs):
        return sp.run(["docker", "compose", "-p", project, "-f", "demo/compose.d1.yaml", *args],
                      env=env, check=True, **kwargs)

    try:
        dc("up", "-d", "--wait", "--wait-timeout", "120", "redpanda", "flink-jobmanager", "flink-taskmanager")
        check("puerto", dc("port", "redpanda", "9092", capture_output=True, text=True).stdout.strip(), BROKER)
        admin = AdminClient({"bootstrap.servers": BROKER})
        for future in admin.create_topics([NewTopic(k, n, 1, config={"retention.ms": "-1"})
                                           for k, n in TOPICS.items()]).values():
            future.result(timeout=30)
        yield dc
    finally:
        dc("down", "-v", "--timeout", "12")


def publish(folder, case, record):
    errors = []
    def delivered(err, _):
        if err:
            errors.append(str(err))

    producer = Producer({"bootstrap.servers": BROKER, "enable.idempotence": True, "compression.type": "snappy"})
    for key, topic in [("events", "norm.events"), ("alerts", "det.alerts")]:
        path = folder/f"{case}.{key}"
        check(key, sha(path), record[key+"_sha256"])
        n = 0
        with path.open("rb") as f:
            for n, line in enumerate(f, 1):
                obj = json.loads(line)
                check("captura", obj["tfg"]["dataset_id"], "APT3-"+case)
                k = clave_particion(obj) if key == "events" else obj["device"]["hostname"].encode()
                while True:
                    try:
                        producer.produce(topic, key=k, value=line.rstrip(b"\n"), timestamp=obj["time"],
                                         on_delivery=delivered)
                        break
                    except BufferError:
                        producer.poll(.1)
                if n % 500 == 0:
                    producer.poll(0)
        check("publicación", producer.flush(120), 0)
        check("errores", errors, [])
        check("entradas", n, record["normalized" if key == "events" else "alerts"])


def read_cases(case, record):
    reader = Consumer({"bootstrap.servers": BROKER, "group.id": "apt3-audit", "enable.auto.commit": False})
    try:
        counts = {}
        for topic, size in TOPICS.items():
            ends = [reader.get_watermark_offsets(TopicPartition(topic, i), timeout=10) for i in range(size)]
            check("particiones", all(lo == 0 and hi >= 0 for lo, hi in ends), True)
            counts[topic] = sum(hi for lo, hi in ends)
        check("normalizados", counts["norm.events"], record["normalized"])
        check("alertas", counts["det.alerts"], record["alerts"])
        reader.assign([TopicPartition("det.campaigns", i, 0) for i in range(3)])
        cases = {}
        for _ in range(counts["det.campaigns"]):
            msg = reader.poll(30)
            if msg is None or msg.error():
                raise RuntimeError("Lectura incompleta")
            doc = validar(json.loads(msg.value()))
            check("día", doc["tfg"]["dataset_id"], "APT3-"+case)
            info = doc["finding_info"]
            uid = info["uid"]
            check("campaña duplicada", uid in cases, False)
            cases[uid] = dict(pattern=doc["tfg"]["pattern_id"], start=doc["start_time"], end=doc["end_time"],
                              evidence=sorted(x["uid"] for x in info["related_events"]))
        return dict(counts=counts, campaigns=cases)
    finally:
        reader.close()


def execute(dc, logs, step, init):
    print(logs, step, init, flush=True)
    path = logs/(step+"-"+Path(init).stem+".log")
    with path.open("wb") as out:
        dc("exec", "-T", "flink-jobmanager", "./bin/sql-client.sh", "-i", init,
                  "-f", f"/opt/d1/{step}.sql", stdout=out, stderr=sp.STDOUT, timeout=360)
    text = path.read_text()
    if "[ERROR]" in text or "Could not execute SQL" in text:
        match = re.search(r"RecordTooLargeException: The message is (\d+) bytes when serialized "
                          r"which is larger than (\d+)", text)
        if match and step == "p1_08_emision":
            return dict(size=int(match[1]), limit=int(match[2]))
        raise RuntimeError(str(path))
    if "Complete execution of the SQL update statement" not in text:
        raise RuntimeError(str(path))


def transport_control(dc, logs):
    """Solo en la sesión desechable, tras registrar la salida real con todos los SQL originales."""
    base = Path("infra/flink/jobs/v2/p1_comun.sql").read_text()
    topic = "'topic' = 'det.campaigns',"
    check("un solo destino", base.count(topic), 1)
    sql = base.replace(topic, topic+"\n    'properties.max.request.size' = '8388608',")
    dc("exec", "-T", "redpanda", "rpk", "topic", "alter-config", "det.campaigns",
       "--set", "max.message.bytes=8388608")
    dc("exec", "-T", "flink-jobmanager", "tee", "/tmp/apt3_transport.sql",
       input=sql.encode(), stdout=sp.DEVNULL)
    check("control de transporte", execute(dc, logs, "p1_08_emision", "/tmp/apt3_transport.sql"), None)


def run(label):
    if not label.isalnum():
        raise ValueError(label)
    folder = WORK/label
    sigma = json.loads((folder/"sigma.json").read_text())
    with (WORK/"cep.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        for case in CASES:
            logs = folder/(case+"-flink-measure")
            with isolated(logs) as dc:
                publish(folder, case, sigma[case])
                failure = None
                for step in STEPS:
                    error = execute(dc, logs, step, f"/opt/d1/{step[:2]}_comun.sql")
                    if error:
                        failure = error
                results = read_cases(case, sigma[case])
                results["failure"] = failure
                if failure:
                    check("sin salida P1 parcial", any(c["pattern"] == "P1"
                          for c in results["campaigns"].values()), False)
                    transport_control(dc, logs)
                    control = read_cases(case, sigma[case])
                    added = {k: v for k, v in control["campaigns"].items() if k not in results["campaigns"]}
                    check("solo salida P1", {c["pattern"] for c in added.values()}, {"P1"})
                    results["transport_only"] = added
            emit(folder/(case+".cep.json"), content(results))
            print(case, results["counts"], flush=True)


def interrupt(*_):
    raise KeyboardInterrupt


if __name__ == "__main__":
    os.umask(0o077)
    signal.signal(signal.SIGTERM, interrupt)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("label")
    run(parser.parse_args().label)
