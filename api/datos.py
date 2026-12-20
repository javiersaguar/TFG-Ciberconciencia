"""Acceso de solo lectura a ClickHouse (incidentes y alertas) y a Neo4j (rutas de ataque)."""
import json
from datetime import timezone

from graph.pipeline import CAMPANAS, conexiones

ESPERA_S = 5
RESUMEN = ["incident_id", "attack_group", "score", "coverage", "rank", "pattern_id", "dataset_id", "title", "first_seen",
           "last_seen", "severity_id", "confidence_score", "devices", "technique_ids", "tactic_names", "stages", "evidence_count"]
DETALLE = RESUMEN + ["factors", "missing_reasons", "narrative", "weights_version", "scored_at"]
# De la fila de alertas solo salen las reglas más cercanas: en un equipo muy activo pueden ser decenas.
ALERTA = ["row_id", "dataset_id", "device_hostname", "rule_id", "rule_title", "rule_level", "severity_id", "variety", "peak_at",
          "arraySlice(nearby_rules, 1, 5) AS nearby_rules", "length(tfg.alert_rows.nearby_rules) AS nearby_total", "alert_count",
          "first_seen", "last_seen", "technique_ids", "incident_ids"]
ORDEN_ALERTAS = {"variety": "variety DESC, severity_id DESC", "severity": "severity_id DESC, variety DESC"}
RUTAS = """
MATCH (c:Campaign {id: $id})
OPTIONAL MATCH (p:AttackPath {escenario: c.escenario})
RETURN c.id AS campana, properties(p) AS ruta, CASE WHEN p IS NULL THEN false ELSE EXISTS { (p)-[:CONFIRMED_BY]->(c) } END AS confirma
"""


class SinServicio(RuntimeError):
    """La base de datos no responde."""


def _utc(fila):
    return {k: v.replace(tzinfo=timezone.utc) if hasattr(v, "tzinfo") and v.tzinfo is None else v for k, v in fila.items()}


def _incidente(fila):
    fila = _utc(fila) | {"attack_group": fila["attack_group"] or None}
    if "factors" in fila:
        motivos = json.loads(fila["missing_reasons"])
        fila |= {"factors": json.loads(fila["factors"]), "missing_reasons": motivos, "missing": list(motivos)}
    return fila


def ruta(props, confirma):
    """Una ruta del razonador para la API, sin los pasos triviales (ser administrador implica ser usuario)."""
    pasos = [{"rule": p["rule"], "conclusion": p["conclusion"], "detail": p["detail"], "basis": p["basis"],
              "confirmed": bool(p["confirmed"]), "confirmed_by": [c["ref"] for c in p["confirmed"]]}
             for p in json.loads(props["steps_json"]) if p["basis"] != "trivial"]
    return {"path_id": props["id"], "asset": props["asset"], "criticality": props["criticality"], "criteria": props["criteria"],
            "steps_total": props["steps"], "steps_confirmed": props["confirmed_steps"], "uses_synthetic": props["uses_synthetic"],
            "confirmed_by_incident": confirma, "hosts": props["hosts"], "steps": pasos}


class Almacen:
    """Abre las conexiones al primer uso, para que la API arranque aunque falte un servicio."""

    def __init__(self):
        self._ch = self._neo = None

    def _consulta(self, sql, **parametros):
        try:
            if self._ch is None:
                import clickhouse_connect
                # Sin sesión: FastAPI atiende en varios hilos y una sesión no admite consultas simultáneas.
                self._ch = clickhouse_connect.get_client(
                    **conexiones()["clickhouse"], username="tfg", password="tfg", database="tfg", connect_timeout=ESPERA_S,
                    send_receive_timeout=30, autogenerate_session_id=False)
            r = self._ch.query(sql, parameters=parametros)
        except Exception as error:
            raise SinServicio("ClickHouse") from error
        return [dict(zip(r.column_names, f)) for f in r.result_rows]

    def _sesion(self):
        if self._neo is None:
            from neo4j import GraphDatabase
            n = conexiones()["neo4j"]
            self._neo = GraphDatabase.driver(n["uri"], auth=(n["user"], n["password"]), connection_timeout=ESPERA_S,
                                             connection_acquisition_timeout=ESPERA_S, max_transaction_retry_time=ESPERA_S)
        return self._neo.session(default_access_mode="READ")

    def incidentes(self, limit, offset, pattern=None, attack_group=None, dataset=None):
        filtros = {"pattern_id": pattern, "attack_group": attack_group, "dataset_id": dataset}
        filtros = {k: v for k, v in filtros.items() if v is not None}
        donde = " AND ".join(f"{k} = {{{k}:String}}" for k in filtros) or "1"    # nombres fijos, valores parametrizados
        total = self._consulta(f"SELECT count() AS n FROM tfg.incidents FINAL WHERE {donde}", **filtros)[0]["n"]
        filas = self._consulta(f"SELECT {', '.join(RESUMEN)} FROM tfg.incidents FINAL WHERE {donde} "
                               "ORDER BY coverage DESC, rank, incident_id LIMIT {limite:UInt32} OFFSET {salto:UInt32}",
                               limite=limit, salto=offset, **filtros)
        return total, [_incidente(f) for f in filas]

    def incidente(self, id_):
        filas = self._consulta(f"SELECT {', '.join(DETALLE)} FROM tfg.incidents FINAL WHERE incident_id = {{id:String}}", id=id_)
        return _incidente(filas[0]) if filas else None

    def alertas(self, limit, offset, order="variety", dataset=None, level=None, incident=None):
        filtros = {"dataset_id": dataset, "rule_level": level, "incidente": incident}
        filtros = {k: v for k, v in filtros.items() if v is not None}
        donde = " AND ".join("has(incident_ids, {incidente:String})" if k == "incidente" else f"{k} = {{{k}:String}}"
                             for k in filtros) or "1"
        total = self._consulta(f"SELECT count() AS n FROM tfg.alert_rows FINAL WHERE {donde}", **filtros)[0]["n"]
        filas = self._consulta(f"SELECT {', '.join(ALERTA)} FROM tfg.alert_rows FINAL WHERE {donde} "
                               f"ORDER BY {ORDEN_ALERTAS[order]}, last_seen DESC, row_id "
                               "LIMIT {limite:UInt32} OFFSET {salto:UInt32}", limite=limit, salto=offset, **filtros)
        return total, [_utc(f) for f in filas]

    def capturas(self):
        """Las capturas que tienen alertas, con su título y su tamaño. Primero las de más filas."""
        return [_utc(f) for f in self._consulta(
            "SELECT f.dataset_id AS dataset_id, if(v.titulo = '', f.dataset_id, v.titulo) AS title, f.n_filas AS rows, "
            "f.n_alertas AS alerts, f.equipos AS devices, f.desde AS first_seen, f.hasta AS last_seen FROM "
            "(SELECT dataset_id, count() AS n_filas, sum(alert_count) AS n_alertas, uniqExact(device_hostname) AS equipos, "
            "min(first_seen) AS desde, max(last_seen) AS hasta FROM tfg.alert_rows FINAL GROUP BY dataset_id) AS f "
            "LEFT JOIN (SELECT dataset_id, titulo FROM tfg.verdad_datasets FINAL) AS v ON v.dataset_id = f.dataset_id "
            "ORDER BY rows DESC, dataset_id")]

    def rutas(self, id_):
        """Las rutas del escenario del incidente, o None si no está en el grafo."""
        try:
            with self._sesion() as s:
                filas = [r.data() for r in s.run(RUTAS, id=id_)]
        except Exception as error:
            raise SinServicio("Neo4j") from error
        if not filas:
            return None
        rutas = [ruta(f["ruta"], f["confirma"]) for f in filas if f["ruta"]]
        # Primero el activo más crítico y, para cada activo, la ruta con más evidencia.
        return sorted(rutas, key=lambda r: (-r["criticality"], r["asset"], r["steps_total"] - r["steps_confirmed"], r["path_id"]))

    def resumen(self):
        t = self._consulta("SELECT count() AS incidents, countIf(attack_group != '') AS incidents_with_graph, "
                           "uniqExactIf(attack_group, attack_group != '') AS attack_groups, uniqExact(dataset_id) AS datasets, "
                           "max(scored_at) AS scored_at FROM tfg.incidents FINAL")[0]
        cuenta = lambda col: {str(f["k"]): f["n"] for f in self._consulta(
            f"SELECT {col} AS k, count() AS n FROM tfg.incidents FINAL GROUP BY k ORDER BY k")}
        cobertura = self._consulta("SELECT coverage, count() AS incidents FROM tfg.incidents FINAL GROUP BY coverage ORDER BY coverage DESC")
        return _utc(t) | {
            "scored_at": _utc(t)["scored_at"] if t["incidents"] else None,
            "events": self._consulta("SELECT count() AS n FROM tfg.events FINAL")[0]["n"],
            "alerts": self._consulta(f"SELECT uniqExact(alert_id) AS n FROM tfg.alerts_{CAMPANAS}")[0]["n"],
            # Sin repetir: una misma alerta puede ser evidencia de dos campañas.
            "alerts_in_incidents": self._consulta(
                f"SELECT uniqExact(uid) AS n FROM (SELECT arrayJoin(related_event_uids) AS uid FROM tfg.campaigns_{CAMPANAS} FINAL) "
                f"WHERE uid IN (SELECT alert_id FROM tfg.alerts_{CAMPANAS})")[0]["n"],
            "by_pattern": cuenta("pattern_id"), "by_severity": cuenta("severity_id"), "by_coverage": cobertura}

    def estado(self):
        def responde(prueba):
            try:
                prueba()
                return True
            except Exception:          # cualquier fallo significa «no disponible»
                return False

        def neo4j():
            with self._sesion() as s:
                s.run("RETURN 1").consume()
        return {"clickhouse": responde(lambda: self._consulta("SELECT count() FROM tfg.incidents")), "neo4j": responde(neo4j)}

    def cerrar(self):
        for c in (self._ch, self._neo):
            if c is not None:
                c.close()
