"""Ejecuta secuencialmente P10 sin solapar las reproducciones. Una carpeta nueva por ensayo."""
import argparse
import os
from pathlib import Path
import platform
import signal
import subprocess as sp
import time
from importlib.metadata import version

from eval.perf.inputs import ROOT, file_hash, load, save
from eval.perf.lab import Lab


def versions():
    paths = ["docs/f7-p10-metodo.md","demo/compose.d1.yaml","pipeline/replay_dataset.py",
             "detection/pipelines/ocsf-tfg.yml", "eval/resultados/subpasos.json", "eval/resultados/subpasos.csv"]
    for pattern in ("eval/perf/*.py","pipeline/normalize/*.py","pipeline/jobs/*.py","detection/*.py",
                    "infra/flink/jobs/v2/*.sql","infra/flink/lib/*.jar","infra/clickhouse/init/*.sql",
                    "detection/patterns/v2/*.sql"):
        paths.extend(str(p) for p in Path(".").glob(pattern))
    images = ["redpandadata/redpanda:v25.2.1","clickhouse/clickhouse-server:25.3","apache/flink:2.2.1-java17"]
    return dict(code=sp.check_output(["git","rev-parse","HEAD"],text=True).strip(),
                sigma=sp.check_output(["git","-C","data/sigma","rev-parse","HEAD"],text=True).strip(),
                images={i:sp.check_output(["docker","inspect","-f","{{.Id}}",i],text=True).strip() for i in images},
                os=platform.platform(), python=platform.python_version(), cores=os.cpu_count(),
                packages={p:version(p) for p in ("confluent-kafka","clickhouse-connect","pysigma","numpy")},
                files={p:file_hash(Path(p)) for p in paths})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=["pilot","live","capacity"])
    parser.add_argument("series")
    parser.add_argument("--rounds", type=int, default=3)
    args = parser.parse_args()
    if not args.series.isalnum() or not 1 <= args.rounds <= 10:
        parser.error("Nombre alfanumérico y entre 1 y 10 repeticiones")
    os.umask(0o077)
    signal.signal(signal.SIGTERM, lambda *_: raise_interrupt())
    root = ROOT/args.series
    root.mkdir(exist_ok=True)
    metadata = versions()
    path = root/(args.mode+"-versions.json")
    if path.exists() and load(path) != metadata:
        raise ValueError("Cambio de versión. Elegir otra serie")
    save(path, metadata)
    for rep in range(1, args.rounds+1):
        for day in ("12" if args.mode=="live" else "1"):
            folder = root/f"{args.mode}-d{day}-r{rep}"
            if (folder/"complete.json").exists():
                continue
            print(time.strftime("%FT%TZ", time.gmtime()),folder,"inicio",flush=True)
            with Lab(folder, day, args.mode) as lab:
                if args.mode == "capacity":
                    from eval.perf.capacity import measure
                    measure(lab)
                else:
                    lab.replay()
            save(folder/"complete.json",dict(verified=load(folder/"verified.json"),finished=time.time()))
            print(time.strftime("%FT%TZ", time.gmtime()),folder,"completo",flush=True)


def raise_interrupt():
    raise KeyboardInterrupt


if __name__ == "__main__":
    main()
