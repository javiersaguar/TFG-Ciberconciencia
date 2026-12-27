"""Una pasada sobre el ZIP original. No escribe el contenido descomprimido en el disco del sistema."""
import argparse
import ctypes as ct
import hashlib
import os
import struct
import subprocess
import tempfile
import time
import zipfile
from collections import Counter
from contextlib import ExitStack
from pathlib import Path

import orjson
import zstandard as zstd
from isal import igzip_lib

from .common import CENSUS_SHA, DATE, ZIP, ZIP_SHA, cells, new_dir, require, revision, save, sha


def scanner(tmp):
    source = Path(__file__).with_name("scan.cpp")
    target = Path(tmp) / "scan.so"
    require("avx2" in Path("/proc/cpuinfo").read_text(), "El prefiltro requiere AVX2")
    subprocess.run(["g++", "-std=c++17", "-O3", "-mavx2", "-shared", "-fPIC",
                    str(source), "-o", str(target)], check=True)
    fn = ct.CDLL(str(target)).scan
    fn.argtypes = [ct.c_char_p, ct.c_uint32, ct.POINTER(ct.c_uint32), ct.c_uint32]
    fn.restype = ct.c_uint64
    return fn


def selected_lines(blocks, scan, progress):
    tail = b""
    capacity = 32768
    out = (ct.c_uint32 * (3 * capacity))()
    ordinal = 0
    for block in blocks:
        end = block.rfind(b"\n") + 1
        if not end:
            tail += block
            require(len(tail) < 64 << 20, "Línea excesiva")
            continue
        if tail:
            first = block.index(b"\n") + 1
            prefix = tail + block[:first]
            ordinal += 1
            if b"2022-07-06T0" in prefix:
                yield ordinal, prefix[:-1]
            start = first
        else:
            start = 0
        tail = block[end:]
        # El ordinal de cada línea pertenece al ZIP, no a la ventana.
        chunk = block if not start else block[start:end]
        while True:
            result = scan(chunk, end - start, out, capacity)
            count = result & 0xFFFFFFFF
            if count <= capacity:
                break
            capacity = count
            out = (ct.c_uint32 * (3 * capacity))()
        for i in range(0, 3 * count, 3):
            yield ordinal + out[i], chunk[out[i+1]:out[i+2]]
        ordinal += result >> 32
        progress["lines"] = ordinal
    if tail:
        ordinal += 1
        if b"2022-07-06T0" in tail:
            yield ordinal, tail
    progress["lines"] = ordinal


def inflate(path, progress):
    # El directorio central puede estar al final del ZIP64. La carga útil se lee una sola vez.
    with zipfile.ZipFile(path) as archive:
        info, = archive.infolist()
        require(info.compress_type == zipfile.ZIP_DEFLATED and not info.flag_bits & 1, "Formato de ZIP")
    digest = hashlib.sha256()
    decoder = igzip_lib.IgzipDecompressor(igzip_lib.DECOMP_GZIP_NO_HDR)
    with path.open("rb") as f:
        head = f.read(info.header_offset + 30)
        require(head[-30:-26] == b"PK\x03\x04", "Cabecera local inválida")
        digest.update(head)
        digest.update(f.read(sum(struct.unpack("<HH", head[-4:]))))
        remaining = info.compress_size
        size = 0
        while remaining or not decoder.needs_input:
            if decoder.eof:
                break
            data = b""
            if decoder.needs_input:
                data = f.read(min(remaining, 4 << 20))
                require(data, "ZIP truncado")
                remaining -= len(data)
                digest.update(data)
            block = decoder.decompress(data, 8 << 20)
            size += len(block)
            progress["bytes"] = size
            yield block
        require(not remaining and decoder.eof and not decoder.unused_data and
                decoder.crc == info.CRC and size == info.file_size, "CRC o longitud de ZIP incorrectos")
        while data := f.read(1 << 20):
            digest.update(data)
    progress["zip_sha256"] = digest.hexdigest()


def extract(directory):
    expected = cells()
    started = time.monotonic()
    report = {"code": revision("extract.py", "scan.cpp"), "manifest_sha256": CENSUS_SHA,
              "source": "https://zenodo.org/records/15375146", "license": "CC BY 4.0", "lines": 0}
    counts = Counter()
    streams = {}
    next_log = started
    with tempfile.TemporaryDirectory() as tmp, ExitStack() as stack:
        fn = scanner(tmp)

        def blocks():
            nonlocal next_log
            for block in inflate(ZIP, report):
                if time.monotonic() >= next_log:
                    next_log = time.monotonic() + 20
                    print(report["bytes"], report["lines"], sum(counts.values()), flush=True)
                yield block

        for ordinal, line in selected_lines(blocks(), fn, report):
            src = orjson.loads(line)["_source"]
            stamp = src["event_original_time"]
            if stamp[:13] not in (DATE + "T06", DATE + "T07"):
                continue
            host = "host-" + hashlib.sha256(src["host_name"].encode()).hexdigest()[:12]
            key = int(stamp[11:13]), host
            if key not in expected:
                require(host == "host-fed53e099f40", "Equipo ajeno al censo")
                continue
            if key not in streams:
                name = f"{key[0]:02}-{host}.zst"
                dest = stack.enter_context((directory / name).open("xb", buffering=2**20))
                streams[key] = stack.enter_context(zstd.ZstdCompressor(level=1).stream_writer(dest))
            streams[key].write(str(ordinal).encode() + b"\t" + line + b"\n")
            counts[key] += 1
    require(report["zip_sha256"] == ZIP_SHA and report["lines"] == 202304794, "Origen inesperado")
    require(counts == {k: sum(c["tipos"].values()) for k, c in expected.items()}, "Recuento por equipo")
    report["fragments"] = {p.name: sha(p) for p in sorted(directory.glob("*.zst"))}
    report["seconds"] = round(time.monotonic() - started, 2)
    save(directory / "extraction.json", report)
    print("Extracción validada", sum(counts.values()), report["seconds"])


if __name__ == "__main__":
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("name")
    extract(new_dir(parser.parse_args().name, 20))
