"""Ordena las 26 series de ajuste y el control de APT29 sin cambiar sus documentos."""
import argparse
import hashlib
import io
import os
import re
import zipfile
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path

import orjson
import zstandard as zstd

from pipeline.normalize.ocsf_common import event_time
from .common import CENSUS_SHA, DATE, HOURS, ROOT, ZIP_SHA, cells, new_dir, read, require, revision, save, sha

APT_ZIP = "98a073140860560d70080ace9142961be4f64b4862bae892d62d0f254d0fdbe5"
APT_JSON = "dce651806007a20f6f4bac806dd6054e3361e0dd57a74ddd2f7cb5665d98c954"
LSASS = re.compile(rb'"(?:TargetImage|target_process_path)"\s*:\s*"[^"]*lsass\.exe"', re.I)
SECOND = 1_000_000
HOUR = 3600 * SECOND


def host_id(name):
    return "host-" + hashlib.sha256(name.encode()).hexdigest()[:12]


def lines(path):
    with path.open("rb") as f, zstd.ZstdDecompressor().stream_reader(f, read_across_frames=True) as reader:
        yield from io.BufferedReader(reader)


def write_series(path, rows):
    """Un marco por minuto ocupado para iniciar una réplica sin recorrer toda la hora."""
    digest = hashlib.sha256()
    histogram = [0] * 3600
    frames = []
    compressor = zstd.ZstdCompressor(level=1, write_checksum=True)
    with path.open("xb", buffering=2**20) as f:
        writer = None
        for offset, ordinal, raw in sorted(rows):
            require(0 <= offset < HOUR, "Registro fuera de la hora")
            second = offset // SECOND
            histogram[second] += 1
            minute = second // 60
            if not frames or frames[-1][0] != minute:
                if writer:
                    writer.close()
                frames.append((minute, f.tell()))
                writer = compressor.stream_writer(f, closefd=False)
            line = b"%d\t%d\t" % (offset, ordinal) + raw + b"\n"
            digest.update(line)
            writer.write(line)
        if writer:
            writer.close()
    return dict(file=path.name, count=len(rows), sha256=sha(path), logical_sha256=digest.hexdigest(),
                per_second=histogram, frames=frames)


def prepare_host(source, destination, expected, input_hash):
    hour, host = expected["hora"], expected["host"]
    name = f"{hour:02}-{host}.zst"
    require(sha(source / name) == input_hash, f"Fragmento alterado {name}")
    rows, identities, storage = [], {}, {}
    histogram = Counter()
    retained = duplicates = backwards = worst = previous = 0
    origin = datetime.fromisoformat(f"{DATE}T{hour:02}:00:00+00:00")
    for line in lines(source / name):
        number, raw = line.rstrip(b"\r\n").split(b"\t", 1)
        ordinal = int(number)
        event = orjson.loads(raw)
        src = event["_source"]
        require(host_id(src["host_name"]) == host, f"Equipo inesperado en línea {ordinal}")
        stamp = datetime.fromisoformat(src["event_original_time"])
        require(stamp.utcoffset() == timedelta(0), f"Zona inesperada en línea {ordinal}")
        offset = (stamp - origin) // timedelta(microseconds=1)
        require(0 <= offset < HOUR, f"Ventana incorrecta en línea {ordinal}")
        backwards += int(previous > offset)
        worst = max(worst, previous - offset)
        previous = offset
        channel = src["log_name"]
        kind = f"sysmon-{int(src['event_id'])}" if "Sysmon" in channel else "otros"
        histogram[kind] += 1
        if kind != "sysmon-10" or (b"sass" in raw.lower() and LSASS.search(raw)):
            retained += 1
        identity = event["_id"]
        key = (channel, int(src["record_number"]))
        require(identity and key[1] >= 0, f"Identidad inválida en línea {ordinal}")
        # Cada serie se vincula a una hora y equipo. El dataset separa horas y réplicas.
        prior = identities.get(identity, storage.get(key))
        if prior is not None:
            require(rows[prior][2] == raw, f"Colisión en {name}, líneas {rows[prior][1]} y {ordinal}")
            duplicates += 1
            continue
        identities[identity] = storage[key] = len(rows)
        rows.append((offset, ordinal, raw))
    require(histogram == expected["tipos"] and retained == expected["copiados"], f"Diferencia con E0.4 en {name}")
    del identities, storage
    report = write_series(destination / name, rows)
    report.update(hour=hour, host=host, utc_start=origin.isoformat(), types=dict(histogram),
                  raw_count=sum(histogram.values()), filtered_count=retained, duplicates=duplicates,
                  backwards=backwards, worst_backwards_us=worst, rejected=0, input_sha256=input_hash)
    print(name, report["count"], "copias", duplicates, flush=True)
    return report


def prepare_control(archive, destination):
    require(sha(archive) == APT_ZIP, "No coincide el ZIP de D1")
    digest = hashlib.sha256()
    rows = []
    with zipfile.ZipFile(archive) as z:
        entry, = [name for name in z.namelist() if name.endswith(".json")]
        with z.open(entry) as stream:
            for ordinal, line in enumerate(stream, 1):
                digest.update(line)
                stamp, _ = event_time(orjson.loads(line))
                require(stamp is not None, f"Falta tiempo en APT29, línea {ordinal}")
                rows.append((stamp * 1000, ordinal, line.strip()))
    require(digest.hexdigest() == APT_JSON and len(rows) == 196081, "Día 1 incompleto")
    first = min(t for t, _, _ in rows)
    shifted = [(t - first + 600 * SECOND, n, raw) for t, n, raw in rows]
    report = write_series(destination / "apt29.zst", shifted)
    report.update(dataset="SDWIN-200501225525", zip_sha256=APT_ZIP, input_sha256=APT_JSON, first_us=first,
                  backwards=sum(a[0] > b[0] for a, b in zip(rows, rows[1:])))
    return report


def summarize(series, hour):
    group = [s for s in series if s["hour"] == hour]
    counts = [sum(t) for t in zip(*(s["per_second"] for s in group))]
    return {**{field: sum(s[field] for s in group) for field in
               ("raw_count", "count", "filtered_count", "duplicates", "backwards", "rejected")},
            "per_second": counts, "peak": max(counts), "peak_second": counts.index(max(counts)),
            "hosts": len(group), "sysmon10": sum(s["types"].get("sysmon-10", 0) for s in group)}


def prepare(source, destination, archive, workers):
    provenance = read(source / "extraction.json")
    require(provenance["zip_sha256"] == ZIP_SHA and provenance["manifest_sha256"] == CENSUS_SHA,
            "Extracción ajena al protocolo")
    with ProcessPoolExecutor(max_workers=workers) as pool:
        jobs = [pool.submit(prepare_host, source, destination, cell,
                            provenance["fragments"][f"{h:02}-{host}.zst"])
                for (h, host), cell in sorted(cells().items())]
        control = prepare_control(archive, destination)
        series = [job.result() for job in jobs]
    totals = {str(h): summarize(series, h) for h in HOURS}
    doc = dict(schema=1, date=DATE, timezone="UTC", code=revision("prepare.py"),
               extraction=provenance, series=series, control=control, totals=totals)
    save(destination / "manifest.json", doc)
    for h, row in totals.items():
        print(h, {k: v for k, v in row.items() if k != "per_second"})


if __name__ == "__main__":
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source")
    parser.add_argument("name")
    parser.add_argument("--apt29", type=Path, default=Path("data/e5/apt29.zip"))
    parser.add_argument("--workers", type=int, choices=range(1, 5), default=2)
    args = parser.parse_args()
    prepare(ROOT / args.source, new_dir(args.name, 12), args.apt29, args.workers)
