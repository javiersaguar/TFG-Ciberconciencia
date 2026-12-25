"""Ejecuta los SQL de una serie terminada sobre entradas cerradas."""
import argparse
import os

from detection.v3.lab import correlate
from eval.v3.detect import inputs
from eval.v3.reference import ROOT

if __name__ == "__main__":
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("label")
    parser.add_argument("version", choices=("v2", "v3"))
    parser.add_argument("--port", type=int, default=49230)
    args = parser.parse_args()
    if not args.label.isalnum():
        raise ValueError(args.label)
    correlate(inputs(args.version), ROOT/args.label/args.version, args.port)
