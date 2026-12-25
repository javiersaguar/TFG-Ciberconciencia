"""Pruebas de la API con un almacén falso, sin bases de datos. La última usa las de verdad y se salta si no están."""
import collections
import json
from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient

from api import datos
from api.main import almacen, app

ID, SIN_GRAFO, OTRO = "a" * 32, "b" * 32, "c" * 32
FECHA = datetime(2020, 5, 2, 3, 9, tzinfo=timezone.utc)


def incidente(id_, grupo):
    return {"incident_id": id_, "attack_group": grupo, "score": 0.7, "coverage": 1.0, "rank": 1, "pattern_id": "P1", "dataset_id": "D",
            "title": "Robo de credenciales", "first_seen": FECHA, "last_seen": FECHA, "severity_id": 4, "confidence_score": 70,
            "devices": ["PC1"], "technique_ids": ["T1003"], "tactic_names": ["credential-access"], "stages": ["acceso_lsass"],
            "evidence_count": 3, "missing": ["anomaly"], "missing_reasons": {"anomaly": "sin dato"}, "narrative": "Texto",
            "weights_version": "v1", "scored_at": FECHA,
            "factors": [{"name": "confidence", "value": 0.7, "weight": 1.0, "contribution": 0.7, "origin": "observado",
                         "evidence": "70 sobre 100"}]}


PASO = {"rule": "robo_credenciales", "conclusion": "creds:ana", "detail": "", "basis": "observado"}
RUTA = {"id": "r1", "asset": "Dominio", "criticality": 10, "criteria": ["evidencia"], "steps": 1, "confirmed_steps": 1,
        "uses_synthetic": False, "hosts": ["PC1"], "steps_json": json.dumps([
            PASO | {"confirmed": [{"kind": "campana", "ref": ID}]},
            PASO | {"rule": "admin_implica_usuario", "basis": "trivial", "confirmed": []}])}


def fila(id_, variedad, severidad):
    return {"row_id": id_, "dataset_id": "D", "device_hostname": "PC1", "rule_id": "r", "rule_title": "Regla", "rule_level": "high",
            "severity_id": severidad, "variety": variedad, "peak_at": FECHA, "nearby_rules": ["Otra"], "nearby_total": 1,
            "alert_count": 3, "first_seen": FECHA, "last_seen": FECHA, "technique_ids": ["T1003"], "incident_ids": [ID]}


HECHO = {"evidence_id": "e1", "kind": "alert", "at": FECHA, "device": "PC1", "action": "process_opened", "user": None, "process": "m.exe",
         "original_name": "mimikatz.exe", "parent": None, "command": None, "target": "lsass.exe", "detail": "0x1010", "channel": "sysmon",
         "event_id": 10, "rule_ids": ["r"], "alert_count": 2}
REGLA = {"rule_id": "r", "title": "Regla", "level": "high", "status": "test", "description": "", "false_positives": ["Antivirus"],
         "author": "Ana", "technique_ids": ["T1003"], "alerts": 9, "datasets": 2}
ESCENARIO = {"scenario_id": "lab", "title": "Laboratorio", "dataset_id": "D", "starts_at": FECHA, "ends_at": FECHA}
SITUACION = ESCENARIO | {
    "rules_version": "v2", "rules_sha256": "0", "computed_at": FECHA, "moments": 1, "connections": [], "assets": [], "vulnerabilities": [],
    "accounts": [], "incidents": [], "devices": [{"name": "PC1", "role": "workstation", "zone_kind": "interna", "zone": "10.0.0.0/24",
                                                  "ips": ["10.0.0.4"], "monitored": True, "attacker": False}],
    "steps": [{"id": "R4|PC1|ana", "rule": "robo_credenciales", "at": "PC1", "source": None, "target": None, "account": "ana", "cve": None,
               "port": None, "requires": ["exec:PC1:admin"], "conclusion": "creds:ana", "since": FECHA,
               "basis": [{"since": FECHA, "basis": "observado", "detail": ""}],
               "confirmed_by": [{"since": FECHA, "kind": "campana", "ref": ID}]}]}


ACTIVIDAD = {"scenario_id": "lab", "dataset_id": "D",
             "minutes": [{"at": FECHA, "events": 7}], "channels": [{"name": "security", "events": 7}],
             "rules": [{"title": "Regla", "level": "high", "technique_ids": ["T1003"], "tactic_names": ["credential-access"]}],
             "alerts": [{"id": "a1", "at": FECHA, "rule": 0, "device": "PC1", "user": None, "process": "m.exe", "event_id": 10,
                         "incident_ids": [ID]}],
             "connections": [{"at": FECHA, "source": "PC1", "target": "PC2", "port": 5985, "service": "WinRM", "user": "ana",
                              "process": "powershell.exe"}]}


GRUPO = {"group_id": "G0016", "name": "APT29", "aliases": [], "summary": "Un grupo.", "technique_ids": ["T1003"], "software_ids": ["S0154"],
         "campaigns": [], "learned": [{"technique_id": "T1566", "confidence": 100, "sentences": 3, "method": "both"}]}
AMENAZAS = {"attack_version": "19.2", "groups": [GRUPO], "mitigations": [], "reports": [],
            "software": [{"software_id": "S0154", "name": "Cobalt Strike", "tool": False, "indicators": 1, "active_indicators": 0}],
            "indicators": {"source": "ThreatFox", "snapshot": "2026-11-06", "checked_at": "2026-12-24", "total": 1, "expired": 1, "families": 1,
                           "types": [{"type": "ip:port", "total": 1, "expired": 1, "days": 47, "alive": [1, 0]}], "top": [], "linked_families": 1,
                           "linked": 1, "examples": ["1.2.3.4"], "seen": {"hashes": 0, "addresses": 0, "matches": []}}}
INDICADOR = {"value": "1.2.3.4:443", "type": "ip:port", "family": "Cobalt Strike", "software_id": "S0154", "confidence": 100,
             "first_seen": FECHA, "valid_until": None, "expired": True}


class Falso:
    def __init__(self, clickhouse=True, neo4j=True):
        self.arriba = {"clickhouse": clickhouse, "neo4j": neo4j}
        self.todos = {ID: incidente(ID, "lab/ataque-1"), SIN_GRAFO: incidente(SIN_GRAFO, None)}

    def incidentes(self, limit, offset, pattern, attack_group, dataset):
        self.pedido = (limit, offset, pattern, attack_group, dataset)
        return len(self.todos), list(self.todos.values())[offset:offset + limit]

    def alertas(self, *pedido):
        self.pedido = pedido
        if not self.arriba["clickhouse"]:
            raise datos.SinServicio("ClickHouse")
        return 1, [fila("f1", 2.5, 4)]

    def capturas(self):
        if not self.arriba["clickhouse"]:
            raise datos.SinServicio("ClickHouse")
        return [{"dataset_id": "D", "title": "Captura D", "rows": 1, "alerts": 3, "devices": 1, "first_seen": FECHA, "last_seen": FECHA}]

    def incidente(self, id_):
        if not self.arriba["clickhouse"]:
            raise datos.SinServicio("ClickHouse")
        return self.todos.get(id_)

    def evidencia(self, id_):
        return {"incident_id": id_, "items": [HECHO], "rules": [REGLA], "unresolved": 1} if id_ in self.todos else None

    def cobertura(self):
        return {"rules": 3, "rules_fired": 1, "datasets": 2, "techniques": [
            {"technique_id": "T1003.001", "rules": 3, "rules_fired": 1, "alerts": 9, "datasets": 2}], "families": [
            {"technique_id": "T1003", "rules": 3, "rules_fired": 1, "alerts": 9, "datasets": 2}]}

    def escenarios(self):
        if not self.arriba["neo4j"]:
            raise datos.SinServicio("Neo4j")
        return [ESCENARIO | {"devices": 1, "incidents": 1}]

    def escenario(self, id_):
        return SITUACION if id_ == "lab" else None

    def actividad(self, id_):
        return ACTIVIDAD if id_ == "lab" else None

    def rutas(self, id_):
        if not self.arriba["neo4j"]:
            raise datos.SinServicio("Neo4j")
        return [datos.ruta(RUTA, True)] if id_ == ID else None

    def amenazas(self):
        return AMENAZAS

    def buscar_indicador(self, valor):
        self.pedido = valor
        return [INDICADOR] if valor == "1.2.3.4" else []

    def estado(self):
        return self.arriba


@pytest.fixture
def cliente():
    """Función que da un cliente con el almacén falso que se le pase."""
    def con(falso):
        app.dependency_overrides[almacen] = lambda: falso
        return TestClient(app)
    yield con
    app.dependency_overrides.clear()


def test_lista_con_filtros_y_paginacion(cliente):
    falso = Falso()
    r = cliente(falso).get("/api/incidents", params={"pattern": "P1", "limit": 1, "offset": 1})
    assert r.status_code == 200 and r.json()["total"] == 2
    assert [i["incident_id"] for i in r.json()["items"]] == [SIN_GRAFO]
    assert "factors" not in r.json()["items"][0]            # el desglose solo va en el detalle
    assert falso.pedido == (1, 1, "P1", None, None)


@pytest.mark.parametrize("parametros", [{"pattern": "P9"}, {"limit": 0}, {"limit": 501}, {"offset": -1}])
def test_parametros_no_validos(cliente, parametros):
    assert cliente(Falso()).get("/api/incidents", params=parametros).status_code == 422


def test_detalle(cliente):
    r = cliente(Falso()).get(f"/api/incidents/{ID}").json()
    assert r["factors"][0]["evidence"] == "70 sobre 100" and r["missing"] == ["anomaly"]
    assert r["first_seen"] == "2020-05-02T03:09:00Z"


def test_detalle_inexistente_o_mal_escrito(cliente):
    c = cliente(Falso())
    assert c.get(f"/api/incidents/{OTRO}").status_code == 404
    assert c.get(f"/api/incidents/{OTRO}/path").status_code == 404
    assert c.get("/api/incidents/x' OR 1=1").status_code == 422


def test_alertas_por_variedad_si_no_se_pide_otra_cosa(cliente):
    falso = Falso()
    r = cliente(falso).get("/api/alerts").json()
    assert falso.pedido == (100, 0, "variety", None, None, None)
    assert r["total"] == 1 and r["items"][0]["variety"] == 2.5 and r["items"][0]["first_seen"] == "2020-05-02T03:09:00Z"


def test_alertas_por_severidad_con_filtros(cliente):
    falso = Falso()
    cliente(falso).get("/api/alerts", params={"order": "severity", "dataset": "D", "level": "high", "incident": ID, "limit": 5, "offset": 10})
    assert falso.pedido == (5, 10, "severity", "D", "high", ID)


@pytest.mark.parametrize("parametros", [{"order": "fecha"}, {"level": "alta"}, {"incident": "x' OR 1=1"}, {"limit": 501}, {"offset": -1}])
def test_alertas_con_parametros_no_validos(cliente, parametros):
    assert cliente(Falso()).get("/api/alerts", params=parametros).status_code == 422


def test_capturas_con_alertas(cliente):
    assert cliente(Falso()).get("/api/alerts/datasets").json() == [
        {"dataset_id": "D", "title": "Captura D", "rows": 1, "alerts": 3, "devices": 1, "first_seen": "2020-05-02T03:09:00Z",
         "last_seen": "2020-05-02T03:09:00Z"}]
    assert cliente(Falso(clickhouse=False)).get("/api/alerts/datasets").status_code == 503


def test_rutas_sin_los_pasos_triviales(cliente):
    r = cliente(Falso()).get(f"/api/incidents/{ID}/path").json()
    assert r["has_graph"] and [p["rule"] for p in r["paths"][0]["steps"]] == ["robo_credenciales"]
    assert r["paths"][0]["steps"][0]["confirmed_by"] == [ID]


def test_evidencias_con_sus_reglas(cliente):
    c = cliente(Falso())
    r = c.get(f"/api/incidents/{ID}/evidence").json()
    assert r["items"][0]["original_name"] == "mimikatz.exe" and r["items"][0]["at"] == "2020-05-02T03:09:00Z"
    assert r["rules"][0]["false_positives"] == ["Antivirus"] and r["rules"][0]["author"] == "Ana" and r["unresolved"] == 1
    assert c.get(f"/api/incidents/{OTRO}/evidence").status_code == 404


def test_escenarios(cliente):
    c = cliente(Falso())
    assert [(e["scenario_id"], e["devices"]) for e in c.get("/api/scenarios").json()] == [("lab", 1)]
    r = c.get("/api/scenarios/lab").json()
    assert r["steps"][0]["confirmed_by"][0]["ref"] == ID and r["devices"][0]["name"] == "PC1"
    assert c.get("/api/scenarios/otro").status_code == 404
    assert c.get("/api/scenarios/LAB' OR 1=1").status_code == 422
    assert cliente(Falso(neo4j=False)).get("/api/scenarios").status_code == 503


def test_actividad_de_un_escenario(cliente):
    c = cliente(Falso())
    r = c.get("/api/scenarios/lab/activity").json()
    assert r["rules"][r["alerts"][0]["rule"]]["title"] == "Regla" and r["alerts"][0]["at"] == "2020-05-02T03:09:00Z"
    assert r["connections"][0]["service"] == "WinRM"
    assert c.get("/api/scenarios/otro/activity").status_code == 404


def test_cobertura(cliente):
    r = cliente(Falso()).get("/api/coverage").json()
    cifras = {"rules": 3, "rules_fired": 1, "alerts": 9, "datasets": 2}
    assert r["rules"] == 3
    assert r["techniques"] == [{"technique_id": "T1003.001"} | cifras] and r["families"] == [{"technique_id": "T1003"} | cifras]


def test_un_incidente_sin_grafo_no_es_un_error(cliente):
    assert cliente(Falso()).get(f"/api/incidents/{SIN_GRAFO}/path").json() == {
        "incident_id": SIN_GRAFO, "has_graph": False, "paths": []}


def test_bases_de_datos_caidas(cliente):
    sin_neo4j = cliente(Falso(neo4j=False))
    assert sin_neo4j.get(f"/api/incidents/{ID}").status_code == 200
    r = sin_neo4j.get(f"/api/incidents/{ID}/path")
    assert (r.status_code, r.json()) == (503, {"detail": "Neo4j no está disponible"})
    assert sin_neo4j.get("/api/health").json()["status"] == "degraded"
    caida = cliente(Falso(clickhouse=False))
    assert caida.get(f"/api/incidents/{ID}").status_code == 503 and caida.get("/api/alerts").status_code == 503
    assert caida.get("/api/health").status_code == 503 and caida.get("/api/health").json()["status"] == "down"


def test_amenazas_e_indicadores(cliente):
    falso = Falso()
    c = cliente(falso)
    t = c.get("/api/threats").json()
    assert (t["groups"][0]["learned"][0]["method"], t["indicators"]["snapshot"]) == ("both", "2026-11-06")
    assert [i["family"] for i in c.get("/api/indicators", params={"value": "1.2.3.4"}).json()] == ["Cobalt Strike"]
    # una URL con sus propios parámetros llega entera
    url = "http://a.b/c?d=1&e=2"
    assert c.get("/api/indicators", params={"value": url}).json() == [] and falso.pedido == url
    assert c.get("/api/indicators", params={"value": "1.2"}).status_code == 422 and c.get("/api/indicators").status_code == 422


def test_solo_lectura(cliente):
    c = cliente(Falso())
    for metodo in (c.post, c.put, c.delete):
        assert metodo(f"/api/incidents/{ID}").status_code == 405


def test_openapi_documenta_todas_las_rutas(cliente):
    assert set(cliente(Falso()).get("/api/openapi.json").json()["paths"]) == {
        "/api/incidents", "/api/incidents/{incident_id}", "/api/incidents/{incident_id}/path", "/api/incidents/{incident_id}/evidence",
        "/api/alerts", "/api/alerts/datasets", "/api/scenarios", "/api/scenarios/{scenario_id}",
        "/api/scenarios/{scenario_id}/activity", "/api/coverage", "/api/stats/overview", "/api/dashboards/platform",
        "/api/dashboards/quality", "/api/dashboards/detection", "/api/threats", "/api/indicators", "/api/health"}


def test_con_las_bases_de_datos_reales():
    with TestClient(app) as c:
        if c.get("/api/health").json()["status"] != "ok":
            pytest.skip("ClickHouse y Neo4j no están levantados")
        lista = c.get("/api/incidents", params={"limit": 500}).json()
        resumen = c.get("/api/stats/overview").json()
        assert lista["total"] == len(lista["items"]) == resumen["incidents"] == sum(resumen["by_pattern"].values())
        assert c.get("/api/incidents", params={"pattern": "P2"}).json()["total"] == resumen["by_pattern"]["P2"]
        con_grafo = [i for i in lista["items"] if i["attack_group"]]
        for i in con_grafo:
            detalle = c.get(f"/api/incidents/{i['incident_id']}").json()
            assert round(sum(f["contribution"] for f in detalle["factors"]), 4) == detalle["score"]
            rutas = c.get(f"/api/incidents/{i['incident_id']}/path").json()
            assert rutas["has_graph"] and rutas["paths"][0]["criticality"] == 10
        suelto = next(i for i in lista["items"] if not i["attack_group"])
        assert c.get(f"/api/incidents/{suelto['incident_id']}/path").json()["has_graph"] is False


def test_los_cuadros_reales_cuadran_con_el_resumen():
    with TestClient(app) as c:
        if c.get("/api/health").json()["status"] != "ok":
            pytest.skip("ClickHouse y Neo4j no están levantados")
        plataforma, calidad, deteccion = (c.get(f"/api/dashboards/{n}").json() for n in ("platform", "quality", "detection"))
        resumen = c.get("/api/stats/overview").json()
        assert calidad["events"] == resumen["events"] == sum(t["events"] for t in calidad["types"])
        assert calidad["events"] == sum(x["events"] for x in calidad["captures"]) == sum(x["n"] for x in deteccion["classes"])
        assert calidad["without_process"] == sum(t["without_process"] for t in calidad["types"])
        assert deteccion["alerts"] == resumen["alerts"] == sum(x["n"] for x in deteccion["levels"]) == sum(x["alerts"] for x in calidad["captures"])
        assert resumen["incidents"] == sum(x["incidents"] for x in calidad["captures"])
        for carga in plataforma["loads"]:          # ningún registro leído se pierde: o se normaliza o se aparta
            assert carga["raw"] == carga["normalized"] + carga["rejected"]


def test_las_amenazas_reales_cuadran_entre_si():
    with TestClient(app) as c:
        if c.get("/api/health").json()["status"] != "ok":
            pytest.skip("ClickHouse y Neo4j no están levantados")
        t = c.get("/api/threats").json()
        programas = {s["software_id"] for s in t["software"]}
        assert {s for g in t["groups"] for s in g["software_ids"]} == programas
        assert all(g["technique_ids"] or any(x["technique_ids"] for x in g["campaigns"]) for g in t["groups"])
        i = t["indicators"]
        assert i["total"] == sum(x["total"] for x in i["types"]) and i["expired"] == sum(x["expired"] for x in i["types"])
        # lo que ML-2 leyó de un grupo está en alguno de los informes que lo nombran
        for g in t["groups"]:
            informes = {x for r in t["reports"] if r["group_id"] == g["group_id"] for x in r["technique_ids"]}
            assert {x["technique_id"] for x in g["learned"]} <= informes, g["name"]


def test_las_evidencias_y_la_situacion_reales_cuadran_con_los_incidentes():
    with TestClient(app) as c:
        if c.get("/api/health").json()["status"] != "ok":
            pytest.skip("ClickHouse y Neo4j no están levantados")
        incidentes = {i["incident_id"]: i for i in c.get("/api/incidents", params={"limit": 500}).json()["items"]}
        for id_, i in incidentes.items():
            e = c.get(f"/api/incidents/{id_}/evidence").json()
            sueltos = sum(h["kind"] == "event" for h in e["items"])
            assert sum(h["alert_count"] for h in e["items"]) + sueltos + e["unresolved"] == i["evidence_count"], id_
            assert {r for h in e["items"] for r in h["rule_ids"]} == {r["rule_id"] for r in e["rules"]}
            assert all(r["author"] for r in e["rules"])
        vistos = set()
        for s in c.get("/api/scenarios").json():
            doc = c.get(f"/api/scenarios/{s['scenario_id']}").json()
            de_captura = {id_ for id_, i in incidentes.items() if i["dataset_id"] == s["dataset_id"]}
            assert {i["incident_id"] for i in doc["incidents"]} == de_captura
            assert {x["ref"] for p in doc["steps"] for x in p["confirmed_by"] if x["kind"] == "campana"} <= de_captura
            suelta = c.get(f"/api/scenarios/{s['scenario_id']}/activity").json()
            filas = c.get("/api/alerts", params={"dataset": s["dataset_id"], "limit": 500}).json()["items"]
            assert len(suelta["alerts"]) == sum(f["alert_count"] for f in filas)
            assert {i for a in suelta["alerts"] for i in a["incident_ids"]} == de_captura
            horas = [datetime.fromisoformat(a["at"]) for a in suelta["alerts"]]
            assert horas == sorted(horas) and suelta["connections"]
            # Los eventos por minuto y por registro cuentan lo mismo, y cada alerta es de un minuto con eventos.
            minutos = {m["at"]: m["events"] for m in suelta["minutes"]}
            assert sum(minutos.values()) == sum(c["events"] for c in suelta["channels"]) > len(horas)
            assert {h.replace(second=0, microsecond=0) for h in horas} <= {datetime.fromisoformat(m) for m in minutos}
            vistos |= de_captura
        assert vistos == {id_ for id_, i in incidentes.items() if i["attack_group"]}
        k = c.get("/api/coverage").json()
        assert k["rules_fired"] <= k["rules"] and all(t["rules_fired"] <= t["rules"] for t in k["techniques"] + k["families"])
        # Una familia tiene al menos lo de su técnica con más, y como mucho la suma de todas.
        for f in k["families"]:
            suyas = [t for t in k["techniques"] if t["technique_id"].startswith(f["technique_id"])]
            for campo in ("rules", "alerts", "datasets"):
                assert max(t[campo] for t in suyas) <= f[campo] <= sum(t[campo] for t in suyas)


def test_las_alertas_reales_salen_todas_y_en_los_dos_ordenes():
    with TestClient(app) as c:
        if c.get("/api/health").json()["status"] == "down":
            pytest.skip("ClickHouse no está levantado")

        def todas(**filtros):
            filas, total = [], 1
            while len(filas) < total:
                r = c.get("/api/alerts", params=filtros | {"limit": 500, "offset": len(filas)}).json()
                total = r["total"]
                filas += r["items"]
                if not r["items"]:
                    break
            return filas

        variedad, severidad = todas(), todas(order="severity")
        assert sum(f["alert_count"] for f in variedad) == c.get("/api/stats/overview").json()["alerts"]
        ids = lambda filas: [f["row_id"] for f in filas]
        capturas = c.get("/api/alerts/datasets").json()
        assert {d["dataset_id"]: d["rows"] for d in capturas} == collections.Counter(f["dataset_id"] for f in variedad)
        assert all(d["title"] for d in capturas) and sum(d["alerts"] for d in capturas) == sum(f["alert_count"] for f in variedad)
        assert len(set(ids(variedad))) == len(variedad) and set(ids(variedad)) == set(ids(severidad))
        for filas, clave in ((variedad, lambda f: (f["variety"], f["severity_id"])), (severidad, lambda f: (f["severity_id"], f["variety"]))):
            assert [clave(f) for f in filas] == sorted((clave(f) for f in filas), reverse=True)
        una = next(f for f in variedad if f["incident_ids"])
        de_incidente = todas(incident=una["incident_ids"][0])
        assert una["row_id"] in ids(de_incidente) and all(una["incident_ids"][0] in f["incident_ids"] for f in de_incidente)
        de_captura = todas(dataset=una["dataset_id"], level=una["rule_level"])
        assert set(ids(de_captura)) == {f["row_id"] for f in variedad
                                        if (f["dataset_id"], f["rule_level"]) == (una["dataset_id"], una["rule_level"])}
