"""Entorno desechable del paso 5. Nunca se conecta a los puertos de escritura de la instalación normal."""
import fcntl
import hashlib
import json
import os
from pathlib import Path
import secrets
import signal
import subprocess as sp
import sys
import time
from zlib import crc32

import clickhouse_connect
from confluent_kafka.admin import AdminClient, NewTopic
from confluent_kafka import Producer
import numpy as np

from eval.metrics import check
from eval.perf.inputs import (ALERT, ERROR, NORM, RAW, REJECT, ROOT, TOPICS,
                              file_hash, load, save, source)
from eval.perf.monitor import Monitor
from eval.run_evaluation import digest
from pipeline.normalize.registry import normalize, UnmappedEvent
from pipeline.jobs.normalize_job import clave_particion
from pipeline.replay_dataset import build_key

PORT, KAFKA = 48123, 49092
BROKER = f"127.0.0.1:{KAFKA}"
now = time.monotonic_ns
EXTRA = {"det.campaigns":3, "det.p1_flujo":3, "det.p2_flujo":3, "det.p3_flujo":3, "p10.single":3}


def pilot(meta):
    """Prueba de integración acelerada. Nunca entra en los resultados."""
    meta["n"] = 5000
    meta["raw"], meta["norm"] = [0]*3, [0]*6
    dropped = hashlib.sha256()
    with source("1").open("rb") as f:
        for i in range(1, meta["n"]+1):
            d = json.loads(f.readline())
            meta["raw"][crc32(build_key(d))%3] += 1
            try:
                obj = normalize(d, dataset_id=meta["dataset"], ordinal=i)
                meta["norm"][crc32(clave_particion(obj))%6] += 1
            except UnmappedEvent:
                dropped.update(f"{i}\n".encode())
    meta["rejected_lines"] = dropped.hexdigest()
    meta["rejected"] = meta["n"] - sum(meta["norm"])
    meta["alert_lines"] = {k:v for k,v in meta["alert_lines"].items() if v <= meta["n"]}
    meta["alert_hash"] = digest(sorted(meta["alert_lines"]))


class Lab:
    def __init__(self, folder, day, mode):
        self.folder, self.day, self.mode = folder, day, mode
        self.project = "zenitp10"+secrets.token_hex(7)
        self.live = mode != "capacity"
        self.meta = load(ROOT/f"inputs{day}.json")
        if mode == "pilot":
            pilot(self.meta)
        self.env = dict(os.environ, D1_BROKER_PORT=str(KAFKA), D1_SQL_PORT=str(PORT), TZ="UTC", PYTHONHASHSEED="0")
        for key in ("COMPOSE_FILE", "COMPOSE_PROFILES", "COMPOSE_PROJECT_NAME", "TFG_SIGMA_PALABRAS_CLAVE"):
            self.env.pop(key, None)
        self.dc = ["docker","compose","-p",self.project,"-f","demo/compose.d1.yaml"]
        self.processes, self.logs = {}, []
        self.monitor = self.ch = None
        self.alerts = len(self.meta["alert_lines"])
        self.norm = sum(self.meta["norm"])

    def docker(self, *args, **kwargs):
        return sp.run([*self.dc,*args], check=True, env=self.env, **kwargs)

    def __enter__(self):
        self.folder.mkdir(mode=0o700, parents=True, exist_ok=False)
        self.lock = (ROOT/"lab.lock").open("a")
        fcntl.flock(self.lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        self.services = ["redpanda","warehouse"]
        if not self.live:
            self.services += ["flink-jobmanager", "flink-taskmanager"]
        save(self.folder/"session.json", dict(project=self.project, mode=self.mode, day=self.day,
                                              start_utc=time.strftime("%Y-%m-%dT%H:%M:%SZ",time.gmtime())))
        try:
            self.docker("up","-d","--wait","--wait-timeout","120",*self.services)
            containers = {}
            for service in self.services:
                cid = self.docker("ps","-q",service,capture_output=True,text=True).stdout.strip()
                containers[service] = sp.check_output(["docker","inspect","-f","{{.Id}}",cid],text=True).strip()
            for service, inner, outer in (("redpanda",9092,KAFKA),("warehouse",8123,PORT)):
                mapped = self.docker("port", service,str(inner),capture_output=True,text=True).stdout.strip()
                check("Puerto aislado", mapped, f"127.0.0.1:{outer}")
            self.monitor = Monitor(self.folder, BROKER, containers)
            admin = AdminClient({"bootstrap.servers":BROKER})
            topics = TOPICS if self.live else TOPICS | EXTRA
            for f in admin.create_topics([NewTopic(k,n,1,config={"retention.ms":"-1"}) for k,n in topics.items()]).values():
                f.result(timeout=30)
            sql = sorted(Path("infra/clickhouse/init").glob("0[123]_*.sql"))
            if not self.live:
                sql += sorted(Path("detection/patterns/v2").glob("*.sql"))
            for path in sql:
                self.docker("exec","-T","warehouse","clickhouse-client","--user","tfg","--password","tfg",
                            "--multiquery",input=path.read_bytes())
            self.ch = clickhouse_connect.get_client(host="127.0.0.1",port=PORT,username="tfg",password="tfg",database="tfg")
            if not self.live:
                self.ch.command("CREATE TABLE tfg.campaigns_v2 AS tfg.campaigns")
            return self
        except BaseException:
            self.__exit__(*sys.exc_info())
            raise

    def __exit__(self, *_):
        try:
            for proc in self.processes.values():
                if proc.poll() is None:
                    proc.terminate()
            for proc in self.processes.values():
                try:
                    proc.wait(8)
                except sp.TimeoutExpired:
                    proc.kill()
                    proc.wait()
            for f in self.logs:
                f.close()
            if self.ch:
                self.ch.close()
            if self.monitor:
                self.monitor.close()
        finally:
            self.docker("down","-v","--timeout","12")
            self.lock.close()

    def start(self, job, name, topic, n, gate, part=-1, output=None):
        log = (self.folder/(name+".log")).open("w")
        self.logs.append(log)
        command = [sys.executable,"-u","-m","eval.perf.worker",str(self.folder),job,name,str(n),topic,gate,
                   "--broker",BROKER,"--port",str(PORT),"--part",str(part)]
        if output:
            command += ["--output",output]
        if self.live:
            command += ["--live"]
        proc = sp.Popen(command, env=self.env, stdout=log, stderr=sp.STDOUT)
        self.processes[name] = proc
        self.monitor.readers[name] = proc, topic, TOPICS[topic]

    def detectors(self, gate):
        for i, size in enumerate(self.meta["norm"]):
            self.start("detect", f"detect{i}", NORM, size, gate, i, ALERT)

    def health(self):
        if self.monitor.error:
            raise self.monitor.error
        for name, proc in self.processes.items():
            if proc.poll() not in (0,None):
                raise RuntimeError(f"Ha fallado {name}. Revisar {self.folder}/{name}.log")

    def release(self, gate):
        deadline = time.monotonic()+240
        while not all((self.folder/(name+".ready")).exists() for name in self.processes):
            self.health()
            if time.monotonic() > deadline:
                raise TimeoutError("Inicio del grupo "+gate)
            time.sleep(.1)
        self.monitor.phase = gate
        self.monitor.snapshot("open")
        (self.folder/gate).touch()

    def wait(self, timeout=3600):
        deadline = time.monotonic()+timeout
        while any(p.poll() is None for p in self.processes.values()):
            self.health()
            if time.monotonic() > deadline:
                raise TimeoutError("Sin terminar "+str(self.folder))
            time.sleep(.25)
        self.health()
        self.monitor.snapshot("closed")
        for name in self.processes:
            text = (self.folder/(name+".log")).read_text()
            if "[WARN]" in text or (name.startswith("detect") and "Reglas activas : 2093" not in text):
                raise ValueError(f"Comprobar {name}.log")
        self.processes.clear()
        self.monitor.readers.clear()

    def send(self):
        day, n = self.day, self.meta["n"]
        for key in ("clock","hosts"):
            check(key, file_hash(ROOT/f"{key}{day}.npy"), self.meta[key])
        times = np.load(ROOT/f"clock{day}.npy")[:n]
        hosts = np.load(ROOT/f"hosts{day}.npy")[:n]
        check("Captura", file_hash(source(day)), self.meta["source"])
        with source(day).open("rb") as f:
            lines = [f.readline().strip() for _ in range(n)]
        order = np.argsort(times, kind="stable") if self.live else np.arange(n)
        sent = np.zeros(n, dtype=np.int64)
        errors = []

        def delivery(err, msg):
            if err:
                errors.append(str(err))

        producer = Producer({"bootstrap.servers":BROKER,"linger.ms":50,"compression.type":"snappy",
                             "enable.idempotence":True})
        producer.list_topics(RAW, timeout=15)
        if self.live:
            self.release("live")
        else:
            self.monitor.phase = "send"
            self.monitor.snapshot("open")
        origin = now()
        first = int(times.min())
        for j, index in enumerate(order):
            stamp = int(times[index])
            if self.mode == "live":
                remaining = origin+(stamp-first)*1_000_000-now()
                if remaining > 0:
                    time.sleep(remaining/1e9)
            while True:
                sent[index] = now()
                try:
                    producer.produce(RAW, key=bytes(hosts[index]), value=lines[index], timestamp=stamp,
                                     headers={"dataset_id":self.meta["dataset"],"line_no":str(index+1),
                                              "source":"otrf-security-datasets"}, on_delivery=delivery)
                    break
                except BufferError:
                    producer.poll(.02)
            if j%500 == 0:
                producer.poll(0)
                self.health()
                if errors:
                    raise RuntimeError(errors[0])
        last = int(sent[order[-1]])
        left = producer.flush(120)
        end = now()
        if errors or left:
            raise RuntimeError(f"Entregas pendientes {left} o fallidas {len(errors)}")
        self.monitor.snapshot("published")
        np.save(self.folder/"sent.npy",sent)
        save(self.folder/"send.json",dict(origin=origin,first_ns=int(sent[order[0]]),last_ns=last,end_ns=end,count=n))

    def verify(self):
        meta = self.meta
        n = load(self.folder/"norm.json")
        check("Líneas rechazadas", n["rejected_lines"], meta["rejected_lines"])
        check("Identidad del reparto de entrada", n["positions"], meta["raw"])
        water = {key:self.monitor.water(key,count) for key,count in TOPICS.items()}
        for name, expected in ((RAW,meta["raw"]), (NORM,meta["norm"]), (REJECT,[meta["rejected"]]),(ERROR,[0])):
            check(name, water[name], expected)
        check("Alertas publicadas", sum(water[ALERT]), self.alerts)
        for i, expected in enumerate(meta["norm"]):
            check("Detector", load(self.folder/f"detect{i}.json")["positions"][i], expected)
        check("Guardado de eventos",load(self.folder/"events.json")["positions"],meta["norm"])
        check("Guardado de avisos",load(self.folder/"alerts.json")["positions"],water[ALERT])
        count = self.ch.query("SELECT count() FROM tfg.events FINAL").result_rows[0][0]
        check("Eventos persistidos",count,self.norm)
        ids = [row[0] for row in self.ch.query("SELECT alert_id FROM tfg.alerts ORDER BY alert_id").result_rows]
        check("Alertas v2",digest(ids),meta["alert_hash"])
        if self.live:
            for name in ("observe","alerts"):
                clocks = load(self.folder/f"{name}.json")["clocks"]
                check(name, digest(sorted(clocks)),meta["alert_hash"])
        save(self.folder/"verified.json",dict(count=count,offsets=water,alert_hash=digest(ids)))

    def replay(self):
        self.start("norm","norm",RAW,self.meta["n"],"live",output=NORM)
        self.detectors("live")
        self.start("events","events",NORM,self.norm,"live")
        self.start("alerts","alerts",ALERT,self.alerts,"live")
        self.start("observe","observe",ALERT,self.alerts,"live")
        self.send()
        self.wait()
        self.verify()
