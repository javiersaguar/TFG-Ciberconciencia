"""Mezcla estable. Los tiempos del calendario de envío y del documento son independientes."""
import hashlib
import heapq
import io
import re
from datetime import datetime
from typing import NamedTuple

import orjson
import zstandard as zstd

from pipeline.replay_dataset import build_key
from .common import require, sha
from .prepare import HOUR, SECOND, host_id


class Event(NamedTuple):
    due_us: int
    dataset: str
    ordinal: int
    stamp_ms: int
    key: bytes
    body: bytes
    source: str


def window(directory, info, begin, end):
    """Intervalo semiabierto en microsegundos. Se salta al primer marco útil."""
    if begin >= end:
        return
    offset = next((pos for minute, pos in info["frames"] if (minute + 1) * 60 * SECOND > begin), None)
    if offset is None:
        return
    with (directory / info["file"]).open("rb") as f:
        f.seek(offset)
        with zstd.ZstdDecompressor().stream_reader(f, read_across_frames=True) as reader:
            for line in io.BufferedReader(reader):
                stamp, ordinal, body = line[:-1].split(b"\t", 2)
                t = int(stamp)
                if t >= end:
                    return
                if t >= begin:
                    yield t, int(ordinal), body


def rotated(directory, info, shift, begin, end):
    # Desplazar circularmente y leer la cola antes del principio, sin duplicar la frontera.
    for delta in (shift - HOUR, shift):
        for t, n, raw in window(directory, info, max(0, begin - delta), min(HOUR, end - delta)):
            yield t + delta, t, n, raw


def token(seed, replica, label):
    return hashlib.sha256(f"{seed}/{replica}/{label}".encode()).digest()


def replicas(hosts, count, seed):
    """Cada grupo comparte desfase y mapa de referencias. El grupo 0 es el original."""
    require(0 < count <= 50 and hosts, "Número de equipos fuera del piloto")
    for replica in range((count + len(hosts) - 1) // len(hosts)):
        order = sorted(hosts, key=lambda h: token(seed, replica, h))
        delay = 0 if not replica else 1 + int.from_bytes(token(seed, replica, "shift")[:8], "big") % 59
        yield replica, delay, order[:count - replica * len(hosts)]


class Rename:
    """Traduce los nombres de equipo completos también en las referencias entre equipos."""
    def __init__(self, names, replica):
        self.replica = replica
        self.aliases = {name.casefold(): f"e52-{replica:02}-{host}" for host, name in names.items()}
        require(len(self.aliases) == len(names), "Conflicto de nombres de equipo")
        names_re = "|".join(re.escape(s) for s in sorted(self.aliases, key=len, reverse=True))
        self.pattern = re.compile(r"(?<![\w-])(" + names_re + r")(?![\w-])", re.I)

    def convert(self, value):
        if isinstance(value, dict):
            return {k: self.convert(v) for k, v in value.items()}
        if isinstance(value, list):
            return [self.convert(v) for v in value]
        if isinstance(value, str):
            return self.pattern.sub(lambda m: self.aliases[m[0].casefold()], value)
        return value

    def apply(self, body, host):
        original = orjson.loads(body)
        copy = self.convert(original)
        copy["_id"] = f"e52-{self.replica:02}-" + original["_id"]
        require(copy["_source"]["host_name"] == host, "Error de traducción de equipo")
        return orjson.dumps(copy)


def background(directory, info, replica, shift, rename, begin, end):
    host = info["host"] if not replica else f"e52-{replica:02}-{info['host']}"
    dataset = f"COMISET-20220706-{info['hour']:02}-R{replica:02}"
    start = int(datetime.fromisoformat(info["utc_start"]).timestamp()) * 1000
    for due, original, n, body in rotated(directory, info, shift * SECOND, begin, end):
        if replica:
            body = rename.apply(body, host)
        yield Event(due - begin, dataset, n, start + original // 1000, host.encode(), body, "comiset-real")


def control(directory, info, begin, end):
    for t, n, body in window(directory, info, begin, end):
        stamp = (info["first_us"] + t - 600 * SECOND) // 1000
        yield Event(t - begin, info["dataset"], n, stamp, build_key(orjson.loads(body)), body, "otrf-security-datasets")


def check_file(directory, info):
    name = info["file"]
    require((directory / name).resolve().parent == directory.resolve(), "Ruta ajena al lote")
    require(sha(directory / name) == info["sha256"], f"Serie alterada {name}")


def plan(directory, manifest, mode, hour, count, seed, start, seconds):
    require(manifest["schema"] == 1 and mode in ("mixed", "control", "background"), "Modo desconocido")
    require(0 <= start < start + seconds <= 3600, "Ventana fuera de la hora")
    begin, end = start * SECOND, (start + seconds) * SECOND
    streams, groups, expected = [], [], {}
    if mode != "control":
        infos = {s["host"]: s for s in manifest["series"] if s["hour"] == hour}
        require(len(infos) == 13, "Se necesitan las 13 series verificadas")
        names = {}
        for host, info in infos.items():
            check_file(directory, info)
            first = next(window(directory, info, 0, HOUR))
            name = orjson.loads(first[2])["_source"]["host_name"]
            require(host == host_id(name), "Equipo incorrecto")
            names[host] = name
        for replica, delay, hosts in replicas(infos, count, seed):
            groups.append(dict(replica=replica, delay_s=delay, hosts=hosts))
            rename = Rename(names, replica) if replica else None
            dataset = f"COMISET-20220706-{hour:02}-R{replica:02}"
            expected[dataset] = sum(infos[h]["per_second"][(s-delay) % 3600]
                                    for h in hosts for s in range(start, start+seconds))
            streams.extend(background(directory, infos[h], replica, delay, rename, begin, end) for h in hosts)
    if mode != "background":
        info = manifest["control"]
        check_file(directory, info)
        expected[info["dataset"]] = sum(info["per_second"][start:start+seconds])
        streams.append(control(directory, info, begin, end))
    return heapq.merge(*streams), groups, expected
