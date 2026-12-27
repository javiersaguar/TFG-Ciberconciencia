"""Muestras de offsets confirmados y extremos publicados, sin alterar los grupos."""
import json
import time

from confluent_kafka import Consumer, TopicPartition
from eval.load.common import require
from tasks.common import BROKER, TOPICS
from tasks.contract import DETECTORS, NORM, READERS, mark, marks


def observe(client, inputs):
    readers = {}
    try:
        for role in READERS:
            if role in DETECTORS:
                p = DETECTORS.index(role)
                topic, group, parts = NORM, f"e5-part-{p}", [p]
            else:
                topic, group, _ = inputs[role]
                parts = range(TOPICS[topic])
            reader = Consumer({"bootstrap.servers": BROKER, "group.id": group, "enable.auto.commit": False})
            readers[role] = (reader, [TopicPartition(topic, p) for p in parts])
        start = time.monotonic()
        tick = 0
        while True:
            state = marks(client)
            sample = {}
            for role, (reader, parts) in readers.items():
                for tp in reader.committed(parts, timeout=10):
                    low, high = reader.get_watermark_offsets(tp, timeout=10)
                    require(low == 0 and not tp.error and tp.offset <= high, "Offsets incorrectos")
                    sample[f"{role}/{tp.partition}"] = [max(0, tp.offset), high]
            print(json.dumps({"seconds": round(time.monotonic()-start, 3), "offsets": sample,
                              "started": "start" in state, "sent": "done-emit" in state}))
            if not tick:
                mark(client, "ready-observe", {})
            if all("done-" + role in state for role in READERS):
                require(all(pos == high for pos, high in sample.values()), "Cola final pendiente")
                return
            tick += 1
            time.sleep(max(0, start + tick*5 - time.monotonic()))
    finally:
        for reader, _ in readers.values():
            reader.close()
