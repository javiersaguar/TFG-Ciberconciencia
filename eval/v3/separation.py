"""Cruce opcional de equipos con el corpus que se conserva en ClickHouse."""
import argparse
import json

from eval.metrics import check
from eval.reserve.adapter import content, emit
from eval.substeps import connect
from eval.v3.reference import OUT


def audit():
    sources = json.loads((OUT/"sources.json").read_text())["files"]
    hosts = {name.lower().split(".")[0] for s in sources.values() for name in s["hosts"]}
    report = {}
    with connect() as db:
        for table in ("events", "events_dedup"):
            rows = db.query(f"SELECT DISTINCT device_hostname FROM tfg.{table}").result_rows
            names = {r[0].lower().split(".")[0] for r in rows}
            check("equipos compartidos", sorted(hosts & names), [])
            report[table] = dict(existing=len(names), reserve=len(hosts), shared=[])
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    emit(OUT/"separation.json", content(audit()), parser.parse_args().check)
