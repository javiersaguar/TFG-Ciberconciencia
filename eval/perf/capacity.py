"""P10-A. Entradas cerradas y procesos nuevos por etapa. Exclusivo del entorno de Lab."""
import json
import subprocess as sp
from collections import Counter

from confluent_kafka import Consumer, TopicPartition

from eval.metrics import check
from eval.perf.inputs import RAW, NORM, ALERT, REJECT, load, save
from eval.perf.lab import BROKER, now
from eval.run_evaluation import digest
from pipeline.jobs.sink_campaigns import validar

STEPS = ("p1_06_flujo", "p1_08_emision", "p2_02_flujo", "p2_04_emision", "p3_01_flujo", "p3_03_emision")
CAMPAIGNS = {"07c1426c17179d180b24073e097edfdc": "P2", "585dd85597067feb6f034d6745061d50": "P1",
             "8959033dce5c3738135f1db84e6244de": "P3", "bd92a84c8a7746f7cbb7f63bcaaaf568": "P1"}


def messages(lab, topic, n, parts=3):
    ends = lab.monitor.water(topic, parts)
    check(topic, sum(ends), n)
    reader = Consumer({"bootstrap.servers": BROKER, "group.id": "p10-verify", "enable.auto.commit": False})
    try:
        reader.assign([TopicPartition(topic, p, 0) for p in range(parts)])
        for _ in range(n):
            msg = reader.poll(15)
            if msg is None or msg.error():
                raise RuntimeError(f"No se pudo leer {topic}")
            yield msg
    finally:
        reader.close()


def jobs(lab):
    # La API queda dentro del contenedor. HTTP/1.0 evita la codificación por fragmentos.
    script = ("exec 3<>/dev/tcp/127.0.0.1/8081 || exit 1; "
              "printf 'GET /jobs/overview HTTP/1.0\\r\\nHost: localhost\\r\\nConnection: close\\r\\n\\r\\n' >&3; cat <&3")
    result = lab.docker("exec", "-T", "flink-jobmanager", "bash", "-c", script,
                        capture_output=True, timeout=30)
    body = result.stdout.split(b"\r\n\r\n", 1)[1]
    return {entry["jid"]: entry for entry in json.loads(body)["jobs"]}


def patterns(lab):
    previous = jobs(lab)
    runs = {}
    for step in STEPS:
        print(step, flush=True)
        lab.monitor.phase = step
        lab.monitor.snapshot("open")
        path = lab.folder/(step+".log")
        with path.open("wb") as out:
            start = now()
            lab.docker("exec", "-T", "flink-jobmanager", "./bin/sql-client.sh", "-i",
                       f"/opt/d1/{step[:2]}_comun.sql", "-f", f"/opt/d1/{step}.sql",
                       stdout=out, stderr=sp.STDOUT, timeout=300)
            end = now()
        lab.monitor.snapshot("closed")
        text = path.read_text()
        if ("[ERROR]" in text or "Could not execute SQL" in text
                or "Complete execution of the SQL update statement" not in text):
            raise RuntimeError(f"Consultar {path}")
        current = jobs(lab)
        # Los ficheros de flujo incluyen además la consulta de control de lo insertado.
        finished = sorted((current[k] for k in current.keys()-previous.keys()), key=lambda j: j["start-time"])
        if not finished:
            raise ValueError(f"No se encontró ningún trabajo de {step}")
        for job in finished:
            check(step, job["state"], "FINISHED")
        previous = current
        durations = [j["duration"] for j in finished]
        runs[step] = dict(wall_ns=end-start, flink_ms=sum(durations), jobs_ms=durations)
    found = {}
    for msg in messages(lab, "det.campaigns", len(CAMPAIGNS)):
        doc = validar(json.loads(msg.value()))
        check("día", doc["tfg"]["dataset_id"], lab.meta["dataset"])
        found[doc["finding_info"]["uid"]] = doc["tfg"]["pattern_id"]
    check("campañas", found, CAMPAIGNS)
    flows = {p: sum(lab.monitor.water(f"det.{p}_flujo", 3)) for p in ("p1", "p2", "p3")}
    check("evidencia", min(flows.values()) > 0, True)
    save(lab.folder/"patterns.json", dict(runs=runs, campaigns=found, flows=flows))


def measure(lab):
    def stage(gate):
        print(gate, flush=True)
        lab.release(gate)
        lab.wait(7200)

    lab.send()
    lab.start("norm", "norm", RAW, lab.meta["n"], "normalize", output=NORM)
    stage("normalize")
    check("normalizados", lab.monitor.water(NORM, 6), lab.meta["norm"])
    reasons = Counter(dict(m.headers())["error"].decode() for m in messages(lab, REJECT, lab.meta["rejected"], 1))
    check("motivos", dict(reasons), lab.meta["reasons"])
    lab.detectors("six")
    stage("six")
    ids = sorted(json.loads(m.value())["alert_id"] for m in messages(lab, ALERT, lab.alerts))
    check("seis procesos", digest(ids), lab.meta["alert_hash"])
    lab.start("detect", "detect_single", NORM, lab.norm, "one", output="p10.single")
    stage("one")
    check("particiones", load(lab.folder/"detect_single.json")["positions"], lab.meta["norm"])
    single = sorted(json.loads(m.value())["alert_id"] for m in messages(lab, "p10.single", lab.alerts))
    check("un proceso", digest(single), lab.meta["alert_hash"])
    save(lab.folder/"single.json", {"alert_hash": digest(single)})
    lab.start("events", "events", NORM, lab.norm, "store_events")
    stage("store_events")
    lab.start("alerts", "alerts", ALERT, lab.alerts, "store_alerts")
    stage("store_alerts")
    lab.verify()
    patterns(lab)
