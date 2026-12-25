"""Referencia de la reserva. Se genera y versiona antes de ejecutar la detección."""
import argparse
from collections import defaultdict
import json
import re
import subprocess as sp
from urllib.request import urlopen
import xml.etree.ElementTree as ET
import zipfile

from cti.attack_ids import AttackIds, PAQUETE
from eval.check_apt3 import ARCHIVES, FOLDER, inspect_archive
from eval.metrics import check
from eval.reserve.adapter import (CASES, CODE, DATES, OUT, WORK, content, emit, events, profile,
                                  read_csv, sha, table, utc)
from eval.substeps import parent
from pipeline.normalize.ocsf_common import event_time
from pipeline.normalize.registry import SYSMON_CHANNEL, SECURITY_CHANNEL
from pathlib import Path

SHEET = FOLDER/"scope/apt3_mordor_playbook.xlsx"
OP = "joystick/1829d7b7284caefda0516c6d57271fa64798e284/data/procedures/APT3_Opflow.json"
PLAN = ("evals_caldera/fd21a7aa4fdba7dfde9cf62aca0a32da471fb57e/data/adversaries/"
        "ef93dd1b-809b-4a0b-b686-fef549cabbe4.yml")
SOURCES = {"opflow.json": (OP, "d036264beea701ac8e3960e00970bce5fceafb1561919d862d7146bd1993d4b2"),
           "caldera.yml": (PLAN, "10baab01774e52540b12ac0d78bbfa14687cab6e6c6e88680248e8ef0259debe")}
SIGMA = "4faa9d9d378f726638eb1284e6efd53f1990ee82"
OTRF = "d9d40ef123d2c87d5d3df28c96bcab4f0faccc87"
SPECIFIC = re.compile(r"(?i)\bapt[- ]?3(?![0-9])|evals_caldera|empire_apt3|caldera_attack_evals|apt3_mordor|"
                      r"attackevals\.mitre\.org/.{0,30}round1|2019-10-20201108|2019-05-14223117")


def verify_sources(download):
    for name, (source, expected) in SOURCES.items():
        path = WORK/name
        if download and not path.exists():
            with urlopen("https://raw.githubusercontent.com/mitre-attack/"+source, timeout=60) as f:
                emit(path, f.read())
        check(name, sha(path), expected)
    check("OTRF", sha(SHEET), "903d4c576bbb47f75ec8ddc13b4e34e8a63ab2d8edbb5160e24a654ab64fd2b7")


def sheet():
    """Solo columnas de identidad, etiquetas y equipos de la primera hoja."""
    with zipfile.ZipFile(SHEET) as z:
        def items(name, tag):
            return ET.fromstring(z.read("xl/"+name+".xml")).findall(".//{*}"+tag)

        strings = ["".join(t.text or "" for t in s.iterfind(".//{*}t")) for s in items("sharedStrings", "si")]
        for row in items("worksheets/sheet1", "row"):
            i = int(row.get("r"))
            fields = {}
            for cell in row.findall("{*}c"):
                key = re.sub("[0-9]", "", cell.get("r"))
                v = cell.findtext("{*}v")
                if key in ("A", "D", "G", "I") and v:
                    fields[key] = strings[int(v)] if cell.get("t") == "s" else v
            if i > 1 and fields:
                step = fields["A"].strip()
                if step == "19.A.":
                    check("corrección de identificador", (i, fields["D"]), (66, "T1105"))
                    step = "19.A.1"
                yield i, step, fields["D"], (fields["G"]+"\n"+fields["I"]).lower().split()


def inventory():
    mitre, empire, machines = defaultdict(dict), defaultdict(dict), defaultdict(set)
    for i, record in enumerate(json.loads((WORK/"opflow.json").read_text())["Steps"], 1):
        step = record["Substep"].strip()
        tech, = record["Techniques"]
        mitre[step][tech["TechniqueId"]] = i
    check("MITRE", (len(mitre), sum(map(len, mitre.values()))), (104, 136))
    for i, step, tech, hosts in sheet():
        empire[step][tech] = i
        machines[step].update(hosts)
    check("hoja", (len(empire), sum(map(len, empire.values()))), (61, 71))
    check("solo OTRF", set(empire)-set(mitre), {"14.B.1"})
    steps = list(mitre)
    caldera = {}
    for i, line in enumerate((WORK/"caldera.yml").read_text().splitlines(), 1):
        if "#" in line:
            span = line.split("#")[1].strip().split(" - ")
            for key in steps[steps.index(span[0]):steps.index(span[-1])+1]:
                caldera[key] = (i, "rango" if len(span) > 1 else "directo")
    rows = []
    attack = AttackIds.desde_fichero()
    for step in [*steps, "14.B.1"]:
        case = "caldera" if int(step.split(".")[0]) <= 10 else "empire"
        m, e = mitre[step], empire[step]
        if case == "caldera":
            line, plan = caldera.get(step, ("", "sin_plan"))
            labels = set(m) if line else set()
        else:
            line, plan = "|".join(map(str, e.values())), "hoja" if m else "solo_hoja"
            labels = set(m) & set(e)
        rows.append(dict(case=case, step=step, mitre_rows="|".join(map(str, m.values())),
                         mitre="|".join(m), sheet="|".join(e), plan=plan, plan_line=line,
                         hosts="|".join(sorted(machines[step])),
                         parents="|".join(sorted({p for t in labels if (p := parent(attack, t))}))))
    return rows


def filename(path):
    return path.lower().split("\\")[-1]


def validate(anchor, e):
    """Comprobar el registro etiquetado sin usar ninguna salida de Zenit."""
    check("equipo", e["Hostname"].split(".")[0].lower(), anchor["host"])
    check("hora", e["@timestamp"][:19], DATES[case_for(anchor["step"])]+"T"+anchor["utc"])
    eid, signal = int(anchor["eid"]), anchor["signal"]
    check("evento", e["EventID"], eid)
    channels = {1: SYSMON_CHANNEL, 3: SYSMON_CHANNEL, 11: SYSMON_CHANNEL, 7045: "system",
                4103: "microsoft-windows-powershell/operational"}
    check("canal", e["Channel"], channels.get(eid, SECURITY_CHANNEL))
    if eid in (1, 3, 11):
        check("imagen o fichero", filename(e["TargetFilename" if eid == 11 else "Image"]), signal)
        if eid == 1:
            check("padre", filename(e["ParentImage"]), anchor["parent"])
        value = e.get("CommandLine", "")
    elif eid == 4103:
        value = e["Payload"].lower()
        check("invocación", f"commandinvocation({signal})" in value, True)
    elif eid == 4624:
        check("tipo", str(e["LogonType"]), "10")
        value = ""
    else:
        value = e.get("RelativeTargetName", "")
    for term in filter(None, anchor["terms"].split("|")):
        check(f"evidencia {anchor['step']} línea {anchor['line']}", term in value.lower(), True)


def case_for(step):
    return "caldera" if int(step.split(".")[0]) <= 10 else "empire"


def pair(a, b):
    """Un segundo sensor de la misma creación, sin ensanchar la ventana por técnica."""
    return (b["Channel"] == SECURITY_CHANNEL and b["EventID"] == 4688
            and a["Hostname"].lower() == b["Hostname"].lower()
            and int(a["ProcessId"]) == int(str(b["NewProcessId"]), 0)
            and a["Image"].lower() == b["NewProcessName"].lower()
            and abs(event_time(a)[0]-event_time(b)[0]) <= 2000)


def reference(case, rows):
    anchors = [a for a in read_csv(CODE/"anchors.csv") if case_for(a["step"]) == case]
    selected = {int(a["line"]): a for a in anchors}
    check("anclas distintas", len(selected), len(anchors))
    records = {}
    def scan():
        for i, e in events(case):
            if i in selected or e["EventID"] == 4688:
                records[i] = e.copy()
            yield i, e

    stats = profile(case, scan())
    steps = {r["step"]: r for r in rows if r["case"] == case}
    proofs = []
    for line, anchor in selected.items():
        e, step = records[line], anchor["step"]
        validate(anchor, e)
        rule = steps[step]
        if rule["plan"] in ("sin_plan", "solo_hoja"):
            raise ValueError(step)
        if case == "empire":
            check(step, anchor["host"] in rule["hosts"].split("|"), True)
        linked = [i for i, b in records.items() if pair(e, b)] if e["EventID"] == 1 else []
        if len(linked) > 1:
            raise ValueError(f"Vínculo ambiguo {step}")
        for i in [line, *linked]:
            b = records[i]
            proofs.append(dict(case=case, step=step, anchor=line, line=i, host=b["Hostname"],
                               eid=b["EventID"], channel=b["Channel"], record=b["RecordNumber"],
                               utc=utc(event_time(b)[0])))
    check("líneas sin reutilizar", len({p["line"] for p in proofs}), len(proofs))
    return stats, proofs


def audit():
    for repo, rev in (("Security-Datasets", OTRF), ("sigma", SIGMA)):
        prefix = ["git", "-C", "data/"+repo]
        check(repo, sp.check_output(prefix+["rev-parse", "HEAD"], text=True).strip(), rev)
    check("cambios en reglas", sp.check_output(["git", "-C", "data/sigma", "status", "--porcelain",
                                               "--", "rules/windows"]), b"")
    paths = sorted(Path("data/sigma/rules/windows").rglob("*.yml"))
    specific = [str(p) for p in paths if SPECIFIC.search(p.read_text())]
    check("reglas específicas", specific, [])
    files = [Path(PAQUETE), CODE/"anchors.csv", CODE/"adapter.py", CODE/"reference.py",
             Path("docs/f7-apt3-metodo.md"), Path("pipeline/jobs/detect_job.py"), Path("eval/check_apt3.py"),
             Path("detection/pipelines/ocsf-tfg.yml"), Path("scoring/cargar_alertas.py"),
             Path("scoring/ataque_normal.py"), Path("scoring/filas_windows.py")]
    for pattern in ("detection/*.py", "pipeline/normalize/*.py", "infra/flink/jobs/v2/*.sql"):
        files.extend(Path(".").glob(pattern))
    return dict(sigma=SIGMA, otrf=OTRF, specific=specific, windows_files=len(paths),
                files={str(f): sha(f) for f in files})


def build(download=False, verify=False):
    verify_sources(download)
    rows = inventory()
    info, proofs = audit(), []
    for case, name in CASES.items():
        archive = inspect_archive(FOLDER/name, *ARCHIVES[name])
        stats, found = reference(case, rows)
        check(case, stats["lines"], archive["lines"])
        info[case] = dict(stats, archive=archive)
        proofs.extend(found)
        print(case, stats["normalized"], len(found), len({p["step"] for p in found}), flush=True)
    for name, raw in [("planes.csv", table(rows)), ("evidencias.csv", table(proofs))]:
        emit(OUT/name, raw, verify)
        info[name] = sha(OUT/name)
    emit(OUT/"referencia.json", content(info), verify)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    build(args.download, args.check)
