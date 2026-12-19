"""Pruebas de las métricas con empates, las etiquetas y la sensibilidad. Comprobadas contra la fuerza bruta."""
import itertools

import pytest

from scoring import evaluar

PUNTOS = [3, 3, 3, 2, 2, 1]
REAL = [True, False, False, True, False, True]


def por_fuerza_bruta(medida):
    """Media de `medida(orden de etiquetas)` sobre todas las permutaciones compatibles con los puntos."""
    valores = []
    for p in itertools.permutations(range(len(PUNTOS))):
        if all(PUNTOS[a] >= PUNTOS[b] for a, b in zip(p, p[1:])):
            valores.append(medida([REAL[i] for i in p]))
    return sum(valores) / len(valores)


@pytest.mark.parametrize("k", [1, 2, 3, 4, 5, 6])
def test_precision_en_k_es_la_esperada(k):
    assert evaluar.precision_en(PUNTOS, REAL, k) == pytest.approx(por_fuerza_bruta(lambda o: sum(o[:k]) / k))


def test_rr_es_el_esperado():
    assert evaluar.rr_esperado(PUNTOS, REAL) == pytest.approx(por_fuerza_bruta(lambda o: 1 / (o.index(True) + 1)))


def test_rr_cuando_el_primer_empate_no_tiene_reales():
    assert evaluar.rr_esperado([2, 2, 1], [False, False, True]) == pytest.approx(1 / 3)


def test_auc():
    assert evaluar.auc([2, 1], [True, False]) == 1
    assert evaluar.auc([1, 2], [True, False]) == 0
    assert evaluar.auc([1, 1, 1], [True, False, False]) == 0.5


def test_una_campana_no_esperada_y_sin_revisar_detiene_la_evaluacion(tmp_path):
    verdad, revision = tmp_path / "v.csv", tmp_path / "r.csv"
    verdad.write_text("dataset_id,p1_esperado,p2_esperado,p3_esperado\nD1,1,0,0\n", encoding="utf-8")
    revision.write_text("campaign_id,categoria,dudosa\nb,M,1\n", encoding="utf-8")
    c = lambda i, p: {"campaign_id": i, "pattern_id": p, "dataset_id": "D1"}
    assert evaluar.etiquetas([c("a", "P1"), c("b", "P1")], revision, verdad) == ({"a": True, "b": False}, {"b"})
    with pytest.raises(ValueError, match="sin revisar"):
        evaluar.etiquetas([c("z", "P3")], revision, verdad)


def test_sensibilidad_detecta_un_cambio_de_primero():
    f = lambda a, b: [{"name": "confidence", "value": a}, {"name": "tactic_progress", "value": b}]
    estable = evaluar.sensibilidad({"a": f(0.9, 0.9), "b": f(0.5, 0.5), "c": f(0.1, 0.1)}, evaluar.COMUNES, k=1)
    assert estable["tau_min"] == 1 and estable["cambia_el_primero"] == 0 and estable["solape_top1_min"] == 1
    ajustado = evaluar.sensibilidad({"a": f(0.9, 0.3), "b": f(0.3, 0.88)}, evaluar.COMUNES)
    assert ajustado["cambia_el_primero"] > 0 and ajustado["tau_min"] == -1
