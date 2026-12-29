"""Reloj P10, lectura anticipada acotada y productor del laboratorio de carga."""
import hashlib
import queue
import re
import threading
import time
from collections import Counter
from contextlib import contextmanager
from fractions import Fraction
from zlib import crc32

from .common import require


class VirtualClock:
    def __init__(self):
        self.now = 0

    def monotonic_ns(self):
        return self.now

    def sleep(self, seconds):
        self.now += round(seconds * 1e9)


class Times:
    """Histograma en microsegundos. Interpolación lineal como en P10."""
    def __init__(self):
        self.counts = Counter()
        self.peak = 0

    def add(self, ns):
        self.counts[(ns + 999) // 1000] += 1
        self.peak = max(ns, self.peak)

    def report(self):
        total = sum(self.counts.values())
        if not total:
            return {"count": 0}
        bins = sorted(self.counts.items())

        def rank(k):
            for us, n in bins:
                if k < n:
                    return us
                k -= n

        def percentile(p):
            lo, fraction = divmod((total - 1) * p, 100)
            return (rank(lo) * (100-fraction) + rank(min(lo+1, total-1)) * fraction) / 100000

        return {"count": total, "max_ms": self.peak / 1e6,
                **{f"p{p}_ms": percentile(p) for p in (50, 95, 99)}}


@contextmanager
def prefetch(events):
    """Hasta ocho lotes de 256 eventos o 2 MiB, más el evento que cruza el límite."""
    channel = queue.Queue(maxsize=8)
    stop = threading.Event()

    def put(value):
        while not stop.is_set():
            try:
                channel.put(value, timeout=.1)
                return True
            except queue.Full:
                continue
        return False

    def read():
        try:
            batch, size = [], 0
            for event in events:
                batch.append(event)
                size += len(event.body)
                if len(batch) >= 256 or size >= 2**21:
                    if not put(batch):
                        return
                    batch, size = [], 0
            if batch:
                put(batch)
            put(None)
        except Exception as exc:
            put(exc)

    def consume():
        while (item := channel.get()) is not None:
            if isinstance(item, Exception):
                raise item
            yield from item

    thread = threading.Thread(target=read, daemon=True)
    thread.start()
    try:
        yield consume()
    finally:
        stop.set()
        thread.join()


def fingerprint(digest, stamp_ms, key, headers, body):
    """Incluye longitudes para que ningún separador del contenido sea ambiguo."""
    for field in (str(stamp_ms).encode(), key, *headers, body):
        digest.update(len(field).to_bytes(4, "big"))
        digest.update(field)


class Broker:
    """Solo acepta un broker local de pruebas y crea un topic nuevo, sin borrar ni reutilizar."""
    def __init__(self, address, topic):
        from confluent_kafka import Producer
        from confluent_kafka.admin import AdminClient, NewTopic
        require(re.fullmatch(r"127\.0\.0\.1:[0-9]{1,5}", address), "Solo se permite el laboratorio local")
        require(re.fullmatch(r"raw\.e52\.[a-z0-9-]{1,48}", topic), "Nombre de topic E5.2 inválido")
        config = {"bootstrap.servers": address}
        admin = AdminClient(config)
        cluster = admin.list_topics(timeout=10)
        require(len(cluster.brokers) == 1 and all(b.host == "127.0.0.1" for b in cluster.brokers.values()),
                "Se esperaba un solo broker local")
        require(topic not in cluster.topics, "El topic ya existe")
        admin.create_topics([NewTopic(topic, 3, 1, config={"retention.ms": "86400000"})],
                            request_timeout=15)[topic].result()
        self.producer = Producer({**config, "linger.ms": 5, "compression.type": "snappy",
                                  "enable.idempotence": True, "delivery.timeout.ms": 60000,
                                  "queue.buffering.max.kbytes": 65536})
        require(len(self.producer.list_topics(topic, timeout=15).topics[topic].partitions) == 3,
                "Topic sin preparar")
        self.topic = topic
        self.address = address
        self.expected = [hashlib.sha256() for _ in range(3)]
        self.acks = Times()
        self.received = Counter()
        self.errors = []

    def delivered(self, error, msg):
        if error:
            self.errors.append(str(error))
            return
        partition = str(msg.partition())
        if msg.offset() != self.received[partition]:
            self.errors.append(f"Discontinuidad en partición {partition}")
        self.received[partition] += 1
        self.acks.add(round(msg.latency() * 1e9))

    def send(self, event):
        partition = crc32(event.key) % len(self.expected)
        headers = {"dataset_id": event.dataset.encode(), "line_no": str(event.ordinal).encode(),
                   "source": event.source.encode()}
        self.producer.produce(self.topic, partition=partition, key=event.key, value=event.body,
                              timestamp=event.stamp_ms, headers=headers, on_delivery=self.delivered)
        fingerprint(self.expected[partition], event.stamp_ms, event.key, headers.values(), event.body)

    def verify_log(self):
        """Lectura independiente después de medir. Ningún offset se confirma."""
        from confluent_kafka import Consumer, TopicPartition
        reader = Consumer({"bootstrap.servers": self.address, "group.id": "e52-audit",
                           "enable.auto.commit": False, "enable.auto.offset.store": False})
        actual = [hashlib.sha256() for _ in self.expected]
        seen = Counter()
        try:
            parts = [TopicPartition(self.topic, p, 0) for p in range(len(self.expected))]
            for p in parts:
                lo, hi = reader.get_watermark_offsets(p, timeout=15)
                require(lo == 0 and hi == self.received[str(p.partition)], "Extremos inesperados")
            reader.assign(parts)
            for _ in range(sum(self.received.values())):
                msg = reader.poll(15)
                require(msg is not None and not msg.error(), "Lectura incompleta del broker")
                p = msg.partition()
                require(msg.offset() == seen[p], "Hueco o repetición en el broker")
                headers = dict(msg.headers())
                fingerprint(actual[p], msg.timestamp()[1], msg.key(),
                            (headers[k] for k in ("dataset_id", "line_no", "source")), msg.value())
                seen[p] += 1
        finally:
            reader.close()
        signatures = [d.hexdigest() for d in actual]
        require(signatures == [d.hexdigest() for d in self.expected], "Contenido diferente en Redpanda")
        return {"records": sum(seen.values()), "partition_sha256": signatures}

    def poll(self, timeout=0):
        self.producer.poll(timeout)
        if self.errors:
            raise RuntimeError(self.errors[0])

    def finish(self):
        pending = self.producer.flush(120)
        require(not self.errors and not pending, f"Errores {len(self.errors)}, pendientes {pending}")
        return dict(partitions=dict(self.received), ack=self.acks.report(), pending=pending)


def deadline(offset_us, speed):
    return offset_us * 1000 * speed.denominator // speed.numerator


def emit(events, seconds, speed, broker=None, clock=None, *, schedule=deadline):
    """Los plazos siempre parten de la misma base, incluso tras BufferError."""
    speed = Fraction(speed)
    require(speed > 0 and seconds > 0, "Ritmo y duración positivos")
    clock = clock or (time if broker else VirtualClock())
    now = clock.monotonic_ns
    late, waits = Times(), Times()
    counts = Counter()
    digest = hashlib.sha256()
    previous = None
    blocked_ns = sends = 0
    events = iter(events)
    first = next(events, None)  # La lectura inicial y las comprobaciones quedan fuera del reloj.
    start = now()
    end = start + schedule(seconds * 1_000_000, speed)

    def until(target):
        while (remaining := target - now()) > 0:
            clock.sleep(min(remaining, 100_000_000) / 1e9)
            if broker and remaining > 100_000_000:
                broker.poll()

    event = first
    while event is not None:
        key = event[:3]
        require(previous is None or previous < key, "Evento repetido o desordenado")
        require(0 <= event.due_us < seconds * 1_000_000, "Evento fuera de plazo")
        previous = key
        target = start + schedule(event.due_us, speed)
        until(target)
        retry = now()
        while True:
            sent = now()
            try:
                if broker:
                    broker.send(event)
                break
            except BufferError:
                require(now() - retry < 60_000_000_000, "Productor bloqueado durante 60 s")
                before = now()
                broker.poll(.01)
                waits.add(now() - before)
                blocked_ns += now() - before
        late.add(sent - target)
        counts[event.dataset] += 1
        sends += 1
        digest.update(b"%d\t%s\t%d\t%d\t%s\t" % (event.due_us, event.dataset.encode(), event.ordinal,
                                                   event.stamp_ms, event.key))
        digest.update(event.body)
        digest.update(b"\n")
        if broker and sends % 128 == 0:
            broker.poll()
        event = next(events, None)
    until(end)
    delivery = broker.finish() if broker else {}
    if broker:
        require(delivery["ack"]["count"] == sends, "No coinciden envíos y confirmaciones")
    delay = late.report()
    valid = None
    if broker:
        valid = sends > 0 and delay["p99_ms"] <= 250 and delay["max_ms"] <= 1000
    return dict(counts=dict(counts), sends=sends, logical_sha256=digest.hexdigest(),
                duration_ns=now()-start, scheduled_ns=end-start, timing_valid=valid,
                backpressure=waits.report(), blocked_ms=blocked_ns/1e6,
                send_delay=delay if broker else None, **delivery)
