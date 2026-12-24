"""Prepara los expedientes ciegos o compara valoraciones independientes ya cerradas."""
import argparse
import hashlib
import json
import random
import secrets
from collections import Counter
from pathlib import Path

from eval.apt29_reference import WORK
from eval.evidence import collect, describe
from eval.metrics import PATTERNS, check, index
from eval.run_evaluation import digest
from eval.substeps import connect

FOLDER = WORK / "revision-01"
OPTIONS = ("legitima", "bloqueada", "maliciosa", "error", "indeterminada")


def blind(case, events, uid):
    aliases = {}

    def alias(kind, value):
        group = aliases.setdefault(kind, {})
        return group.setdefault(value, kind+" "+str(len(group)+1))

    timeline = []
    start = min(e["time"] for e in events.values())
    for _, e in sorted(events.items(), key=lambda pair: (pair[1]["time"], pair[0])):
        channel = e["tfg"]["source_channel"]
        source = "Sysmon" if "sysmon" in channel else "PowerShell" if "powershell" in channel else "Windows"
        timeline.append([e["time"]-start, alias("equipo", e["device"]["hostname"]),
                         source+" "+str(int(e["tfg"]["source_event_id"])), describe(e, alias)])
    seen = set(events)
    for e in case.get("context", []):
        key = hashlib.sha1(json.dumps(e, ensure_ascii=False).encode()).hexdigest()
        if key not in seen:
            timeline.append([e["time"]-start, alias("equipo", e["device"]["hostname"]),
                             "Contexto · Sysmon 3", describe(e, alias)])
            seen.add(key)
    timeline.sort(key=lambda row: row[0])
    return dict(code=uid, events=timeline, missing=len(case["missing"]), group=bool(case["pattern"]))


def prepare(records, folder):
    folder.mkdir(mode=0o700, parents=True, exist_ok=False)
    random.SystemRandom().shuffle(records)
    private, cases = {}, []
    for case, events in records:
        uid = secrets.token_hex(5)
        if uid in private:
            raise ValueError("Identificador duplicado")
        private[uid] = {k: v for k, v in case.items() if k != "context"}
        cases.append(blind(case, events, uid))
    fingerprint = digest(cases)
    payload = json.dumps(dict(batch=fingerprint, cases=cases), ensure_ascii=False).replace("<", "\\u003c")
    html = Path("eval/review.html").read_text().replace("/*DATA*/null", payload)
    (folder / "privado.json").write_text(json.dumps(dict(batch=fingerprint, key=private)))
    (folder / "Zenit-revision.html").write_text(html, encoding="utf-8")
    print("Expedientes", len(private), "eventos", sum(len(c["events"]) for c in cases),
          "referencias ausentes", sum(c["missing"] for c in cases), "lote", fingerprint)


def classify(pattern, response):
    if response["activity"] == "indeterminada":
        return "?"
    if response["activity"] not in ("maliciosa", "bloqueada"):
        return "R"
    return "V" if pattern in response["patterns"] else "M"


def read_answers(key, form):
    check("lote", form["batch"], key["batch"])
    rows = index(form["answers"], "code")
    check("casos", set(rows), set(key["key"]))
    for code, row in rows.items():
        pattern = key["key"][code]["pattern"]
        selected = row["patterns"]
        if (row["activity"] not in OPTIONS or not row["reason"].strip() or not isinstance(selected, list)
                or len(set(selected)) != len(selected) or set(selected) - set(PATTERNS)
                or (selected and (not pattern or row["activity"] not in ("maliciosa", "bloqueada")))):
            raise ValueError(f"Valoración no válida en {code}")
    return rows


def agreement(pairs):
    n = len(pairs)
    left, right = Counter(a for a, _ in pairs), Counter(b for _, b in pairs)
    same = sum(a == b for a, b in pairs)
    expected = sum(left[k] * right[k] for k in left)
    kappa = (same*n-expected)/(n*n-expected) if n*n != expected else None
    return dict(n=n, same=same, agreement=same/n if n else None, kappa=kappa,
                matrix=Counter(f"{a}/{b}" for a, b in pairs))


def compare(key, forms):
    groups = {"campaign": [], "single": []}
    for code, case in key["key"].items():
        groups["campaign" if case["pattern"] else "single"].append(code)
    results = {}
    for group, codes in groups.items():
        labels = [{k: classify(key["key"][k]["pattern"], form[k]) if group == "campaign"
                   else form[k]["activity"] for k in codes} for form in forms]
        counts = []
        for lab in labels:
            c = Counter(lab.values())
            yes, unknown = ("V", "?") if group == "campaign" else ("maliciosa", "indeterminada")
            counts.append(dict(counts=c, n=len(codes), lower=c[yes], upper=c[yes]+c[unknown]))
        results[group] = dict(reviews=counts)
        if len(labels) == 2:
            a, b = labels
            results[group]["comparison"] = agreement([(a[k], b[k]) for k in codes])
            results[group]["disagreements"] = [k for k in codes if a[k] != b[k]]
            if group == "campaign":
                results[group]["activity"] = agreement([(forms[0][k]["activity"], forms[1][k]["activity"]) for k in codes])
                results[group]["patterns"] = agreement([tuple("+".join(sorted(f[k]["patterns"])) or "-"
                                                              for f in forms) for k in codes])
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--folder", type=Path, default=FOLDER)
    parser.add_argument("--score", type=Path, nargs="+")
    args = parser.parse_args()
    if args.score:
        if len(args.score) > 2:
            parser.error("Se admiten una o dos revisiones")
        key = json.loads((args.folder / "privado.json").read_text())
        forms = [read_answers(key, json.loads(path.read_text())) for path in args.score]
        if len(forms) == 2:
            check("ficheros de revisión repetidos", forms[0] == forms[1], False)
        print(json.dumps(compare(key, forms), indent=2))
    else:
        if args.folder.exists():
            parser.error("El lote ya existe. Para conservar la clave, usa otra carpeta con --folder")
        with connect() as client:
            prepare(collect(client), args.folder)


if __name__ == "__main__":
    main()
