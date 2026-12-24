"""Contraste técnico con las fichas minimizadas. No sustituye a los revisores."""
import argparse
import json
from collections import Counter
from pathlib import Path

from eval.evidence import collect
from eval.metrics import check, index
from eval.review import blind
from eval.run_evaluation import Sources, digest, population, read_version
from eval.substeps import connect

RESULT = Path("eval/resultados/revision-tecnica.json")


def audit(client, records):
    sources = Sources()
    findings = index(sources.csv("eval/revision_tecnica.csv"), "evidence")
    truth, _, _ = population(sources, client)
    _, _, _, historical, _ = read_version(sources, client, "v2", truth)
    groups, cross, counts, frequency = Counter(), Counter(), Counter(), Counter()
    for case, events in records:
        masked = blind(case, events, "")
        del masked["code"]
        h = digest(masked)
        frequency[h] += 1
        finding = findings[h]["finding"]
        pattern = case["pattern"]
        counts["cases"] += 1
        counts["references"] += case["refs"]
        counts["missing"] += len(case["missing"])
        counts["cases_with_missing"] += int(bool(case["missing"]))
        counts["records"] += len(events)
        counts["context"] += len(masked["events"])-len(events)
        if pattern:
            label = historical[case["id"]]
            status = "duda" if finding == "duda" else "compatible" if finding == pattern else "otro"
            cross[label+"/"+status] += 1
        else:
            groups[finding] += 1
    check("fichas revisadas", set(frequency), set(findings))
    for path in ("eval/technical.py", "eval/evidence.py", "eval/review.py", "eval/review.html"):
        sources.read(path)
    return dict(counts=counts, distinct=len(frequency), observations=frequency,
                campaigns=cross, singles=groups, sha256=sources.hashes)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    with connect() as client:
        result = audit(client, collect(client))
    data = (json.dumps(result, indent=2, sort_keys=True)+"\n").encode()
    if args.check:
        check("revisión técnica", RESULT.read_bytes() == data, True)
    else:
        RESULT.write_bytes(data)
    print(result["counts"], result["campaigns"], result["singles"], digest(result))


if __name__ == "__main__":
    main()
