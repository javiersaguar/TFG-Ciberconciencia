"""Trabajos de E5.4, montados junto a la revisión fijada del ensayo v4."""
import json
from pathlib import Path
import sys
import time

from ensayo import ensayo as e, job, profiles


def send(profile, readers):
    data = Path("/windows")
    mode = "control" if profile == "control" else "mixed"
    events, _, expected = e.plan(data, e.read(data / "manifest.json"), mode, 6, 13, 5202, 0, 3600)
    ch, sender = e.warehouse(), e.Sender()
    sender.producer = e.ConHora(sender.producer)
    admin = e.AdminClient({"bootstrap.servers": e.BROKER})
    e.esperar(lambda: e.listos(admin, int(readers)) and "observando" in e.notas(ch), "lectores")
    with e.prefetch(events) as stream:
        # El primer acceso puede descomprimir un bloque. Se excluye del reloj del fallo.
        from itertools import chain
        first = next(stream)
        e.anotar(ch, "inicio", ms=time.time_ns() // 1_000_000)
        report = e.emit(chain([first], stream), 3600, 1, sender, schedule=profiles.schedule(profile))
    e.anotar(ch, "enviado", ms=time.time_ns() // 1_000_000, informe=report)
    e.require(report["counts"] == expected, "Calendario incompleto")
    e.anotar(ch, "releido", **sender.verify_log())


def observe():
    ch, started, ends = e.warehouse(), False, None
    clients = {group: e.Consumer({"bootstrap.servers": e.BROKER, "group.id": group,
                                  "enable.auto.commit": False}) for group in e.LECTORES}
    while True:
        tick = time.monotonic()
        notes, offsets, lag = e.notas(ch), {}, {}
        row = dict(ms=time.time_ns() // 1_000_000, start=notes.get("inicio", {}).get("ms"),
                   sending="inicio" in notes and "enviado" not in notes)
        try:
            for group, topics in e.LECTORES.items():
                parts = [e.TopicPartition(t, p) for t, n in topics.items() for p in range(n)]
                client = clients[group]
                for part in client.committed(parts, timeout=4):
                    if part.error:
                        raise e.KafkaException(part.error)
                    key = f"{part.topic}/{part.partition}"
                    offsets[key] = max(part.offset, 0)
                    lag[key] = client.get_watermark_offsets(part, timeout=4)[1] - offsets[key]
            row.update(lag=lag, offsets=offsets)
            if not started:
                e.anotar(ch, "observando")
                started = True
            if "enviado" in notes and not any(n for k, n in lag.items() if k.startswith(e.ENTRADA)):
                ends = ends or {f"{t}/{p}": e.final(t, p) for t in (e.EVENTOS, e.ALERTAS, e.SENALES)
                                for p in range(e.PARTICIONES[t])}
                if all(offsets[k] >= n for k, n in ends.items()):
                    e.anotar(ch, "guardado")
                    row["drained"] = True
        except e.KafkaException as error:
            row["gap"] = str(error)
        print(json.dumps(row), flush=True)
        if row.get("drained"):
            return
        time.sleep(max(0, tick + 5 - time.monotonic()))


if __name__ == "__main__":
    action, *args = sys.argv[1:]
    {"preparar": job.prepare, "observar": observe, "emitir": send, "comprobar": job.check}[action](*args)
