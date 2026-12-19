"""Agrupa las alertas en filas, calcula su variedad y las deja en tfg.alert_rows para la lista de alertas (F6.3).

Una fila son las alertas de la misma regla en el mismo equipo, sin huecos de más de una hora, y toma la mayor variedad
de sus alertas. La definición es la de scoring/protocolo-filas-windows.md y usa su mismo código.

Idempotente: repetir la carga sobrescribe cada fila por su identificador y borra las que ya no existen. Crea la tabla
si falta, con la definición de infra/clickhouse/init/06_alert_rows.sql.

Uso (desde la raíz del repo, con ClickHouse levantado):
  .venv/bin/python -m scoring.cargar_alertas
"""
import collections
import hashlib
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np

from graph.pipeline import CAMPANAS, conexiones
from scoring.ataque_normal import MEDIA_HORA, variedad
from scoring.filas_windows import episodios

ESQUEMA = Path("infra/clickhouse/init/06_alert_rows.sql")
COLUMNAS = ["row_id", "dataset_id", "device_hostname", "rule_id", "rule_title", "rule_level", "severity_id", "variety",
            "peak_at", "nearby_rules", "alert_count", "first_seen", "last_seen", "technique_ids", "alert_ids",
            "incident_ids", "scored_at"]
SEVERIDAD = {"informational": 1, "low": 2, "medium": 3, "high": 4, "critical": 5}
EPOCA = datetime(1970, 1, 1, tzinfo=timezone.utc)


def fecha(milisegundos):
    return EPOCA + timedelta(milliseconds=int(milisegundos))


def cercanas(i, t, del_equipo, regla, titulo):
    """Títulos de las otras reglas que suman variedad a la alerta `i`, de más a menos cercana."""
    distancia = {}
    for j in del_equipo:
        d = abs(t[j] - t[i])
        if regla[j] != regla[i] and d < MEDIA_HORA:
            distancia[regla[j]] = min(distancia.get(regla[j], (np.inf, "")), (d, titulo[j]))
    return [nombre for _, nombre in sorted(distancia.values())]


def construir(alertas, incidentes, ahora):
    """Las filas de la tabla, como diccionarios.

    alertas: diccionarios con alert_id, dataset_id, device_hostname, ms (época), rule_id, rule_title, rule_level y
    technique_ids. incidentes: {alert_id: {incident_id}}.
    """
    if not alertas:
        return []
    ms = np.array([a["ms"] for a in alertas], dtype=np.int64)
    t = ms / 1000
    claves = [(a["dataset_id"], a["device_hostname"]) for a in alertas]
    numero = {k: n for n, k in enumerate(sorted(set(claves)))}      # cada captura es un entorno distinto
    equipo = np.array([numero[k] for k in claves])
    regla, titulo = np.array([a["rule_id"] for a in alertas]), [a["rule_title"] for a in alertas]
    v, k = variedad(t, equipo, regla), episodios(t, equipo, regla)

    de_equipo, de_fila = collections.defaultdict(list), collections.defaultdict(list)
    for i in np.argsort(ms, kind="stable"):
        de_equipo[equipo[i]].append(i)
        de_fila[k[i]].append(i)
    filas = []
    for indices in de_fila.values():
        primera, pico = alertas[indices[0]], max(indices, key=lambda i: v[i])     # con empate, la más antigua
        inicio, ids = ms[indices[0]], [alertas[i]["alert_id"] for i in indices]
        firma = "|".join([primera["dataset_id"], primera["device_hostname"], primera["rule_id"], str(inicio)])
        filas.append({
            "row_id": hashlib.md5(firma.encode()).hexdigest(),
            **{c: primera[c] for c in ("dataset_id", "device_hostname", "rule_id", "rule_title", "rule_level")},
            "severity_id": SEVERIDAD[primera["rule_level"]], "variety": float(v[pico]), "peak_at": fecha(ms[pico]),
            "nearby_rules": cercanas(pico, t, de_equipo[equipo[pico]], regla, titulo),
            "alert_count": len(indices), "first_seen": fecha(inicio), "last_seen": fecha(ms[indices[-1]]),
            "technique_ids": sorted({x for i in indices for x in alertas[i]["technique_ids"]}), "alert_ids": ids,
            "incident_ids": sorted(set().union(*(incidentes.get(x, ()) for x in ids))), "scored_at": ahora})
    return filas


def leer(cliente):
    r = cliente.query("SELECT alert_id, dataset_id, device_hostname, toUnixTimestamp64Milli(time) AS ms, rule_id, rule_title, "
                      f"rule_level, technique_ids FROM tfg.alerts_{CAMPANAS} FINAL ORDER BY ms, alert_id")
    alertas = [dict(zip(r.column_names, f)) for f in r.result_rows]
    incidentes = collections.defaultdict(set)
    for campana, evidencias in cliente.query(
            f"SELECT campaign_id, related_event_uids FROM tfg.campaigns_{CAMPANAS} FINAL").result_rows:
        for uid in evidencias:
            incidentes[uid].add(campana)
    return alertas, incidentes


def cargar(cliente):
    alertas, incidentes = leer(cliente)
    if not alertas:
        raise SystemExit("No hay alertas: no se toca tfg.alert_rows")
    ahora = datetime.now(timezone.utc)
    ahora = ahora.replace(microsecond=ahora.microsecond // 1000 * 1000)     # la tabla guarda milisegundos
    filas = construir(alertas, incidentes, ahora)
    cliente.command(ESQUEMA.read_text(encoding="utf-8").strip().rstrip(";"))
    cliente.insert("tfg.alert_rows", [[f[c] for c in COLUMNAS] for f in filas], column_names=COLUMNAS)
    # Las vigentes acaban de escribirse: todo lo anterior es una versión vieja o una fila que ya no existe.
    cuenta = lambda: cliente.query("SELECT count() FROM tfg.alert_rows FINAL").result_rows[0][0]
    antes = cuenta()
    cliente.command("DELETE FROM tfg.alert_rows WHERE scored_at < fromUnixTimestamp64Milli({ahora:Int64})",
                    parameters={"ahora": round(ahora.timestamp() * 1000)})
    return {"alertas": len(alertas), "filas": cuenta(), "obsoletas": antes - cuenta(),
            "con_incidente": sum(bool(f["incident_ids"]) for f in filas)}


def main():
    import clickhouse_connect
    cliente = clickhouse_connect.get_client(**conexiones()["clickhouse"], username="tfg", password="tfg", database="tfg")
    r = cargar(cliente)
    print(f"tfg.alert_rows: {r['alertas']} alertas en {r['filas']} filas ({r['con_incidente']} de algún incidente). "
          f"Obsoletas borradas: {r['obsoletas']}.")


if __name__ == "__main__":
    main()
