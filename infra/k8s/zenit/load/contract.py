"""Identidades y barreras de la reproducción concurrente."""
import hashlib
import json

from eval.load.common import require
from pipeline.normalize.comiset import normalize_comiset
from pipeline.normalize.registry import normalize

APT = "SDWIN-200501225525"
BACKGROUND = "COMISET-20220706-06-R00"
SOURCES = {APT: "otrf-security-datasets",
           **{f"COMISET-20220706-{hour:02}-R{replica:02}": "comiset-real"
              for hour in (6, 7) for replica in range(4)}}
DETECTORS = [f"detector-{i}" for i in range(6)]
READERS = ["normalize", "sink-events", "sink-alerts", *DETECTORS]
RAW = "raw.host.windows"
NORM = "norm.events"
ALERTS = "det.alerts"
CAMPAIGNS = "det.campaigns"


def route(raw, headers):
    dataset = headers["dataset_id"]
    source = headers["source"]
    require(dataset in SOURCES and source == SOURCES[dataset], "Origen y conjunto incompatibles")
    adapter = normalize_comiset if source == "comiset-real" else normalize
    return adapter(raw, dataset_id=dataset, ordinal=headers["line_no"])


def trace(msg):
    fields = msg.headers() or []
    headers = {k: v.decode() for k, v in fields}
    require(len(fields) == len(headers) and headers.get("line_no", "").isdigit(), "Traza inválida")
    return headers


class Ledger:
    """Multiconjunto por dataset. La suma conserva las repeticiones al juntar particiones."""
    def __init__(self):
        self.data = {}

    def add(self, dataset, key):
        row = self.data.setdefault(dataset, [0, 0])
        row[0] += 1
        row[1] = (row[1] + int.from_bytes(hashlib.sha256(key).digest(), "big")) % (1 << 256)

    def report(self):
        return {k: [n, f"{s:064x}"] for k, (n, s) in self.data.items()}


def union(*reports):
    result = Ledger()
    for report in reports:
        for dataset, (count, value) in report.items():
            row = result.data.setdefault(dataset, [0, 0])
            row[0] += count
            row[1] = (row[1] + int(value, 16)) % (1 << 256)
    return result.report()


def mark(client, stage, data):
    client.insert("e52_marks", [[stage, json.dumps(data)]], column_names=["stage", "data"])
    print(stage, json.dumps(data))


def marks(client):
    rows = client.query("SELECT stage, data FROM e52_marks").result_rows
    result = {name: json.loads(data) for name, data in rows}
    require(len(result) == len(rows), "Etapa repetida")
    return result


def drained(current, target):
    if target is None:
        return False
    require(all(v <= target[p] for p, v in current.items()), "Entrada ampliada tras el cierre")
    return current == target
