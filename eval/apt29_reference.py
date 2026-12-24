"""Referencia P4 de OTRF. Este módulo solo lee originales y la lista de MITRE."""
import csv
import hashlib
import json
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

from eval.metrics import check, index
from pipeline.normalize.ocsf_common import event_time
from pipeline.normalize.registry import UnmappedEvent, normalize

WORK = Path("data/f7")
REF = Path("eval/apt29.csv")
MITRE = "255e2af62bd9defd9bc82bf8bbb81cd89963246170a1554036edb7829a74e71f"
DAYS = {
    "1": ("SDWIN-200501225525", "dce651806007a20f6f4bac806dd6054e3361e0dd57a74ddd2f7cb5665d98c954"),
    "2": ("SDWIN-200502035409", "fd4043c9ad2382f57da882476acb541332d2d19b60ad538572a8d4a070d59a89"),
}


def inventory():
    rows = list(csv.DictReader(REF.open(encoding="utf-8")))
    check("subpasos", len(index(rows, "step")), 140)
    check("candidatos", sum(r["level"] != "omitido" for r in rows), 134)
    for row in rows:
        day = "1" if int(row["step"].split(".")[0]) <= 10 else "2"
        check("día", row["day"], day)
        if row["level"] in ("directo", "indicio"):
            if not (row["start"] <= row["end"] and row["fields"] and row["host"] and row["ids"]):
                raise ValueError(row)
            for key in json.loads(row["fields"]):
                check("operador", key.split(":")[0] in {"base", "has", "eq"}, True)
        elif row["level"] not in ("omitido", "sin_sensor") or not row["reason"]:
            raise ValueError(row)
    return rows


def verify_mitre(rows):
    source = (WORK / "mitre.json").read_bytes()
    check("SHA-256 MITRE", hashlib.sha256(source).hexdigest(), MITRE)
    steps = [(s["SubStep"], t["TechniqueId"], all(d["DetectionType"] == "N/A" for d in s["Detections"]))
             for t in json.loads(source)["Techniques"] for s in t["Steps"]]
    check("MITRE", sorted(steps), sorted((r["step"], r["technique"], r["level"] == "omitido") for r in rows))


def channel(eid):
    if eid < 100:
        return "microsoft-windows-sysmon/operational"
    if eid in (4103, 4104):
        return "microsoft-windows-powershell/operational"
    return "system" if eid == 7045 else "security"


def matches(event, fields):
    for key, expected in fields.items():
        op, name = key.split(":")
        value = str(event.get(name) or "").lower()
        if op == "base":
            value = value.split("\\")[-1]
        if op == "has":
            if not all(token in value for token in expected.split("|")):
                return False
        elif value != expected:
            return False
    return True


def references(rows, day):
    dataset, sha = DAYS[day]
    (path,) = Path("data/samples/apt29").glob(f"apt29_evals_day{day}_*.json")
    predicates = defaultdict(list)
    for row in rows:
        if row["day"] == day and row["ids"]:
            for eid in map(int, row["ids"].split("+")):
                predicates[eid, row["host"]].append((row, json.loads(row["fields"])))
    found = defaultdict(list)
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for i, line in enumerate(stream, 1):
            digest.update(line)
            event = json.loads(line)
            eid = int(event["EventID"])
            host = event["Hostname"].split(".")[0].upper()
            tests = predicates.get((eid, host))
            if not tests or event["Channel"].lower() != channel(eid):
                continue
            millis = event_time(event)[0]
            instant = datetime.fromtimestamp(millis / 1000, timezone.utc).strftime("%Y%m%d%H%M%S")
            hits = [r["step"] for r, f in tests if "20200502"+r["start"] <= instant <= "20200502"+r["end"]
                    and matches(event, f)]
            if not hits:
                continue
            try:
                obj = normalize(event, dataset_id=dataset, ordinal=i)
                key = hashlib.sha1(json.dumps(obj, ensure_ascii=False).encode()).hexdigest()
            except UnmappedEvent:
                key = None
            for step in hits:
                found[step].append(dict(line=i, utc_ms=millis, eid=eid, sha1=key))
    check("SHA-256 día " + day, digest.hexdigest(), sha)
    return found


def usable(row, evidence):
    """Los eventos requeridos por una conjunción deben estar todos en el mismo equipo y ventana."""
    return row["level"] == "directo" and set(map(int, row["ids"].split("+"))) <= {e["eid"] for e in evidence}


def freeze():
    rows = inventory()
    verify_mitre(rows)
    found = {step: events for d in DAYS for step, events in references(rows, d).items()}
    output = {"reference": hashlib.sha256(REF.read_bytes()).hexdigest(), "events": found}
    data = json.dumps(output, sort_keys=True).encode()
    (WORK / "originals.json").write_bytes(data)
    print("SHA-256 de las referencias originales", hashlib.sha256(data).hexdigest())
    for d in DAYS:
        print("Día", d, "con señal", sum(r["step"] in found for r in rows if r["day"] == d),
              "directos", sum(usable(r, found.get(r["step"], [])) for r in rows if r["day"] == d))


if __name__ == "__main__":
    freeze()
