"""Pruebas de la API con un almacén falso, sin bases de datos. La última usa las de verdad y se salta si no están."""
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


class Falso:
    def __init__(self, clickhouse=True, neo4j=True):
        self.arriba = {"clickhouse": clickhouse, "neo4j": neo4j}
        self.todos = {ID: incidente(ID, "lab/ataque-1"), SIN_GRAFO: incidente(SIN_GRAFO, None)}

    def incidentes(self, limit, offset, pattern, attack_group, dataset):
        self.pedido = (limit, offset, pattern, attack_group, dataset)
        return len(self.todos), list(self.todos.values())[offset:offset + limit]

    def incidente(self, id_):
        if not self.arriba["clickhouse"]:
            raise datos.SinServicio("ClickHouse")
        return self.todos.get(id_)

    def rutas(self, id_):
        if not self.arriba["neo4j"]:
            raise datos.SinServicio("Neo4j")
        return [datos.ruta(RUTA, True)] if id_ == ID else None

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


def test_rutas_sin_los_pasos_triviales(cliente):
    r = cliente(Falso()).get(f"/api/incidents/{ID}/path").json()
    assert r["has_graph"] and [p["rule"] for p in r["paths"][0]["steps"]] == ["robo_credenciales"]
    assert r["paths"][0]["steps"][0]["confirmed_by"] == [ID]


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
    assert caida.get(f"/api/incidents/{ID}").status_code == 503
    assert caida.get("/api/health").status_code == 503 and caida.get("/api/health").json()["status"] == "down"


def test_solo_lectura(cliente):
    c = cliente(Falso())
    for metodo in (c.post, c.put, c.delete):
        assert metodo(f"/api/incidents/{ID}").status_code == 405


def test_openapi_documenta_todas_las_rutas(cliente):
    assert set(cliente(Falso()).get("/api/openapi.json").json()["paths"]) == {
        "/api/incidents", "/api/incidents/{incident_id}", "/api/incidents/{incident_id}/path", "/api/stats/overview", "/api/health"}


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
