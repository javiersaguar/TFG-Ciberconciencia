"""Referencia externa de v3. Solo metadatos de registros históricos, sin invocar detectores."""
import argparse
from collections import Counter
import hashlib
import json
from datetime import datetime
from pathlib import Path
from urllib.request import urlopen
import xml.etree.ElementTree as ET

from eval.metrics import check
from eval.reserve.adapter import content, emit, sha, table
from pipeline.normalize.registry import normalize, UnmappedEvent

CODE = Path("eval/v3")
ROOT = Path("data/f7/v3")
OUT = Path("eval/resultados/v3")
REV = "5950536c6392deaf5332da997ce41c48f4ac4e05"
FILES = json.loads((CODE/"sources.json").read_text())
HOST = "sim"
# Una unidad por comportamiento. Los ordinales cuentan elementos Event desde 1, nunca líneas XML.
# Fijados a partir de la fuente y el contexto, sin interrogar a Sigma.
MARKS = {
    "T1003.001": [(10, "procdump64", "lsass.exe", [5248, 5250, 7494])],
    "T1018": [(1, "net", "view", [2278, 2314])],
    "T1033": [(1, "whoami", "", [4398, 4467])],
    "T1047": [(1, "wmic", "process", [4586, 4801, 4843])],
    "T1053.005": [(1, "schtasks", "create", [4458, 4489, 4520, 4537])],
    "T1069.001": [(1, "net", "localgroup", [31844, 31971])],
    "T1070.001": [(1, "wevtutil", "cl ", [4286])],
    "T1082": [(1, "systeminfo", "", [4206])],
    "T1482": [(1, "nltest", "trust", [138, 195, 401])],
    "T1543.003": [(1, "sc", "create", [4547])],
    "sysmon": [(1, "net", "view", [2764]), (1, "net", "group", [2772, 2774]),
               (1, "net", "user", [2779]), (1, "wevtutil", "cl ", [2844, 2845, 2846]),
               (1, "ipconfig", "", [2297]), (1, "lb3_pass", "", [2260]), (1, "lb3", "", [2251])],
}


def case(key):
    return key if key.startswith("T") else HOST


def source(key, download=False):
    item = FILES[key]
    path = ROOT/(key+".log")
    if download and not path.exists():
        url = f"https://media.githubusercontent.com/media/splunk/attack_data/{REV}/"+item["path"]
        with urlopen(url, timeout=100) as response:
            data = response.read(item["size"]+1)
        check(key, hashlib.sha256(data).hexdigest(), item["sha256"])
        emit(path, data)
    check(key, sha(path), item["sha256"])
    return path


def parse(raw):
    node = ET.fromstring(raw)
    for element in node.iter():
        element.tag = element.tag.rsplit("}", 1)[-1]
    system = node.find("System")
    timestamp = system.find("TimeCreated").attrib["SystemTime"]
    if not timestamp.endswith("Z"):
        raise ValueError("Se necesita UTC")
    stamp = datetime.fromisoformat(timestamp).strftime("%Y-%m-%dT%H:%M:%S.%fZ")
    fields = {}
    for data in node.findall("EventData/Data"):
        name = data.get("Name")
        if name:
            if name in fields:
                raise ValueError(f"Campo duplicado {name}")
            fields[name] = data.text or ""
    fields.update(Hostname=system.findtext("Computer"), Channel=system.findtext("Channel").lower(),
                  EventID=int(system.findtext("EventID")), RecordNumber=int(system.findtext("EventRecordID")),
                  TimeCreated=stamp, SourceName=system.find("Provider").attrib["Name"])
    return fields


def records(key, download=False):
    raw = source(key, download).read_bytes()
    chunks = raw.split(b"</Event>")
    check("fin", chunks.pop().strip(), b"")
    check("balance XML", len(chunks), raw.count(b"<Event "))
    for i, chunk in enumerate(chunks, 1):
        try:
            yield i, parse(chunk.strip()+b"</Event>")
        except (ValueError, ET.ParseError) as error:
            raise ValueError(f"{key} #{i} {error}") from error


def reference(download, verify):
    seen, proof, summary = set(), [], {}
    for key in FILES:
        wanted = {n: (group, eid, proc, term) for group, (eid, proc, term, indices)
                  in enumerate(MARKS.get(key, []), 1) for n in indices}
        reject, classes, hosts = Counter(), Counter(), Counter()
        dates = []
        for i, e in records(key, download):
            identity = tuple(e[k] for k in ("Hostname", "Channel", "RecordNumber", "TimeCreated"))
            check("identidad única", identity in seen, False)
            seen.add(identity)
            hosts[e["Hostname"]] += 1
            dates.append(e["TimeCreated"])
            try:
                obj = normalize(e, dataset_id="splunk-"+case(key), ordinal=i)
                classes[obj["class_uid"]] += 1
            except UnmappedEvent as error:
                reject[str(error)] += 1
                obj = None
            if i in wanted:
                group, eid, proc, term = wanted.pop(i)
                check("sensor", e["Channel"], "microsoft-windows-sysmon/operational")
                check("tipo", e["EventID"], eid)
                image = e["SourceImage" if eid == 10 else "Image"].split("\\")[-1].lower()
                check("proceso", image, proc+".exe")
                check("contexto", term in e["TargetImage" if eid == 10 else "CommandLine"].lower(), True)
                proof.append(dict(case=case(key), unit=f"{case(key)}-{group}", file=key, ordinal=i,
                                  record=e["RecordNumber"], utc=e["TimeCreated"], host=e["Hostname"],
                                  normalized=int(obj is not None)))
        check("referencias", len(wanted), 0)
        summary[key] = dict(events=len(dates), first=min(dates), last=max(dates), hosts=hosts,
                            rejected=reject, classes=classes, normalized=classes.total())
        print(key, len(dates), classes.total(), flush=True)
    emit(OUT/"reference.csv", table(proof), verify)
    emit(OUT/"sources.json", content(dict(revision=REV, files=summary, unique=len(seen))), verify)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    reference(args.download, args.check)
