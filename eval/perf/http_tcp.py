"""Control de P10-D con el arranque TCP del portal y comparación de las mismas respuestas."""
import argparse
import fcntl
import gzip
import json
import os
from http.client import HTTPConnection
from pathlib import Path
import re
import subprocess as sp
import sys
import tempfile
import time

from eval.metrics import check
from eval.perf.archive import PUBLIC
from eval.perf.extras import QUERIES, requests
from eval.perf.inputs import ROOT, file_hash, load, save
from eval.perf.metrics import latencies, summary
from eval.perf.report import BUNDLE


def measure():
    # Uvicorn reserva el puerto efímero. Con --fd trata el descriptor como AF_UNIX en esta versión.
    with tempfile.TemporaryFile() as log:
        proc = sp.Popen([sys.executable, "-m", "uvicorn", "api.main:app", "--host", "127.0.0.1",
                         "--port", "0", "--no-access-log", "--no-use-colors"], stderr=log)
        try:
            for _ in range(300):
                text = os.pread(log.fileno(), 16384, 0)
                url = re.search(rb"Uvicorn running on http://127\.0\.0\.1:(\d+)", text)
                if url:
                    break
                if proc.poll() is not None:
                    raise RuntimeError(text.decode())
                time.sleep(.1)
            else:
                raise TimeoutError("Inicio de la API")
            client = HTTPConnection("127.0.0.1", int(url[1]), timeout=30)
            try:
                return [requests(client) for _ in range(3)]
            finally:
                client.close()
        finally:
            proc.terminate()
            proc.wait(timeout=30)


def compare(tcp, previous):
    rows = []
    check("repeticiones TCP", len(tcp), 3)
    for rep, baseline in zip(tcp, previous, strict=True):
        check("consultas TCP", set(rep), set(QUERIES))
        stats = {}
        for key, q in rep.items():
            check("medidas", (len(q["ns"]), q["warmup"]), (200, 20))
            for field in ("path", "sha256", "size"):
                check(key+" "+field, q[field], baseline[key][field])
            stats.update(latencies(key, q["ns"]))
        rows.append(stats)
    return summary(rows)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--output", type=Path, default=PUBLIC)
    args = parser.parse_args()
    path = args.output/"p10-tcp.json"
    baseline = json.loads(gzip.decompress((args.output/BUNDLE).read_bytes()))
    if args.check:
        tcp = load(path)["measurements"]
    else:
        with (ROOT/"lab.lock").open("a") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            tcp = measure()
    result = dict(measurements=tcp, summary=compare(tcp, baseline["http"]),
                  script=file_hash(Path(__file__)), reference=file_hash(args.output/BUNDLE))
    if args.check:
        check(path, load(path) == result, True)
    else:
        save(path, result)
    print("P10-D TCP verificada")


if __name__ == "__main__":
    main()
