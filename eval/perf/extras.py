"""P10-D y E. HTTP local de solo lectura y modelos ya definidos. Ejecutar fuera de A y B."""
import argparse
import fcntl
import json
import os
import socket
import subprocess as sp
import sys
import time
from http.client import HTTPConnection
from importlib.metadata import version
from pathlib import Path
from time import perf_counter_ns as now

import numpy as np
from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import StandardScaler

from eval.metrics import check
from eval.p5 import CAL, SEEDS, read_windows
from eval.perf.inputs import ROOT, file_hash, load, save
from eval.run_evaluation import Sources, digest
from eval.substeps import connect
from ml.graph import bucle, evaluar

INCIDENT = "07c1426c17179d180b24073e097edfdc"
QUERIES = {
    "health": "health",
    "incidents": "incidents?limit=500&offset=0",
    "detail": f"incidents/{INCIDENT}",
    "path": f"incidents/{INCIDENT}/path",
    "datasets": "alerts/datasets",
    "alerts": "alerts?order=variety&limit=50&offset=0",
    "severity": "alerts?order=severity&dataset=SDWIN-200501225525&limit=50&offset=0",
    "evidence": f"alerts?incident={INCIDENT}&limit=50&offset=0",
    "overview": "stats/overview",
}


def validate(name, body):
    if name == "health":
        check(name, body["status"], "ok")
    elif name == "detail":
        check(name, body["incident_id"], INCIDENT)
    elif name == "path":
        check(name, body["has_graph"] and bool(body["paths"]), True)
    elif name == "datasets":
        check(name, bool(body), True)
    elif name == "overview":
        check(name, body["incidents"], 69)
    else:
        check(name, bool(body["items"]), True)
        if name in ("incidents", "severity"):
            check(name, body["total"], 69 if name == "incidents" else 67)


def requests(client):
    results = {}
    for key, path in QUERIES.items():
        durations = []
        print(key, flush=True)
        for i in range(220):
            start = now()
            client.request("GET", "/api/"+path)
            response = client.getresponse()
            raw = response.read()
            elapsed = now()-start
            check(key, response.status, 200)
            body = json.loads(raw)
            validate(key, body)
            if not i:
                summary = digest(body)
            check("respuesta estable", digest(body), summary)
            if i >= 20:
                durations.append(elapsed)
        results[key] = dict(path=path, warmup=20, ns=durations, sha256=summary, size=len(raw))
    return results


def portal():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
        fd = sock.fileno()
        proc = sp.Popen([sys.executable, "-m", "uvicorn", "api.main:app", "--fd", str(fd),
                         "--no-access-log", "--log-level", "warning"], pass_fds=(fd,))
        client = HTTPConnection("127.0.0.1", port, timeout=30)
        try:
            for _ in range(300):
                if proc.poll() is not None:
                    raise RuntimeError("Falló uvicorn")
                try:
                    client.connect()
                    break
                except ConnectionRefusedError:
                    time.sleep(.1)
            else:
                raise TimeoutError("Inicio de la API")
            return [requests(client) for _ in range(3)]
        finally:
            client.close()
            proc.terminate()
            proc.wait(timeout=30)


def cpu():
    sources = Sources()
    with connect() as client:
        rows, columns = read_windows(sources, client)
    x = np.asarray([w["values"] for w in rows if w["group"] == CAL], dtype=float)
    doc, result = sources.json(evaluar.DATOS), sources.json(evaluar.SALIDA)
    records = []
    for _ in range(3):
        start = now()
        scaled = StandardScaler().fit_transform(x)
        scaled_ns = now()-start
        times = []
        for seed in SEEDS:
            start = now()
            model = IsolationForest(n_estimators=200, contamination=.05, random_state=seed, n_jobs=1).fit(scaled)
            times.append(now()-start)
            check("árboles", len(model.estimators_), 200)
        start = now()
        name, knn, pop, ids, n = bucle.recomendador(doc, result)
        fit_ns = now()-start
        check("ML-3", name, "knn_entidades")
        check("entidades", len(knn.conjuntos), n)
        records.append(dict(scale_ns=scaled_ns, forests_ns=times, recommender_ns=fit_ns))
        del model, knn, pop
    return dict(records=records, features=columns, windows=len(x), training=n, techniques=len(ids),
                seeds=SEEDS, sources=sources.hashes)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("series")
    args = parser.parse_args()
    if not args.series.isalnum():
        parser.error("Serie alfanumérica")
    os.umask(0o077)
    folder = ROOT/args.series
    with (ROOT/"lab.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        folder.mkdir(exist_ok=False)
        files = [p for d in ("eval/perf", "api", "cti/extract", "ml/graph") for p in Path(d).glob("*.py")]
        files.append(Path("eval/p5.py"))
        save(folder/"versions.json", dict(files={str(p): file_hash(p) for p in files},
             packages={p: version(p) for p in ("fastapi", "uvicorn", "neo4j", "scikit-learn", "numpy")}))
        save(folder/"http.json", portal())
        save(folder/"cpu.json", cpu())
        sp.run([".venv-ml/bin/python", "-m", "eval.perf.inference", str(folder/"gpu.json")], check=True,
               env=dict(os.environ, HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1", TOKENIZERS_PARALLELISM="false"))
        save(folder/"complete.json", {"finished": time.time()})


if __name__ == "__main__":
    main()
