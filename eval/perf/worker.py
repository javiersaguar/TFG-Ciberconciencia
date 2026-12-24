"""Instrumentación local de los jobs de producción de Zenit en un subproceso desechable."""
import argparse
import hashlib
import json
import mmap
import os
from pathlib import Path
import struct
import sys
import time

from confluent_kafka import Consumer, Producer, TopicPartition

from eval.perf.inputs import RAW, NORM, ALERT, REJECT, TOPICS, save
from pipeline.jobs import detect_job, normalize_job, sink_alerts, sink_clickhouse

JOBS = {"norm": normalize_job, "detect": detect_job, "events": sink_clickhouse, "alerts": sink_alerts}
now = time.monotonic_ns


def start_gate(folder, name, gate):
    (folder / (name+".ready")).touch()
    while not (folder / gate).exists():
        time.sleep(.025)


def run(args):
    folder, job, name = args.folder, args.job, args.name
    module = JOBS.get(job)
    state = dict(first_ns=0, last_ns=0, end_ns=0, count=0, clocks={}, rejects=[])
    partitions = [args.part] if args.part >= 0 else list(range(TOPICS[args.topic]))
    positions = [0]*TOPICS[args.topic]
    progress_path = folder / (name+".offsets")
    progress_path.write_bytes(bytes(8*len(positions)))
    with progress_path.open("r+b") as f:
        progress = mmap.mmap(f.fileno(), 0)
    errors = []

    class Reader(Consumer):
        def subscribe(self, topics):
            if topics != [args.topic]:
                raise ValueError(topics)
            self.assign([TopicPartition(args.topic, p, 0) for p in partitions])
            self.list_topics(args.topic, timeout=15)
            start_gate(folder, name, args.gate)

        def commit(self, asynchronous=True):
            # Con asignación fija el último commit puede coincidir con uno previo.
            offsets = [TopicPartition(args.topic, p, positions[p]) for p in partitions if positions[p]]
            return super().commit(offsets=offsets, asynchronous=asynchronous)

        def poll(self, timeout=1.0):
            if state["count"]:
                # Publicar el avance tras evaluar el registro anterior, no al recibirlo por anticipado.
                struct.pack_into("Q", progress, 8*self.last_part, positions[self.last_part])
            if state["count"] == args.expected:
                if job in ("alerts", "events") and args.live:
                    if super().poll(1) is not None:
                        raise ValueError("Más entradas que las previstas")
                if module:
                    module.RUNNING = False
                return None
            msg = super().poll(timeout)
            if msg is not None and not msg.error():
                stamp = now()
                if not state["first_ns"]:
                    state["first_ns"] = stamp
                p = msg.partition()
                if positions[p] != msg.offset():
                    raise ValueError(f"Desplazamiento discontinuo {p} {positions[p]} {msg.offset()}")
                self.last_part = p
                positions[p] += 1
                state.update(count=state["count"]+1, last_ns=stamp)
                if job == "norm":
                    state["line"] = int(dict(msg.headers())["line_no"])
            return msg

    def delivered(err, msg):
        if err:
            errors.append(str(err))

    class Writer(Producer):
        def produce(self, topic, **kwargs):
            if topic == REJECT:
                state["rejects"].append(state["line"])
            return super().produce(topic, on_delivery=delivered, **kwargs)

        def flush(self, timeout=120):
            left = super().flush(timeout)
            state["end_ns"] = now()
            if left or errors:
                raise RuntimeError(f"Fallos de entrega {left} {errors[:1]}")
            return left

    if job == "observe":
        reader = Reader({"bootstrap.servers":args.broker, "group.id":"p10-observer", "enable.auto.commit":False})
        reader.subscribe([args.topic])
        while state["count"] < args.expected:
            msg = reader.poll(1)
            if msg is None:
                continue
            if msg.error():
                raise RuntimeError(msg.error())
            uid = json.loads(msg.value())["alert_id"]
            if uid in state["clocks"]:
                raise ValueError("Alerta duplicada")
            state["clocks"][uid] = state["last_ns"]
        reader.poll()
        state["end_ns"] = state["last_ns"]
        reader.close()
    else:
        module.Consumer = Reader
        sys.argv = [name, "--brokers", args.broker, "--from-beginning", "--group-id", "p10-"+name]
        if job in ("norm", "detect"):
            module.Producer = Writer
            sys.argv += ["--source-topic", args.topic, "--sink-topic", args.output]
        else:
            sys.argv += ["--topic", args.topic, "--ch-host", "127.0.0.1", "--ch-port", str(args.port)]
            original = module.clickhouse_connect.get_client

            def measured_client(**kwargs):
                client = original(**kwargs)
                insert = client.insert

                def measured_insert(table, batch, **options):
                    result = insert(table, batch, **options)
                    state["end_ns"] = now()
                    if job == "alerts" and args.live:
                        keys = [r[0] for r in batch]
                        actual = client.query("SELECT alert_id FROM tfg.alerts WHERE alert_id IN {ids:Array(String)}",
                                              parameters={"ids":keys}).result_rows
                        visible = now()
                        if sorted(k for k, in actual) != sorted(keys):
                            raise RuntimeError("El lote todavía no es visible")
                        state["clocks"].update(dict.fromkeys(keys, visible))
                    return result

                client.insert = measured_insert
                return client

            module.clickhouse_connect.get_client = measured_client
        module.main()
    if state["count"] != args.expected or not state["end_ns"]:
        raise RuntimeError(f"Fin prematuro {name}")
    state["positions"] = positions
    state["rejected_lines"] = hashlib.sha256("".join(f"{n}\n" for n in sorted(state.pop("rejects"))).encode()).hexdigest()
    save(folder/(name+".json"), state)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument("job", choices=[*JOBS, "observe"])
    parser.add_argument("name")
    parser.add_argument("expected", type=int)
    parser.add_argument("topic")
    parser.add_argument("gate")
    parser.add_argument("--broker", required=True)
    parser.add_argument("--port", type=int, required=True)
    parser.add_argument("--part", type=int, default=-1)
    parser.add_argument("--output")
    parser.add_argument("--live", action="store_true")
    os.environ.pop("TFG_SIGMA_PALABRAS_CLAVE", None)
    run(parser.parse_args())
