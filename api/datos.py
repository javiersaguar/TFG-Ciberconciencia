"""Acceso de solo lectura a ClickHouse (incidentes, alertas y reglas) y a Neo4j (rutas de ataque, situación y amenazas)."""
import collections
import json
import time
from datetime import timezone

from api import amenazas, cuadros, evidencias
from graph.pipeline import CAMPANAS, conexiones

ESPERA_S = 5
# Las amenazas solo cambian al cargar el grafo, y resumir los indicadores tarda más de un segundo.
VALIDEZ_AMENAZAS_S = 300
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


EVIDENCIA = ["alert_id", "event_hash", "time", "rule_id", "rule_title", "rule_level", "rule_status", "technique_ids", "device_hostname",
             "actor_user_name", "actor_process_name", "src_type_name", "src_channel", "src_event_id", "matched_fields"]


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
        self._amenazas = (0, None)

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

    def evidencia(self, id_):
        """Lo que pasó en cada equipo según las evidencias de un incidente, o None si no existe."""
        campana = self._consulta(f"SELECT dataset_id, related_event_uids AS uids FROM tfg.campaigns_{CAMPANAS} FINAL "
                                 "WHERE campaign_id = {id:String}", id=id_)
        if not campana:
            return None
        captura, uids = campana[0]["dataset_id"], campana[0]["uids"]
        # Con zona horaria: sin ella el cliente toma las horas por locales al devolverlas como parámetro.
        alertas = [_utc(a) for a in self._consulta(
            f"SELECT {', '.join(EVIDENCIA)} FROM tfg.alerts_{CAMPANAS} FINAL "
            "WHERE dataset_id = {captura:String} AND has({uids:Array(String)}, alert_id)", captura=captura, uids=uids)]
        # El hash de la alerta es el del evento original: si la captura sigue guardada, dice más que la alerta.
        crudos = self._consulta(
            "SELECT lower(hex(SHA1(raw))) AS event_hash, raw FROM tfg.events WHERE dataset_id = {captura:String} "
            "AND has({equipos:Array(String)}, device_hostname) AND time BETWEEN {desde:DateTime64(3)} AND {hasta:DateTime64(3)} "
            "AND has({hashes:Array(String)}, event_hash) LIMIT 1 BY event_hash",
            captura=captura, equipos=sorted({a["device_hostname"] for a in alertas}), hashes=sorted({a["event_hash"] for a in alertas}),
            desde=min(a["time"] for a in alertas), hasta=max(a["time"] for a in alertas)) if alertas else []
        # Los patrones citan los eventos sin alerta por equipo, canal y número de registro.
        sueltos = [u.split("|") for u in uids if u.count("|") == 2]
        eventos = self._consulta(
            "SELECT time, device_hostname, source_channel, source_event_id, record_number, raw FROM tfg.events "
            "WHERE dataset_id = {captura:String} AND device_hostname IN {equipos:Array(String)} "
            "AND has({uids:Array(String)}, concat(device_hostname, '|', source_channel, '|', toString(record_number))) "
            "LIMIT 1 BY device_hostname, source_channel, record_number",
            captura=captura, equipos=sorted({s[0] for s in sueltos}), uids=uids) if sueltos else []
        ids = sorted({a["rule_id"] for a in alertas})
        reglas = self._consulta("SELECT rule_id, description, false_positives, author FROM tfg.rules FINAL "
                                "WHERE has({ids:Array(String)}, rule_id)", ids=ids)
        saltan = self._consulta(f"SELECT rule_id, uniqExact(alert_id) AS alerts, uniqExact(dataset_id) AS datasets FROM tfg.alerts_{CAMPANAS} "
                                "WHERE has({ids:Array(String)}, rule_id) GROUP BY rule_id", ids=ids)
        return evidencias.reunir(id_, uids, alertas, {c["event_hash"]: c["raw"] for c in crudos},
                                 [_utc(e) for e in eventos], {r["rule_id"]: r for r in reglas},
                                 {r["rule_id"]: {"alerts": r["alerts"], "datasets": r["datasets"]} for r in saltan})

    def cobertura(self):
        """Cuántas reglas cargadas buscan cada técnica, cuántas han saltado y en cuántas capturas.

        `families` junta cada técnica con sus subtécnicas: lo que lleva varias de la misma familia cuenta una vez, así
        que no es la suma de `techniques`."""
        total = self._consulta("SELECT count() AS rules FROM tfg.rules FINAL")[0]
        saltan = self._consulta(f"SELECT uniqExact(rule_id) AS rules_fired, uniqExact(dataset_id) AS datasets FROM tfg.alerts_{CAMPANAS}")[0]
        return total | saltan | {"techniques": self._por_tecnica("technique_ids"),
                                 "families": self._por_tecnica("arrayDistinct(arrayMap(t -> substring(t, 1, 5), technique_ids))")}

    def _por_tecnica(self, tecnicas):
        con_regla = self._consulta(f"SELECT technique_id, count() AS rules FROM (SELECT rule_id, arrayJoin({tecnicas}) AS technique_id "
                                   "FROM tfg.rules FINAL) GROUP BY technique_id")
        vistas = {f["technique_id"]: f for f in self._consulta(
            "SELECT technique_id, uniqExact(rule_id) AS rules_fired, uniqExact(alert_id) AS alerts, uniqExact(dataset_id) AS datasets FROM "
            f"(SELECT rule_id, alert_id, dataset_id, arrayJoin({tecnicas}) AS technique_id FROM tfg.alerts_{CAMPANAS}) GROUP BY technique_id")}
        nada = {"rules_fired": 0, "alerts": 0, "datasets": 0}
        return sorted(({**nada, **vistas.get(f["technique_id"], {}), **f} for f in con_regla), key=lambda f: f["technique_id"])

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

    def escenarios(self):
        """Los ataques que están en el grafo, con su situación calculada. Primero el más reciente."""
        return self._grafo("MATCH (n:Situation) RETURN n.escenario AS scenario_id, n.title AS title, n.dataset_id AS dataset_id, "
                           "n.starts_at AS starts_at, n.ends_at AS ends_at, n.devices AS devices, n.incidents AS incidents "
                           "ORDER BY starts_at DESC")

    def escenario(self, id_):
        filas = self._grafo("MATCH (n:Situation {escenario: $id}) RETURN n.document AS documento", id=id_)
        return json.loads(filas[0]["documento"]) if filas else None

    def actividad(self, id_):
        """Las alertas de un ataque una a una y las conexiones entre sus equipos, o None si no está en el grafo."""
        filas = self._grafo("MATCH (n:Situation {escenario: $id}) RETURN n.dataset_id AS captura", id=id_)
        if not filas:
            return None
        captura = filas[0]["captura"]
        alertas = self._consulta(
            "SELECT alert_id, time, rule_title, rule_level, technique_ids, tactic_ids, device_hostname, actor_user_name, "
            f"actor_process_name, src_event_id FROM tfg.alerts_{CAMPANAS} FINAL WHERE dataset_id = {{captura:String}} "
            "ORDER BY time, alert_id", captura=captura)
        de_incidente = collections.defaultdict(list)
        for c in self._consulta(f"SELECT campaign_id, related_event_uids AS uids FROM tfg.campaigns_{CAMPANAS} FINAL "
                                "WHERE dataset_id = {captura:String} ORDER BY campaign_id", captura=captura):
            for uid in c["uids"]:
                de_incidente[uid].append(c["campaign_id"])
        saltos = self._consulta("SELECT momento AS at, origen AS source, destino AS target, puerto AS port, servicio AS service, "
                                "usuario AS user, proceso AS process FROM tfg.v_aristas_lateral WHERE dataset = {captura:String} "
                                "ORDER BY momento, origen, destino, puerto", captura=captura)
        reglas = {}                  # las alertas repiten mucho su regla: se manda una vez y se cita por su posición
        sueltas = []
        for a in map(_utc, alertas):
            regla = (a["rule_title"], a["rule_level"], tuple(a["technique_ids"]), tuple(a["tactic_ids"]))
            sueltas.append({"id": a["alert_id"], "at": a["time"], "rule": reglas.setdefault(regla, len(reglas)),
                            "device": a["device_hostname"], "user": a["actor_user_name"] or None, "process": a["actor_process_name"] or None,
                            "event_id": a["src_event_id"], "incident_ids": de_incidente.get(a["alert_id"], [])})
        eventos = lambda que, orden: self._consulta(f"SELECT {que}, count() AS events FROM tfg.events FINAL WHERE dataset_id = "
                                                    f"{{captura:String}} GROUP BY 1 ORDER BY {orden}", captura=captura)
        return {"scenario_id": id_, "dataset_id": captura, "alerts": sueltas,
                "minutes": [_utc(m) for m in eventos("toStartOfMinute(time) AS at", "at")],
                "channels": eventos("source_channel AS name", "events DESC, name"),
                "rules": [{"title": t, "level": n, "technique_ids": tec, "tactic_names": tac} for t, n, tec, tac in reglas],
                "connections": [_utc(s) | {"user": s["user"] or None, "process": s["process"] or None} for s in saltos]}

    def _grafo(self, consulta, **parametros):
        try:
            with self._sesion() as s:
                return [r.data() for r in s.run(consulta, **parametros)]
        except Exception as error:
            raise SinServicio("Neo4j") from error

    def rutas(self, id_):
        """Las rutas del escenario del incidente, o None si no está en el grafo."""
        filas = self._grafo(RUTAS, id=id_)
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

    def plataforma(self, momento=None):
        return cuadros.plataforma(self._consulta, self._grafo, momento)

    def calidad(self):
        c = cuadros.calidad(self._consulta)
        return c | {"spans": [_utc(s) for s in c["spans"]]}

    def deteccion(self):
        return cuadros.deteccion(self._consulta)

    def amenazas(self, cruzar=False):
        """Los grupos, los informes y los indicadores. `cruzar` vuelve a buscar los indicadores en los eventos (unos segundos)."""
        if cruzar:
            return amenazas.construir(self._grafo, self._consulta)
        caduca, datos = self._amenazas
        if datos is None or time.monotonic() > caduca:
            datos = amenazas.construir(self._grafo)
            self._amenazas = (time.monotonic() + VALIDEZ_AMENAZAS_S, datos)
        return datos

    def buscar_indicador(self, valor):
        return amenazas.buscar(self._grafo, valor)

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
