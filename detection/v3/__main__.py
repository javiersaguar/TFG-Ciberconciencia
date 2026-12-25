"""Zenit v3 por lotes, entrada OCSF Windows en JSONL, salida de alertas y campañas."""
import argparse
import os
from pathlib import Path
import signal

from detection.v3.batch import batch
from detection.v3.lab import correlate


def interrupt(*_):
    raise KeyboardInterrupt


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("inputs", nargs="+", type=Path)
    parser.add_argument("--out", type=Path, required=True, help="Directorio nuevo para los resultados privados")
    parser.add_argument("--workers", type=int, default=8)
    parser.add_argument("--port", type=int, default=49230)
    args = parser.parse_args()
    os.umask(0o077)
    signal.signal(signal.SIGTERM, interrupt)
    for path in args.inputs:
        if not path.is_file():
            parser.error(f"Entrada no disponible {path}")
    if not 1024 <= args.port <= 65535:
        parser.error("Puerto fuera del intervalo 1024–65535")
    stats = batch(args.inputs, args.out, workers=args.workers)
    correlate(args.inputs, args.out, args.port)
    print(sum(stats["counts"].values()), "eventos,", stats["alerts"], "alertas.")
    print("Campañas en", args.out/"campaigns.jsonl")


if __name__ == "__main__":
    main()
