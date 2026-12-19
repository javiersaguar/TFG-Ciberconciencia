"""Pruebas del Pilar C: factores, desglose, cobertura y narrativa.

Las primeras usan un grafo mínimo escrito aquí. Las últimas, los JSON reales de APT29, y se saltan si
data/graph no está (no se versiona).
"""
import copy
import json
import re
from datetime import datetime, timedelta, timezone

import pytest

from scoring import cargar, factors, score

MATRIZ = factors.tacticas()


def campana(id_="c1", equipos=("PC1.lab.local",), confianza=80, tacticas=("credential-access",)):
    return {"campaign_id": id_, "pattern_id": "P1", "confidence_score": confianza, "devices": list(equipos),
            "tactic_names": list(tacticas), "first_seen": datetime(2020, 5, 2)}


def nodo(id_, etiqueta, **props):
    return {"id": id_, "labels": ["TfgObject", etiqueta], "props": {"id": id_, **props}}


def rel(tipo, a, b):
    return {"tipo": tipo, "origen": a, "destino": b, "props": {}}


def app(id_, confirmado=(), basis="observado"):
    return nodo(id_, "RuleApp", app=id_, basis=basis, confirmed=bool(confirmado),
                confirmed_by=[f"campana:{c}" for c in confirmado])


@pytest.fixture
def ctx():
    """PC1 -> DC1. c1 y c2 encadenan (c1 da las credenciales que usa c2); c3 está suelta en PC2."""
    inventario = {"nodos": [nodo("h1", "Host", name="PC1"), nodo("h2", "Host", name="DC1"), nodo("h3", "Host", name="PC2"),
                            nodo("c1", "Campaign", first_seen=20), nodo("c2", "Campaign", first_seen=30),
                            nodo("c3", "Campaign", first_seen=10)], "relaciones": []}
    sintetica = {"nodos": [nodo("a1", "Asset", name="Documentos", criticality=5), nodo("a2", "Asset", name="Dominio", criticality=10),
                           nodo("v1", "Vulnerability", cve="CVE-2020-0001", epss=0.4),
                           nodo("v2", "Vulnerability", cve="CVE-2020-0002", epss=0.9)],
                 "relaciones": [rel("HOSTS", "h1", "a1"), rel("HOSTS", "h2", "a2"),
                                rel("HAS_VULN", "h1", "v1"), rel("HAS_VULN", "h2", "v2")]}
    estado = lambda e, **p: nodo(e, "AttackState", state=e, **p)
    ruta = lambda id_, crit, n, pasos, sint=False: nodo(id_, "AttackPath", asset="Dominio" if crit == 10 else "Documentos",
                                                        criticality=crit, hypothetical_steps=n, steps=pasos, uses_synthetic=sint)
    derivada = {"nodos": [estado("adversario", kind="adversario"), estado("exec:PC1:user", kind="exec", host="PC1"),
                          estado("creds:ana", kind="creds", host=""), estado("exec:DC1:admin", kind="exec", host="DC1"),
                          estado("exec:PC2:user", kind="exec", host="PC2"), estado("dominio", kind="dominio"),
                          app("R1|PC1"), app("R4|PC1|ana", ["c1"]), app("R5|PC1|ana|DC1", ["c2"]), app("R1|PC2", ["c3"]),
                          app("R8|PC1|DC1|CVE-2020-0002", basis="sintetico"),
                          ruta("p-corta", 10, 2, 3, True), ruta("p-evidencia", 10, 1, 4), ruta("p-docs", 5, 0, 1)],
                "relaciones": [rel("ENABLES", "adversario", "R1|PC1"), rel("CONCLUDES", "R1|PC1", "exec:PC1:user"),
                               rel("ENABLES", "exec:PC1:user", "R4|PC1|ana"), rel("CONCLUDES", "R4|PC1|ana", "creds:ana"),
                               rel("ENABLES", "creds:ana", "R5|PC1|ana|DC1"), rel("CONCLUDES", "R5|PC1|ana|DC1", "exec:DC1:admin"),
                               rel("ENABLES", "adversario", "R1|PC2"), rel("CONCLUDES", "R1|PC2", "exec:PC2:user"),
                               rel("ENABLES", "exec:PC1:user", "R8|PC1|DC1|CVE-2020-0002"),
                               rel("CONCLUDES", "R8|PC1|DC1|CVE-2020-0002", "dominio")]}
    return factors.contexto("lab", derivada, sintetica, inventario)


def valores(incidente):
    return {f["name"]: f["value"] for f in incidente["factors"]}


# ------------------------------------------------------------------ factores
def test_factores_con_grafo(ctx):
    assert valores(score.puntuar(campana(), ctx, MATRIZ)) == {
        "confidence": 0.8, "tactic_progress": round(9 / 15, 4),
        "asset_criticality": 0.5,       # PC1 solo aloja los documentos
        "path_proximity": 0.5,          # manda la ruta al activo más crítico con más evidencia: falta 1 paso
        "exploitability": 0.9}          # la del DC1, a su alcance, pesa más que la propia


def test_un_equipo_usa_tambien_sus_propias_vulnerabilidades(ctx):
    f = factors.exploitability(["DC1"], ctx)
    assert f["value"] == 0.9 and "CVE-2020-0002" in f["evidence"]


def test_la_tactica_mas_avanzada_manda():
    f = factors.tactic_progress(campana(tacticas=["impact", "execution"]), MATRIZ)
    assert f["value"] == 1.0 and "Impact" in f["evidence"]


def test_una_tactica_desconocida_es_un_error_y_no_un_cero():
    with pytest.raises(ValueError, match="defense-evasion"):
        factors.tactic_progress(campana(tacticas=["defense-evasion"]), MATRIZ)


def test_attack_group_une_las_campanas_encadenadas(ctx):
    assert ctx["grupo"]["c1"] == ctx["grupo"]["c2"] == "lab/ataque-2"
    assert ctx["grupo"]["c3"] == "lab/ataque-1"     # empezó antes


# ------------------------------------------------------------------ las cinco reglas del contrato
def casos(ctx):
    return [score.puntuar(campana(), ctx, MATRIZ), score.puntuar(campana("c2", ["PC1", "DC1"], 73), ctx, MATRIZ),
            score.puntuar(campana("x", ["OTRO"], 33), ctx, MATRIZ), score.puntuar(campana("y", confianza=47), None, MATRIZ)]


def test_regla_1_el_desglose_suma_la_puntuacion(ctx):
    for i in casos(ctx):
        # En diezmilésimas enteras, para que la igualdad sea exacta.
        assert sum(round(f["contribution"] * 10_000) for f in i["factors"]) == round(i["score"] * 10_000)


def test_regla_2_lo_ausente_va_en_missing_y_nunca_como_cero(ctx):
    sin_grafo = score.puntuar(campana(), None, MATRIZ)
    assert [f["name"] for f in sin_grafo["factors"]] == ["confidence", "tactic_progress"]
    assert sin_grafo["missing"] == ["asset_criticality", "path_proximity", "exploitability", "cti_match", "anomaly"]
    assert sin_grafo["coverage"] == 0.4
    assert sin_grafo["score"] == 0.7                                    # (0,8 + 0,6) / 2: no se divide entre cinco
    for i in casos(ctx):
        nombres = [f["name"] for f in i["factors"]]
        assert sorted(nombres + i["missing"]) == sorted(factors.NOMBRES)
        assert set(i["missing_reasons"]) == set(i["missing"])


def test_regla_2_campana_que_el_razonador_no_explica(ctx):
    i = score.puntuar(campana("x", ["OTRO"]), ctx, MATRIZ)
    assert "path_proximity" in i["missing"] and i["attack_group"] is None and i["coverage"] == 0.4


def test_regla_3_lo_sintetico_se_marca_y_se_dice(ctx):
    i = score.puntuar(campana(), ctx, MATRIZ)
    assert {f["name"] for f in i["factors"] if f["origin"] == "sintetico"} == {"asset_criticality", "exploitability"}
    assert "Dato sintético, no observado: la criticidad del activo y la explotabilidad." in i["narrative"]
    assert "sintético" not in score.puntuar(campana(), None, MATRIZ)["narrative"]


def test_regla_3_una_ruta_que_usa_algo_sintetico_lo_dice(ctx):
    otro = copy.deepcopy(ctx)
    otro["ruta"]["uses_synthetic"] = True
    assert "vulnerabilidad sintética" in factors.path_proximity("c1", otro)["evidence"]


def test_regla_4_es_determinista(ctx):
    assert casos(ctx) == casos(copy.deepcopy(ctx))
    assert score.puntuar(campana(equipos=["DC1", "PC1"]), ctx, MATRIZ) == score.puntuar(campana(equipos=["PC1", "DC1"]), ctx, MATRIZ)


# Cifras sueltas; los identificadores (CVE-2020-0001, PC1) no cuentan.
CIFRAS = re.compile(r"(?<![\w,.-])\d+(?:,\d+)?(?![\w-])")


def test_regla_5_la_narrativa_no_anade_cifras(ctx):
    for i in casos(ctx):
        permitidas = {c for f in i["factors"] for c in CIFRAS.findall(f["evidence"])}
        en_texto = CIFRAS.findall(i["narrative"])
        assert en_texto and set(en_texto) <= permitidas


def test_la_evidencia_dice_el_mismo_valor_que_el_factor(ctx):
    f = {x["name"]: x for x in score.puntuar(campana(), ctx, MATRIZ)["factors"]}
    assert CIFRAS.findall(f["confidence"]["evidence"]) == ["80", "100"]
    assert CIFRAS.findall(f["tactic_progress"]["evidence"]) == ["9", "15"]
    assert CIFRAS.findall(f["asset_criticality"]["evidence"]) == ["5", "10"]
    assert CIFRAS.findall(f["path_proximity"]["evidence"]) == ["1"]
    assert CIFRAS.findall(f["exploitability"]["evidence"]) == ["0,9"]


# ------------------------------------------------------------------ orden
def test_el_puesto_se_numera_dentro_de_cada_cobertura_y_los_empates_lo_comparten():
    def inc(id_, cobertura, puntos):
        return {"incident_id": id_, "coverage": cobertura, "score": puntos}
    r = score.ordenar([inc("a", 0.4, 0.9), inc("b", 1.0, 0.5), inc("c", 0.4, 0.7), inc("d", 0.4, 0.9), inc("e", 1.0, 0.8)])
    assert [(i["incident_id"], i["rank"]) for i in r] == [("e", 1), ("b", 2), ("a", 1), ("d", 1), ("c", 3)]


def test_las_fechas_se_guardan_en_utc_aunque_lleguen_sin_zona():
    """El cliente de ClickHouse toma por hora local una fecha sin zona: se guardaban con una hora de menos."""
    c = campana() | {"dataset_id": "D", "title": "t", "last_seen": datetime(2020, 5, 2, 3), "severity_id": 4, "technique_ids": [],
                     "stages": [], "related_events_count": 2}
    f = dict(zip(cargar.COLUMNAS, cargar.fila(c, score.ordenar([score.puntuar(c, None, MATRIZ)])[0], datetime.now(timezone.utc))))
    assert f["first_seen"].utcoffset() == f["last_seen"].utcoffset() == timedelta(0)
    assert f["last_seen"].hour == 3 and f["attack_group"] == ""


def test_sin_ningun_factor_con_peso_no_se_puntua():
    with pytest.raises(ValueError, match="no se puede puntuar"):
        score.ponderar([])


# ------------------------------------------------------------------ datos reales de APT29
REALES = pytest.mark.skipif(not (factors.DATOS / "derivada-apt29-day1-v2.json").exists(), reason="data/graph no se versiona")


def campanas_de(escenario):
    doc = json.loads((factors.DATOS / f"inventario-{escenario}.json").read_text(encoding="utf-8"))
    nombre = {n["id"]: n["props"].get("name") for n in doc["nodos"]}
    equipos = {}
    for r in doc["relaciones"]:
        if r["tipo"] == "OBSERVED_ON":
            equipos.setdefault(r["origen"], []).append(nombre[r["destino"]])
    return [{"campaign_id": n["id"], "confidence_score": n["props"]["confidence"], "devices": equipos[n["id"]],
             "tactic_names": ["credential-access"]} for n in doc["nodos"] if "Campaign" in n["labels"]]


@REALES
@pytest.mark.parametrize("escenario,cuantas,proximidad", [("apt29-day1", 4, 0.3333), ("apt29-day2", 6, 1.0)])
def test_las_campanas_de_apt29_tienen_todos_los_factores(escenario, cuantas, proximidad):
    contexto = factors.leer_contexto(escenario)
    incidentes = [score.puntuar(c, contexto, MATRIZ) for c in campanas_de(escenario)]
    assert len(incidentes) == cuantas
    assert {i["coverage"] for i in incidentes} == {1.0}
    assert {valores(i)["path_proximity"] for i in incidentes} == {proximidad}
    assert {i["attack_group"] for i in incidentes} == {f"{escenario}/ataque-1"}      # cada día es un solo ataque


@REALES
def test_el_controlador_de_dominio_es_el_activo_critico():
    contexto = factors.leer_contexto("apt29-day2")
    assert factors.asset_criticality(["NEWYORK"], contexto)["value"] == 1.0
    assert factors.asset_criticality(["UTICA"], contexto)["value"] == 0.5
