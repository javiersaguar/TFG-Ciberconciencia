"""Contraste adicional de la tabla de entrada de ML-1. Solo lectura, sin entrenar."""
import argparse
from datetime import timezone
import json
from pathlib import Path
import re

from eval.metrics import check
from eval.reserve.adapter import CASES, OUT, content, emit, sha
from eval.substeps import connect


def audit():
    with connect() as db:
        names, first, last = db.query("""
            SELECT arraySort(groupUniqArray(dataset_id)), min(time), max(time)
            FROM tfg.events_dedup""").result_rows[0]
    check("referencias de APT3", [k for k in names if re.search(
        r"apt[-_ ]?3([^0-9]|$)|empire_apt3|caldera_attack", k, re.I)], [])
    ref = json.loads((OUT/"referencia.json").read_text())
    start = first.replace(tzinfo=timezone.utc).isoformat(timespec="milliseconds")
    for case in CASES:
        check("separación de ML-1", ref[case]["last"] < start, True)
    return dict(first=start, last=last.replace(tzinfo=timezone.utc).isoformat(timespec="milliseconds"),
                datasets=len(names), names=names, features=sha(Path("ml/anomaly/features.py")))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    emit(OUT/"entrada-ml1.json", content(audit()), parser.parse_args().check)
