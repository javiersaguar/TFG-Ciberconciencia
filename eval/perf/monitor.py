"""Muestreo en WSL mediante procfs y cgroup v2. Retraso por desplazamiento, sin commits artificiales."""
import json
import os
from pathlib import Path
import struct
import threading
import time

from confluent_kafka import Consumer, TopicPartition
from eval.perf.inputs import TOPICS


def process(pid):
    fields = Path(f"/proc/{pid}/stat").read_text().rsplit(")", 1)[1].split()
    return ((int(fields[11])+int(fields[12]))/os.sysconf("SC_CLK_TCK"), int(fields[21])*os.sysconf("SC_PAGE_SIZE"))


def cgroup(cid):
    base = Path("/sys/fs/cgroup/system.slice") / ("docker-"+cid+".scope")
    cpu = dict(line.split() for line in (base/"cpu.stat").read_text().splitlines())
    return int(cpu["usage_usec"])/1e6, int((base/"memory.current").read_text())


class Monitor:
    def __init__(self, folder, broker, containers):
        self.folder, self.containers = folder, containers
        self.client = Consumer({"bootstrap.servers":broker, "group.id":"p10-watch", "enable.auto.commit":False})
        self.readers = {}
        self.phase = "init"
        self.stop = threading.Event()
        self.lock = threading.Lock()
        self.error = None
        self.thread = threading.Thread(target=self.loop, daemon=True)
        self.thread.start()

    def water(self, topic, n):
        values = []
        for i in range(n):
            low, high = self.client.get_watermark_offsets(TopicPartition(topic, i), timeout=5)
            if low != 0 or high < 0:
                raise RuntimeError(f"Extremos no válidos en {topic}/{i}: {low}, {high}")
            values.append(high)
        return values

    def snapshot(self, reason):
        with self.lock:
            stats = {"orchestrator":process(os.getpid())}
            for service, cid in self.containers.items():
                stats[service] = cgroup(cid)
            readers = list(self.readers.items())
            positions, high = {}, {}
            for name, (proc, topic, size) in readers:
                try:
                    stats[name] = process(proc.pid)
                except (FileNotFoundError, ProcessLookupError):
                    pass
                path = self.folder/(name+".offsets")
                if topic and path.exists() and path.stat().st_size == 8*size:
                    positions[name] = struct.unpack(f"{size}Q", path.read_bytes())
                    if topic not in high:
                        high[topic] = self.water(topic, size)
            stamp = time.monotonic_ns()
            sample = dict(ns=stamp, reason=reason, stage=self.phase, cpu_s_rss=stats,
                          high=high, positions=positions)
            with (self.folder/"samples.jsonl").open("a") as out:
                print(json.dumps(sample, separators=(",",":")), file=out)
            return sample

    def loop(self):
        try:
            target = time.monotonic()
            while not self.stop.is_set():
                self.snapshot("tick")
                target += 5
                self.stop.wait(max(0, target-time.monotonic()))
        except Exception as exc:
            self.error = exc

    def close(self):
        self.stop.set()
        self.thread.join()
        self.client.close()
        if self.error:
            raise self.error
