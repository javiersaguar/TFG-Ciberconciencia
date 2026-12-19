"""Pruebas de las filas, la medida y el criterio del protocolo de Windows, contra la fuerza bruta."""
import itertools
import json
import zipfile

import numpy as np
import pytest
from scipy.stats import wilcoxon

from scoring import filas_windows as fw

AZAR = np.random.default_rng(11)
N = 150
T = np.sort(AZAR.integers(0, 60_000, N)).astype(float)
GRUPO = AZAR.choice(["a", "b"], N)
REGLA = AZAR.choice(["r1", "r2", "r3"], N)


def conjunto(alertas):
    """[(segundo, equipo, regla, severidad, ataque)] -> columnas."""
    t, g, r, s, y = map(np.array, zip(*sorted(alertas)))
    return {"t": t.astype(float), "grupo": g, "regla": r, "nombre": r, "severidad": s.astype(float), "ataque": y.astype(bool)}


def test_una_fila_no_tiene_huecos_de_mas_de_una_hora():
    k = fw.episodios(T, GRUPO, REGLA)
    for g, r in itertools.product("ab", ("r1", "r2", "r3")):
        i = np.flatnonzero((GRUPO == g) & (REGLA == r))
        for a, b in zip(i, i[1:]):
            assert (k[a] == k[b]) == (T[b] - T[a] <= 3600)
    for fila in range(k.max() + 1):
        assert len(set(zip(GRUPO[k == fila], REGLA[k == fila]))) == 1


def test_una_hora_justa_sigue_en_la_misma_fila():
    assert fw.episodios([0, 3600, 7201], ["a"] * 3, ["r"] * 3).tolist() == [0, 0, 1]


def test_variedad_pasada_no_mira_hacia_delante():
    esperada = [sum(max([max(0, 1 - (T[i] - T[j]) / 3600) for j in range(N)
                         if REGLA[j] == r and GRUPO[j] == GRUPO[i] and T[j] <= T[i]], default=0) for r in np.unique(REGLA))
                for i in range(N)]
    assert fw.variedad_pasada(T, GRUPO, REGLA) == pytest.approx(esperada)
    assert fw.variedad_pasada([0, 900], ["a", "a"], ["r", "s"]).tolist() == [1, 1.75]


def test_la_fila_toma_el_maximo_y_cuenta_sus_alertas():
    d = conjunto([(0, "a", "r", .5, 0), (1800, "a", "r", .5, 1), (1800, "a", "s", .25, 0), (90_000, "a", "r", .5, 0)])
    f = fw.filas(d)
    assert f["alertas"].tolist() == [2, 1, 1] and f["de_ataque"].tolist() == [1, 0, 0]
    assert f["variedad"].tolist() == [2, 1, 2] and f["severidad"].tolist() == [.5, .5, .25]
    assert f["dia"].tolist() == [0, 1, 0] and f["regla"].tolist() == ["r", "r", "s"]
    assert fw.filas(d, media=True)["variedad"].tolist() == [1.5, 1, 2]


def test_la_fila_es_del_dia_de_su_primera_alerta_de_ataque():
    d = conjunto([(86_400 - 600, "a", "r", .5, 0), (86_400 + 600, "a", "r", .5, 1)])
    assert fw.casos(fw.filas(d)) == [(1, "a")]


def test_escondida_es_la_que_tiene_mayoria_de_normales():
    d = conjunto([(i, "a", "r", .5, i == 0) for i in range(3)] + [(i, "a", "s", .5, i == 0) for i in range(2)])
    f = fw.filas(d)
    assert f["regla"][fw.escondidas(f)].tolist() == ["r"]


def test_cada_caso_se_compara_con_todas_las_normales():
    f = {"ataque": np.array([1, 1, 0, 0, 1], bool), "dia": np.array([0, 0, 0, 5, 1]), "grupo": np.array(list("aabbb")),
         "x": np.array([3, 1, 2, 0, 0.])}
    assert fw.casos(f) == [(0, "a"), (1, "b")]
    assert fw.auc_por_caso(f, "x").tolist() == [.75, .25]


def test_una_fila_normal_larguisima_puede_subir_con_el_ataque():
    """El riesgo del protocolo: se queda con la variedad del momento del ataque."""
    d = conjunto([(i * 1800, "a", "ruido", .5, 0) for i in range(400)]
                 + [(36_000 + i, "a", f"ataque{i}", .5, 1) for i in range(5)])
    f = fw.filas(d)
    assert len(f["ataque"]) == 6 and f["variedad"][~f["ataque"]] == pytest.approx(f["variedad"].max(), abs=.02)


@pytest.mark.parametrize("n", [6, 9, 14])
def test_wilcoxon_coincide_con_scipy_sin_empates(n):
    d = AZAR.normal(.3, 1, n)
    assert fw.wilcoxon_exacta(d)[0] == pytest.approx(wilcoxon(d, method="exact").pvalue)


def test_wilcoxon_con_empates_y_ceros():
    assert fw.wilcoxon_exacta([.1] * 6 + [0, 0])[0] == pytest.approx(2 / 64)
    assert fw.wilcoxon_exacta([.1] * 5)[0] == pytest.approx(.0625)
    assert fw.wilcoxon_exacta([0, 0])[0] == 1


@pytest.mark.parametrize("mejoras, junta, escondidas, veredicto", [
    ([.2] * 6, .1, 0, "se adopta"),
    ([.2] * 5, .1, 0, "indicio, no se adopta"),
    ([.01] * 8, .1, 0, "indicio, no se adopta"),
    ([-.2] * 8, -.1, 0, "no se adopta"),
    ([.2] * 6, -.1, 0, "cumple, pero hay que hablarlo antes: todas las filas juntas van al revés"),
    ([.2] * 6, .1, 2, "cumple, pero hay que hablarlo antes: 2 alertas de ataque escondidas"),
])
def test_criterio_del_protocolo(mejoras, junta, escondidas, veredicto):
    assert fw.decidir(mejoras, junta, escondidas)["veredicto"] == veredicto


def test_lo_mas_alto_reparte_los_empates():
    assert fw.en_lo_mas_alto([9, 5, 5, 5, 5] + [1] * 15, [3, 2, 0, 0, 0] + [1] * 15) == pytest.approx(3 + 2 / 4)
    assert fw.en_lo_mas_alto(np.arange(100), np.ones(100)) == pytest.approx(10)


def test_primer_puesto_con_empates():
    puntos, real = np.array([5, 3, 3, 3, 1.]), np.array([0, 1, 0, 1, 1], bool)
    ordenes = [min(o.index(x) for x in (1, 3)) + 2 for o in map(list, itertools.permutations((1, 2, 3)))]
    assert fw.primer_puesto(puntos, real) == pytest.approx(np.mean(ordenes))


def test_leer(tmp_path):
    def alerta(t, real):
        return {"metadata": {"misuse": real}, "full_alert": {},
                "features": {"timestamp": t, "hostname": "H", "rule_id": "x", "rule_name": "X", "rule_level": "high"}}

    ruta = tmp_path / "a.zip"
    with zipfile.ZipFile(ruta, "w") as z:
        z.writestr("a.jsonl", "\n".join(json.dumps(a) for a in (alerta("2025-01-06T11:00:05.905Z", True),
                                                                alerta("2025-01-06T11:00:04Z", False))) + "\n")
    d = fw.leer(ruta)
    assert d["ataque"].tolist() == [False, True] and d["severidad"].tolist() == [.75, .75]
    with zipfile.ZipFile(ruta, "w") as z:
        z.writestr("a.jsonl", "\n".join(json.dumps(alerta("2025-01-06T11:00:05Z", x)) for x in ("yes", "unknown - x", "no")))
    assert sorted(fw.leer(ruta)["ataque"].tolist()) == [False, True]
    with zipfile.ZipFile(ruta, "w") as z:
        z.writestr("a.jsonl", json.dumps(alerta("2025-01-06T11:00:05Z", "quizá")))
    with pytest.raises(KeyError):
        fw.leer(ruta)
