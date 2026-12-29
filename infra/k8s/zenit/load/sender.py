"""Emisor exclusivo de zenit-load. Solo admite el broker interno del ensayo."""
import hashlib
import heapq
import time
from collections import Counter
from pathlib import Path

from confluent_kafka import Producer
from eval.load.common import read, require, sha
from eval.load.emit import Broker, Times, emit, prefetch
from eval.load.timeline import SECOND, background, plan
from tasks.profiles import MATRIX
from tasks.common import BROKER, TOPICS
from tasks.contract import BACKGROUND, RAW, READERS, Ledger, mark, marks


class TimedProducer(Producer):
    """El tiempo de transporte va fuera del documento y de la huella reproducible."""
    def produce(self, *args, headers, **kwargs):
        trace = dict(headers, sent_ns=str(time.monotonic_ns()).encode())
        return super().produce(*args, headers=trace, **kwargs)


class Sender(Broker):
    def __init__(self, timed=False):
        self.address, self.topic = BROKER, RAW
        factory = TimedProducer if timed else Producer
        self.producer = factory({"bootstrap.servers": BROKER, "enable.idempotence": True,
                                  "compression.type": "snappy", "linger.ms": 5,
                                  "delivery.timeout.ms": 60000, "queue.buffering.max.kbytes": 65536})
        metadata = self.producer.list_topics(RAW, timeout=15)
        require(len(metadata.brokers) == 1 and len(metadata.topics[RAW].partitions) == TOPICS[RAW], "Bus inesperado")
        self.expected = [hashlib.sha256() for _ in range(TOPICS[RAW])]
        self.acks, self.received, self.errors = Times(), Counter(), []
        self.lines = Ledger()

    def send(self, event):
        super().send(event)
        self.lines.add(event.dataset, str(event.ordinal).encode())


def sample(directory, info):
    for start in range(600, 2580, 60):
        for event in background(directory, info, 0, 0, None, start * SECOND, (start + 2) * SECOND):
            yield event._replace(due_us=event.due_us + (start - 600) * SECOND)


def calendar(directory, manifest, scenario):
    if scenario in MATRIX:
        return MATRIX[scenario].calendar(directory, manifest)
    if scenario == "pilot":
        events, _, expected = plan(directory, manifest, "mixed", 6, 13, 5202, 600, 10)
        return events, expected, 10, 1
    require(scenario in ("control", "mixed"), "Escenario desconocido")
    events, _, expected = plan(directory, manifest, "control", 6, 13, 5202, 600, 2100)
    if scenario == "mixed":
        # Valida las series completas antes de saltar a los primeros dos segundos de cada minuto.
        plan(directory, manifest, "background", 6, 13, 5202, 600, 1980)
        series = [s for s in manifest["series"] if s["hour"] == 6]
        expected[BACKGROUND] = sum(sum(s["per_second"][t:t+2]) for s in series for t in range(600, 2580, 60))
        events = heapq.merge(events, *(sample(directory, s) for s in series))
    return events, expected, 2100, 2


def run(client, scenario, transport=False):
    directory = Path("/windows")
    path = directory / "manifest.json"
    manifest_hash = sha(path)
    events, expected, seconds, speed = calendar(directory, read(path), scenario)
    broker = Sender(scenario in MATRIX)
    required = [] if transport else [*READERS, "observe"]
    for _ in range(180):
        ready = marks(client)
        if all("ready-" + role in ready for role in required):
            break
        time.sleep(1)
    else:
        raise TimeoutError("Faltan consumidores")
    mark(client, "start", {"scenario": scenario, "seconds": seconds, "speed": speed,
                            "manifest_sha256": manifest_hash, "expected": expected})
    with prefetch(events) as stream:
        report = emit(stream, seconds, speed, broker)
    require(report["counts"] == expected, "Calendario incompleto")
    if scenario == "pilot":
        require(report["logical_sha256"] == "578d06844442ce208900b0af199db3c272ec889d3a1f4b5459e77621fb62ef46",
                "Piloto distinto del de E5.2b")
    mark(client, "done-emit", dict(report, lines=broker.lines.report(), finished_ns=time.monotonic_ns()))
    before = time.monotonic_ns()
    verification = broker.verify_log()
    if transport:
        verification["elapsed_ns"] = time.monotonic_ns() - before
    mark(client, "readback", verification)
