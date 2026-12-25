"""El fichero de la evaluación está al día y sus cuentas cuadran con los resultados publicados."""
import json
from collections import Counter

from api.exportar_evaluacion import DESTINO, construir


def test_el_fichero_esta_al_dia():
    assert json.loads(DESTINO.read_text(encoding="utf-8")) == construir()


def test_la_cadena_de_cada_dia_cuadra_con_sus_acciones():
    e = construir()["acciones"]
    assert len(e["pasos"]) == 140
    for dia in e["dias"]:
        etapas = Counter(p["etapa"] for p in e["pasos"] if p["dia"] == dia["dia"])
        con_registro = etapas["registro"] + etapas["alerta"] + etapas["incidente"]
        assert dia["candidatas"] == sum(etapas.values()) - etapas["omitida"]
        assert dia["con_prueba"] == con_registro + etapas["sin_normalizar"]
        assert dia["normalizadas"] == con_registro
        assert dia["en_incidente"] == etapas["incidente"]
        assert dia["con_alerta"] == sum(p["con_alerta"] for p in e["pasos"] if p["dia"] == dia["dia"])
        assert dia["misma_tecnica"] == sum(p["misma_tecnica"] for p in e["pasos"] if p["dia"] == dia["dia"])


def test_los_incidentes_suman_por_patron():
    c = construir()["campanas"]
    for clave in ("campanas", "correctas", "otro_patron", "ruido", "esperados", "cubiertos"):
        assert c["total"][clave] == sum(p[clave] for p in c["patrones"].values()), clave
    assert c["total"]["campanas"] == sum(c["contraste"].values())


def test_los_presupuestos_se_leen_enteros():
    e = construir()
    assert [(d["dia"], [c["filas"] for c in d["cortes"]]) for d in e["prioridad"]["primeras"]] == [(1, [5, 10, 20, 50]), (2, [5, 10, 20, 50])]
    coste = e["modelos"]["coste"]
    assert {(o["nivel"], o["con"]) for o in coste["opciones"]} == {(n, c) for n in ("medium", "high") for c in ("nada", "anomalias", "volumen")}
    assert len(coste["opciones"]) == 6
    assert all(o[v] <= coste["ventanas"][v] for o in coste["opciones"] for v in coste["ventanas"])


def test_la_cola_de_cada_dia_es_la_de_la_repeticion_que_mas_formo():
    dias = construir()["ritmo"]["dias"]
    # Las dos puntas publicadas en docs/f7-rendimiento.md
    assert [(d["dia"], max(n for _, n in d["cola"])) for d in dias] == [(1, 17_661), (2, 18_863)]
    for d in dias:
        assert len(d["esperas"]) == d["alertas"]
        assert d["publicada"]["p50"] < d["visible"]["p50"] < d["visible"]["p95"] < d["visible"]["p99"] <= d["mas_lenta"]
        # el tiempo avanza y las dos series caben en la misma línea
        segundos = [s for s, _ in d["cola"]]
        assert segundos == sorted(segundos) and d["esperas"][-1][0] <= segundos[-1]
