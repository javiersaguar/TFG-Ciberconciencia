"""Materializa el grafo D1 con Dagster y publica las tablas del portal."""
import csv
import json
from pathlib import Path
from datetime import datetime, timezone

import dagster as dg
from neo4j import GraphDatabase


from demo.report import SCENARIO, require
from detection import cargar_reglas as rules
from graph.pipeline import conexiones
from orchestration import definitions as assets
from scoring import cargar, cargar_alertas, score
from tasks.common import warehouse


def load_techniques(campaigns):
    # Las relaciones EVIDENCES necesitan destinos reales del catálogo del portal.
    catalog = json.loads(Path("eval/portal/attack-catalogo-v19.json").read_text())
    ids = sorted({uid for campaign in campaigns for uid in campaign["technique_ids"]})
    rows = [{"uid": uid, "name": catalog["tecnicas"][uid]["nombre"]} for uid in ids]
    graph = conexiones()["neo4j"]
    with GraphDatabase.driver(graph["uri"], auth=(graph["user"], graph["password"])) as driver:
        driver.execute_query("""
            UNWIND $rows AS row
            MERGE (t:Technique {external_id: row.uid})
            SET t.name = row.name, t.catalog_version = $version
        """, rows=rows, version=catalog["procedencia"]["version_attack"])


def main():
    client = warehouse()
    campaigns, scenarios = score.leer_campanas(client)
    require(len(campaigns) == 4 and all(scenarios[c["dataset_id"]] == SCENARIO for c in campaigns),
            "Faltan campañas del día 1 o hay capturas ajenas")
    load_techniques(campaigns)
    result = dg.materialize([assets.inventario, assets.capa_sintetica, assets.hechos,
                             assets.rutas, assets.situacion], partition_key=SCENARIO)
    require(result.success, "Falló la materialización de Dagster")
    # puntuar_todas abre los ficheros de cada escenario que se le pasa.
    dataset = campaigns[0]["dataset_id"]
    pairs = score.puntuar_todas(campaigns, {dataset: SCENARIO})
    now = datetime.now(timezone.utc)
    now = now.replace(microsecond=now.microsecond // 1000 * 1000)
    client.insert("tfg.incidents", [cargar.fila(c, i, now) for c, i in pairs], column_names=cargar.COLUMNAS)
    print(cargar_alertas.cargar(client))
    with open("detection/evaluation/verdad_datasets.csv", encoding="utf-8") as src:
        row, = [r for r in csv.reader(src) if r[0] == dataset]
        client.insert("tfg.verdad_datasets", [row[:6] + list(map(int, row[6:]))])
    revision = (rules.SIGMA / ".revision").read_text().strip()
    catalog = rules.leer([rules.BASE / d for d in rules.DEFAULT_RULE_DIRS], revision, now)
    print("Reglas del portal", rules.cargar(client, catalog))


if __name__ == "__main__":
    main()
