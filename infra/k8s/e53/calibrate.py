"""Calibración descriptiva con la cola de entrada de la ejecución ajuste1 de la v4."""
import argparse
import csv
import hashlib
import json
from pathlib import Path
import sys

import yaml

HERE = Path(__file__).resolve().parent
SAMPLES = HERE.parents[2] / "eval/resultados/e53c-ajuste.csv"
DIGEST = "9d0fa1410669d48bd6ac09390c9e5ebdc39a2e0452086f23c679b3c4f2ef10b2"
TOPICS = [f"raw.host.windows/{n}" for n in range(3)]
HEADER = ["s", *TOPICS]
BATCH = 1000


def extract(path):
    """Emitir solo las tres colas de entrada durante el envío, sin datos de equipos."""
    raw = path.read_bytes()
    if hashlib.sha256(raw).hexdigest() != DIGEST:
        raise ValueError("No corresponde a la captura de ajuste1")
    writer = csv.writer(sys.stdout, lineterminator="\n")
    writer.writerow(HEADER)
    for row in map(json.loads, raw.splitlines()):
        if row["enviando"]:
            writer.writerow([row["s"], *(row["colas"][key] for key in TOPICS)])


def calibrate(path=SAMPLES):
    with path.open(newline="") as stream:
        reader = csv.reader(stream)
        if next(reader) != HEADER:
            raise ValueError("Se necesita la entrada de las tres particiones de ajuste1")
        samples = [(float(t), (int(a), int(b), int(c))) for t, a, b, c in reader]
    if (len(samples) != 60 or any(min(parts) < 0 for _, parts in samples)
            or any(t >= u for (t, _), (u, _) in zip(samples, samples[1:]))):
        raise ValueError("Serie de ajuste incompleta o desordenada")
    readers = len(TOPICS)
    peak_time, peak_parts = max(samples, key=lambda row: sum(row[1]))
    peak = sum(peak_parts)
    # Redondear al múltiplo del lote inmediatamente superior o igual a la media en el pico.
    target = ((peak + readers * BATCH - 1) // (readers * BATCH)) * BATCH
    return {
        "samples": len(samples),
        "peak_time_s": peak_time,
        "peak_by_partition": list(peak_parts),
        "total_peak": peak,
        "per_reader": target,
        "above_aggregate": {goal: sum(sum(parts) > readers * goal for _, parts in samples)
                            for goal in (100, 1000, 2000, 3000)},
        "above_individual_only": sum(max(parts) > target and sum(parts) <= readers * target
                                     for _, parts in samples),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--extract", type=Path, help="colas.jsonl original de ajuste1. Emite el CSV en stdout")
    args = parser.parse_args()
    if args.extract:
        extract(args.extract)
    else:
        result = calibrate()
        policy = yaml.safe_load((HERE / "policy.yaml").read_text())
        if policy["replicas"] != len(TOPICS) or policy["keda"]["lagThreshold"] != result["per_reader"]:
            raise SystemExit("El perfil no coincide con la calibración")
        print(json.dumps(result, indent=2))
