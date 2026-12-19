"""Comprueba que está todo lo que necesita F6 antes de empezar. Solo lee: no modifica nada.

Mira las dependencias de .venv, los ficheros del grafo, las campañas en ClickHouse y el grafo en Neo4j, y
que las campañas de APT29 sean las mismas en los dos almacenes. Sale con 1 si falta algo.

Las conexiones son las de graph.pipeline (NEO4J_URI, NEO4J_USER, NEO4J_PASSWORD, CH_HOST, CH_PORT).

Uso (desde la raiz del repo):
  .venv/bin/python -m scoring.comprobar
"""
import argparse
import importlib.util
import sys
from pathlib import Path

from graph.inventory.extraer import ESCENARIOS
from graph.pipeline import CAMPANAS, DATOS, REGLAS, conexiones

DEPENDENCIAS = ["fastapi", "uvicorn", "pydantic", "neo4j", "clickhouse_connect", "pytest", "httpx"]
ESPERA_S = 5


def ficheros_esperados():
    nombres = [f"{capa}-{e}.json" for e in sorted(ESCENARIOS) for capa in ("inventario", "sintetica", "analitica")]
    nombres += [f"derivada-{e}-{REGLAS}.json" for e in sorted(ESCENARIOS)]
    return [DATOS / n for n in nombres] + [Path("eval/portal/attack-catalogo-v19.json")]


def campanas_clickhouse():
    """{escenario: {campaign_id}} y el total de campañas de la versión en uso."""
    import clickhouse_connect
    cliente = clickhouse_connect.get_client(**conexiones()["clickhouse"], username="tfg", password="tfg",
                                            database="tfg", connect_timeout=ESPERA_S)
    filas = cliente.query(f"SELECT dataset_id, campaign_id FROM tfg.campaigns_{CAMPANAS} FINAL").result_rows
    return {e: {c for ds, c in filas if ds == cfg["dataset_id"]} for e, cfg in ESCENARIOS.items()}, len(filas)


def estado_neo4j():
    """{escenario: ({campaign_id}, rutas)} y la versión de GDS."""
    from neo4j import GraphDatabase
    n = conexiones()["neo4j"]
    with GraphDatabase.driver(n["uri"], auth=(n["user"], n["password"]), connection_timeout=ESPERA_S,
                              connection_acquisition_timeout=ESPERA_S,
                              max_transaction_retry_time=ESPERA_S) as driver, driver.session() as s:
        gds = s.run("RETURN gds.version() AS v").single()["v"]
        estado = {}
        for e in ESCENARIOS:
            ids = {r["id"] for r in s.run("MATCH (c:Campaign {escenario: $e}) RETURN c.id AS id", e=e)}
            rutas = s.run("MATCH (p:AttackPath {escenario: $e}) RETURN count(p) AS n", e=e).single()["n"]
            estado[e] = (ids, rutas)
        return estado, gds


def comprobar():
    """Devuelve [(bien, mensaje)]."""
    r = []
    faltan = [d for d in DEPENDENCIAS if importlib.util.find_spec(d) is None]
    r.append((not faltan, "dependencias de .venv" + (f": faltan {', '.join(faltan)}" if faltan else "")))
    ausentes = [str(f) for f in ficheros_esperados() if not f.exists()]
    r.append((not ausentes, "ficheros del grafo y catálogo ATT&CK" + (f": faltan {', '.join(ausentes)}" if ausentes else "")))

    ch = None
    try:
        ch, total = campanas_clickhouse()
        r.append((total > 0, f"ClickHouse: {total} campañas {CAMPANAS}"))
    except Exception as error:  # cualquier fallo de conexión o de consulta es «no está listo»
        r.append((False, f"ClickHouse no responde ({type(error).__name__}): levanta el perfil store"))
    try:
        neo, gds = estado_neo4j()
        r.append((True, f"Neo4j con GDS {gds}"))
        for e, (ids, rutas) in neo.items():
            r.append((bool(ids) and rutas > 0, f"{e}: {len(ids)} campañas y {rutas} rutas en el grafo"))
            if ch is not None:
                r.append((ids == ch[e], f"{e}: las mismas campañas en ClickHouse y en Neo4j"))
    except Exception as error:
        r.append((False, f"Neo4j no responde ({type(error).__name__}): ./scripts/up.sh graph"))
    return r


def main():
    argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter).parse_args()
    resultados = comprobar()
    for bien, mensaje in resultados:
        print(f"{'OK   ' if bien else 'FALTA'} {mensaje}")
    sys.exit(0 if all(bien for bien, _ in resultados) else 1)


if __name__ == "__main__":
    main()
