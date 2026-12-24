"""F7, consolidación reproducible. Solo SELECT sobre resultados existentes de ClickHouse."""
import argparse
import csv
import hashlib
import io
import json
import os
import platform
import subprocess
import sys
from collections import Counter, defaultdict
from datetime import datetime, timezone
from importlib.metadata import version as package_version
from pathlib import Path
from statistics import mean

import clickhouse_connect

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from eval.metrics import (DRAWS, PATTERNS, SEED, alert_changes, check, classify, cohort, comiset,
                          index, paired_difference, per_capture)
from graph.inventory.extraer import ESCENARIOS
from scoring import evaluar

OUT = ROOT / "eval/resultados/consolidacion.json"
TRUTH = Path("detection/evaluation/verdad_datasets.csv")
REVIEWS = Path("detection/evaluation/revision_campanas_v2.csv")


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, allow_nan=False).encode()).hexdigest()


class Sources:
    """Huellas de entradas, incluidas las lecturas ordenadas de la base."""
    def __init__(self):
        self.hashes = {}

    def read(self, path):
        data = Path(path).read_bytes()
        self.hashes[str(path)] = hashlib.sha256(data).hexdigest()
        return data

    def json(self, path):
        return json.loads(self.read(path))

    def csv(self, path):
        return list(csv.DictReader(io.StringIO(self.read(path).decode("utf-8"))))

    def query(self, client, key, sql):
        rows = list(client.query(sql).named_results())
        self.hashes["tfg/" + key] = digest(rows)
        return rows


def population(sources, client):
    records = index(sources.csv(TRUTH), "dataset_id")
    stored = sources.query(client, "verdad_datasets", """
        SELECT dataset_id, origen, verdad, tecnicas, p1_esperado, p2_esperado, p3_esperado
        FROM tfg.verdad_datasets FINAL ORDER BY dataset_id""")
    check("Número de fichas", len(stored), len(records))
    check("IDs de la verdad", set(records), {row["dataset_id"] for row in stored})
    for row in stored:
        ds = row["dataset_id"]
        for key in row:
            check(f"Verdad {ds}/{key}", str(row[key]), records[ds][key])
    groups = {ds: row["origen"] for ds, row in records.items()}
    truth = {ds: {p for p in PATTERNS if row[p.lower() + "_esperado"] == "1"} for ds, row in records.items()}
    common = {ds: v for ds, v in truth.items() if groups[ds] in ("corpus", "atomico")}
    check("F3", len(common), 110)
    check("Fichas completas", sum(records[ds]["verdad"] == "completa" for ds in common), 104)
    return truth, common, groups


def read_version(sources, client, version, truth):
    suffix = "_v2" if version == "v2" else ""
    clause = "" if suffix else """WHERE dataset_id IN
        (SELECT dataset_id FROM tfg.verdad_datasets FINAL WHERE origen IN ('corpus','atomico'))"""
    alerts = sources.query(client, "alerts" + suffix, f"""
        SELECT dataset_id, alert_id, device_hostname, rule_id, rule_title, rule_level
        FROM tfg.alerts{suffix} FINAL {clause} ORDER BY dataset_id, alert_id""")
    campaigns = sources.query(client, "campaigns" + suffix, f"""
        SELECT dataset_id, campaign_id, pattern_id, severity_id, confidence_score, devices, tactic_names,
               arraySort(related_event_uids) AS related_event_uids
        FROM tfg.campaigns{suffix} FINAL {clause} ORDER BY campaign_id""")
    ids = defaultdict(set)
    for a in alerts:
        ds = a["dataset_id"]
        if ds not in truth or a["alert_id"] in ids[ds]:
            raise ValueError(f"Alerta duplicada o sin ficha en {ds}")
        ids[ds].add(a["alert_id"])
    if suffix:
        rows = sources.csv(REVIEWS)
        reviews = index([dict(r, pattern_id=r["patron"], category=r["categoria"]) for r in rows], "campaign_id")
        uncertain = {uid for uid, row in reviews.items() if row["dudosa"] == "1"}
        check("Dudosas", len(uncertain), 3)
        check("Pendientes", sum(r["fuente"] == "revision 19-12-2026" for r in rows), 7)
        check("Revisión v2", len(rows), 27)
    else:
        reviews = index(sources.csv("eval/revision_v1.csv"), "campaign_id")
        # La fila 13 ya era dudosa en la revisión original y también en v2.
        uncertain = {uid for uid, row in reviews.items() if row["source"] == "13"}
        check("Dudosa de F3", len(uncertain), 1)
    labels = classify(campaigns, truth, reviews)
    return alerts, ids, campaigns, labels, uncertain


def historical(sources, campaigns, labels):
    """Recalcula lo barato y lee los modelos ya entrenados, sin volver a entrenar."""
    ml1 = {r["estrategia"][0]: r for r in sources.json("ml/anomaly/resultados.json")["resultados"]}
    check("P5 histórico", (ml1["C"]["muestras"], ml1["C"]["auc_roc"], ml1["E"]["auc_roc"]), (28, .995, .941))
    ml2 = {"union": sources.json("data/ml2/cv_aug/resultado.json")["tabla"]["union B"],
           "dictionary": sources.json("data/ml2/cv/resultado.json")["tabla"]["diccionario"]}
    check("P6", [round(v[k], 3) for v in ml2.values() for k in ("f1_frase", "f1_informe")],
          [.518, .700, .249, .479])
    ml3 = sources.json("data/ml3/resultados.json")
    table = ml3["tabla"]
    check("P8", (ml3["entidades_evaluadas"], round(table["knn_entidades"]["mrr"], 3),
                 round(table["popularidad"]["mrr"], 3)), (202, .691, .610))

    graph = {}
    scenarios = {cfg["dataset_id"]: name for name, cfg in ESCENARIOS.items()}
    for ds, scenario in scenarios.items():
        expected = {c["campaign_id"] for c in campaigns if c["dataset_id"] == ds}
        graph[scenario] = {}
        for layer in ("inventario", "sintetica"):
            sources.read(f"data/graph/{layer}-{scenario}.json")
        for version in ("v1", "v2"):
            result = sources.json(f"data/graph/derivada-{scenario}-{version}.json")
            check("Capa Datalog", (result["escenario"], result["reglas"]), (scenario, version))
            linked = index(result["campanas"], "campana")
            check(f"Campañas de {scenario}", set(linked), expected)
            explained = [k for k in linked if linked[k]["explicada"]]
            graph[scenario][version] = {"total": len(linked), "explained": len(explained),
                                        "explained_wrong": sum(labels[k] != "V" for k in explained)}
    check("P7", [(graph[s][v]["explained"], graph[s][v]["total"])
                 for s in sorted(graph) for v in ("v1", "v2")], [(4, 4), (4, 4), (3, 6), (6, 6)])

    sources.read("eval/portal/attack-catalogo-v19.json")
    reproduced = evaluar.evaluar(campaigns, scenarios)
    saved = sources.json("scoring/resultados.json")
    for key in ("campanas", "reales", "falsas", "dudosas", "validacion", "con_dudosas_cambiadas", "por_patron"):
        check(f"P9/{key}", reproduced[key], saved[key])
    external = sources.json("scoring/ataque_normal.json")["escenarios"]
    check("Escenarios AIT", len(external), 7)
    auc = {k: round(mean(s["equipo"]["auc"][k]["ajustada"] for s in external.values()), 6)
           for k in ("variedad", "severidad")}
    check("P9 AIT", [round(x, 2) for x in auc.values()], [.92, .61])
    return {"P5_agreement_with_sigma_only": {k: ml1[k] for k in ("C", "E")},
            "P6_saved_cv": ml2, "P7_graph": graph, "P8_saved": table,
            "P9_campaigns": reproduced["validacion"]["ordenes"],
            "P9_flipped": reproduced["con_dudosas_cambiadas"], "P9_ait_alerts_retrospective": auc}


def consolidate(sources, client):
    truth, common, groups = population(sources, client)
    _, old_ids, old_rows, old_labels, old_uncertain = read_version(sources, client, "v1", common)
    alerts, ids, campaigns, labels, uncertain = read_version(sources, client, "v2", truth)
    old = cohort(common, old_ids, old_rows, old_labels, old_uncertain)
    shared = [c for c in campaigns if c["dataset_id"] in common]
    same = cohort(common, ids, shared, labels, uncertain)
    difference = paired_difference(per_capture(common, old_ids, old_rows, old_labels, old_uncertain, PATTERNS),
                                   per_capture(common, ids, shared, labels, uncertain, PATTERNS))
    full = cohort(truth, ids, campaigns, labels, uncertain)
    for k, v in {"alerts": 2740, "evidence": 390, "campaigns": 55, "V": 36, "M": 12, "R": 7}.items():
        check("F3 v1/" + k, old["total"]["counts"][k], v)
    for k, v in {"alerts": 6927, "evidence": 609, "campaigns": 69, "V": 53, "M": 11, "R": 5}.items():
        check("v2/" + k, full["total"]["counts"][k], v)
    exposure = sources.query(client, "comiset_v2", """
        SELECT dataset_id, device_hostname, dateDiff('millisecond', min(time), max(time)) AS ms
        FROM tfg.events WHERE dataset_id LIKE 'COMISET-REAL-v2-%' AND dataset_id IN
          (SELECT dataset_id FROM tfg.verdad_datasets FINAL WHERE origen = 'fa_benigno')
        GROUP BY dataset_id, device_hostname ORDER BY dataset_id, device_hostname""")
    normal = {ds for ds in groups if ds.startswith("COMISET-REAL-v2-") and groups[ds] == "fa_benigno"}
    noise = comiset(exposure, alerts, campaigns, normal)
    n = noise["counts"]
    check("P3", (noise["fragments"], noise["groups"], round(n["hours"], 1), n["alerts"], noise["rules"],
                 n["high"], n["campaigns"]), (106, 15, 50.6, 48, 7, 3, 0))
    return {"datasets_by_origin": dict(Counter(groups.values())),
            "P1_P2": {"F3_v1": old, "F3_v2": same, "all_v2": full},
            "F3_paired_v2_minus_v1": difference,
            "F3_exploratory_alert_changes": alert_changes(common, old_ids, alerts, shared),
            "P3_volume_not_false_positives": noise, **historical(sources, campaigns, labels)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Comparar con la consolidación guardada sin escribir")
    args = parser.parse_args()
    os.chdir(ROOT)
    sources = Sources()
    with clickhouse_connect.get_client(host=os.getenv("CH_HOST", "localhost"), port=int(os.getenv("CH_PORT", "8123")),
                                       username=os.getenv("CH_USER", "tfg"), password=os.getenv("CH_PASSWORD", "tfg"),
                                       database="tfg", settings={"readonly": 1}) as client:
        results = consolidate(sources, client)
    for path in ("docs/evaluation-protocol.md", "graph/inventory/extraer.py", "eval/metrics.py", "eval/run_evaluation.py", "scoring/evaluar.py",
                 "scoring/score.py", "scoring/factors.py"):
        sources.read(path)
    stable = {"results": results, "sha256": sources.hashes, "seed": SEED, "draws": DRAWS}
    fingerprint = digest(stable)
    if args.check:
        previous = json.loads(OUT.read_text())
        for field in ("sha256", "results"):
            for key, value in stable[field].items():
                if previous[field].get(key) != value:
                    raise ValueError(f"Ha cambiado {field}/{key}")
        check("Contenido guardado", digest({k: previous[k] for k in stable}), previous["fingerprint"])
        check("Consolidación", fingerprint, previous["fingerprint"])
    else:
        document = {"stage": "F7-consolidation", "generated_utc": datetime.now(timezone.utc).isoformat(),
                    "base_commit": subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip(),
                    "platform": platform.platform(), "python": platform.python_version(),
                    "packages": {k: package_version(k) for k in ("numpy", "scipy", "clickhouse-connect")},
                    "fingerprint": fingerprint, **stable}
        OUT.parent.mkdir(exist_ok=True)
        tmp = OUT.with_suffix(".tmp")
        tmp.write_text(json.dumps(document, indent=2, ensure_ascii=False, allow_nan=False) + "\n", encoding="utf-8")
        tmp.replace(OUT)
    print("Verificado" if args.check else "Guardado", OUT.relative_to(ROOT), fingerprint)
    for name, data in results["P1_P2"].items():
        print(name, data["total"]["counts"])
    print("COMISET", results["P3_volume_not_false_positives"]["counts"])


if __name__ == "__main__":
    main()
