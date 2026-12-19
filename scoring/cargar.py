"""Puntúa todas las campañas y deja el resultado en tfg.incidents (F6.1).

Idempotente: repetir la carga sobrescribe cada incidente por su identificador, y borra los de campañas que ya no
existen. Crea la tabla si falta, con la definición de infra/clickhouse/init/05_incidents.sql.

Uso (desde la raíz del repo, con ClickHouse levantado):
  .venv/bin/python -m scoring.cargar
"""
import json
from datetime import datetime, timezone
from pathlib import Path

from scoring import score

ESQUEMA = Path("infra/clickhouse/init/05_incidents.sql")
COLUMNAS = ["incident_id", "attack_group", "score", "coverage", "rank", "factors", "missing_reasons", "narrative",
            "weights_version", "pattern_id", "dataset_id", "title", "first_seen", "last_seen", "severity_id",
            "confidence_score", "devices", "technique_ids", "tactic_names", "stages", "evidence_count", "scored_at"]


def utc(fecha):
    """ClickHouse devuelve las fechas en UTC y sin zona; al insertarlas así, el cliente las tomaría por hora local."""
    return fecha.replace(tzinfo=timezone.utc) if fecha.tzinfo is None else fecha


def fila(campana, incidente, ahora):
    de_campana = {k: campana[k] for k in ("pattern_id", "dataset_id", "title", "first_seen", "last_seen", "severity_id",
                                          "confidence_score", "devices", "technique_ids", "tactic_names", "stages")}
    valores = incidente | de_campana | {
        "first_seen": utc(campana["first_seen"]), "last_seen": utc(campana["last_seen"]),
        "attack_group": incidente["attack_group"] or "", "evidence_count": campana["related_events_count"], "scored_at": ahora,
        "factors": json.dumps(incidente["factors"], ensure_ascii=False),
        "missing_reasons": json.dumps(incidente["missing_reasons"], ensure_ascii=False)}
    return [valores[c] for c in COLUMNAS]


def cargar(cliente):
    campanas, escenarios = score.leer_campanas(cliente)
    if not campanas:
        raise SystemExit("No hay campañas: no se toca tfg.incidents")
    pares = score.puntuar_todas(campanas, escenarios)
    cliente.command(ESQUEMA.read_text(encoding="utf-8").strip().rstrip(";"))
    ahora = datetime.now(timezone.utc)
    cliente.insert("tfg.incidents", [fila(c, i, ahora) for c, i in pares], column_names=COLUMNAS)
    ids = [i["incident_id"] for _, i in pares]
    obsoletos = cliente.query("SELECT count() FROM tfg.incidents FINAL WHERE incident_id NOT IN {ids:Array(String)}",
                              parameters={"ids": ids}).result_rows[0][0]
    if obsoletos:
        cliente.command("DELETE FROM tfg.incidents WHERE incident_id NOT IN {ids:Array(String)}", parameters={"ids": ids})
    total = cliente.query("SELECT count() FROM tfg.incidents FINAL").result_rows[0][0]
    return {"incidentes": total, "obsoletos": obsoletos,
            "con_grafo": sum(i["attack_group"] is not None for _, i in pares), "pesos": score.VERSION}


def main():
    import clickhouse_connect
    from graph.pipeline import conexiones
    cliente = clickhouse_connect.get_client(**conexiones()["clickhouse"], username="tfg", password="tfg", database="tfg")
    r = cargar(cliente)
    print(f"tfg.incidents: {r['incidentes']} incidentes ({r['con_grafo']} con grafo), pesos {r['pesos']}. "
          f"Obsoletos borrados: {r['obsoletos']}.")


if __name__ == "__main__":
    main()
