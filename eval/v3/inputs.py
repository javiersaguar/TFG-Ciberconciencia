"""Reproduce las entradas normalizadas de v2 y de la reserva sin modificar sus fuentes."""
from collections import Counter
import gzip
import hashlib
import json
import os

from eval.metrics import check
from eval.reserve.adapter import events, normalized, OUT as OLD, read_csv, sha, emit, content
from eval.reserve.detect import encode
from eval.reserve.report import PACKAGE
from eval.v3.reference import FILES, ROOT, OUT, case, records
from pipeline.normalize.registry import normalize, UnmappedEvent


def prepare():
    os.umask(0o077)
    expected = json.loads(gzip.decompress(PACKAGE.read_bytes()))
    counts, ids = Counter(), {}
    folder = ROOT/"inputs"
    folder.mkdir(exist_ok=False)
    for name in ("caldera", "empire"):
        with (folder/name).open("xb") as stream:
            for i, record in events(name):
                try:
                    raw = encode(normalized(name, i, record))
                except UnmappedEvent:
                    continue
                stream.write(raw+b"\n")
                counts["APT3-"+name] += 1
        check(name, sha(folder/name), expected[name]["event_hash"])
        for p in read_csv(OLD/"evidencias.csv"):
            if p["case"] == name:
                item = expected[name]["evidence"][p["line"]]
                if item["sha1"]:
                    ids[item["sha1"]] = ["APT3-"+name, p["step"]]
    inputs = json.loads((OUT/"sources.json").read_text())
    marks = {(row["file"], int(row["ordinal"])): row for row in read_csv(OUT/"reference.csv")}
    with (folder/"reserve").open("xb") as stream:
        for key in FILES:
            dataset = "splunk-"+case(key)
            rejects = Counter()
            n = 0
            for i, event in records(key):
                try:
                    obj = normalize(event, dataset_id=dataset, ordinal=i)
                except UnmappedEvent as error:
                    rejects[str(error)] += 1
                    continue
                raw = encode(obj)
                stream.write(raw+b"\n")
                n += 1
                counts[dataset] += 1
                if row := marks.pop((key, i), None):
                    check("registro", str(event["RecordNumber"]), row["record"])
                    ids[hashlib.sha1(raw).hexdigest()] = [dataset, row["unit"]]
            ref = inputs["files"][key]
            check(key, (n, dict(rejects)), (ref["normalized"], ref["rejected"]))
    check("todas las anclas", len(marks), 0)
    check("huellas de evidencia", len(ids), 127+32)
    emit(folder/"index.json", content(dict(counts=counts, marks=ids,
         hashes={name: sha(folder/name) for name in ("caldera", "empire", "reserve")})))
    print(counts)


if __name__ == "__main__":
    prepare()
