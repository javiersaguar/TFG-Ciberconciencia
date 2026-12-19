"""Pruebas de las señales y de la métrica del protocolo ataque/normal, contra la fuerza bruta."""
import numpy as np
import pytest

from scoring import ataque_normal as an

AZAR = np.random.default_rng(7)
N = 200
T = np.sort(AZAR.integers(0, 20_000, N)).astype(float)
GRUPO = AZAR.choice(["a", "b", "c"], N)
REGLA = AZAR.choice(["r1", "r2", "r3", "r4"], N)


def cercania(i, j, radio):
    return max(0.0, 1 - abs(T[i] - T[j]) / radio) if GRUPO[i] == GRUPO[j] else 0.0


def test_variedad_es_la_de_la_definicion():
    esperada = [sum(max(cercania(i, j, 1800) for j in range(N) if REGLA[j] == r) for r in np.unique(REGLA))
                for i in range(N)]
    assert an.variedad(T, GRUPO, REGLA) == pytest.approx(esperada)


def test_acumulacion_es_la_de_la_definicion():
    esperada = [sum(cercania(i, j, 600) for j in range(N)) for i in range(N)]
    assert an.acumulacion(T, GRUPO, radio=600) == pytest.approx(esperada, abs=1e-5)


def test_una_alerta_sola_vale_uno():
    assert an.variedad([5], ["a"], ["r"]).tolist() == [1]
    assert an.acumulacion([5], ["a"]).tolist() == [1]


def test_repetir_la_misma_regla_no_da_variedad_pero_si_acumulacion():
    assert an.variedad([0, 0, 0], ["a"] * 3, ["r"] * 3).tolist() == [1, 1, 1]
    assert an.acumulacion([0, 0, 0], ["a"] * 3).tolist() == [3, 3, 3]


def test_no_importa_el_orden_de_entrada():
    p = AZAR.permutation(N)
    assert an.variedad(T[p], GRUPO[p], REGLA[p]) == pytest.approx(an.variedad(T, GRUPO, REGLA)[p])
    assert an.acumulacion(T[p], GRUPO[p]) == pytest.approx(an.acumulacion(T, GRUPO)[p])


@pytest.mark.parametrize("con_peso", [False, True])
def test_auc_con_empates_y_pesos(con_peso):
    puntos, real = AZAR.integers(0, 6, 60), AZAR.random(60) < 0.4
    peso = AZAR.random(60) if con_peso else np.ones(60)
    arriba = total = 0.0
    for i in np.flatnonzero(real):
        for j in np.flatnonzero(~real):
            total += peso[i] * peso[j]
            arriba += peso[i] * peso[j] * ((puntos[i] > puntos[j]) + 0.5 * (puntos[i] == puntos[j]))
    assert an.auc(puntos, real, peso if con_peso else None) == pytest.approx(arriba / total)


def test_todas_las_reglas_pesan_lo_mismo():
    peso = an.peso_por_regla(np.array(["x"] * 99 + ["y"]))
    assert peso[:99].sum() == pytest.approx(1) and peso[99] == 1
