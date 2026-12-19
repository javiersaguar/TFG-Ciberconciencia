"""Pruebas de las señales, la métrica y el criterio del protocolo ataque/normal, contra la fuerza bruta."""
import json
import zipfile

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


def test_precision_media_con_empates():
    puntos, real, peso = np.array([3, 3, 2, 1]), np.array([True, False, True, False]), np.ones(4)
    assert an.precision_media(puntos, real, peso) == pytest.approx(0.5 * 1 / 2 + 0.5 * 2 / 3)


def test_combinada_acaba_entre_cero_y_uno_y_sube_con_la_variedad():
    d = {"t": T, "grupo": GRUPO, "regla": REGLA, "severidad": np.full(N, 0.5), "ataque": np.ones(N, bool)}
    v, a = an.variedad(T, GRUPO, REGLA), an.acumulacion(T, GRUPO)
    x = an.combinada(d, v, a)
    assert (x > 0).all() and (x < 1).all()
    assert (an.combinada(d, v + 1, a) > x).all()


@pytest.mark.parametrize("mejoras, veredicto", [
    ([.2, .2, .1, .3, .15, .25, .12], "se adopta"),
    ([-.01, .2, .1, .3, .15, .25, .12], "se adopta"),                 # pierde en la menor
    ([.02, -.03, .1, .3, .15, .25, .12], "se adopta"),                # pierde en la segunda menor
    ([.02, .04, -.05, .3, .15, .25, .12], "indicio, no se adopta"),   # pierde en la tercera
    ([.01, .02, .03, .04, .011, .012, .013], "indicio, no se adopta"),  # consistente pero irrelevante
    ([-.2, -.2, -.1, -.3, -.15, -.25, -.12], "no se adopta"),
])
def test_criterio_del_protocolo(mejoras, veredicto):
    assert an.decidir(mejoras, [0.1] * 7)["veredicto"] == veredicto


def test_si_sin_ajustar_va_al_reves_no_se_adopta_sin_hablarlo():
    assert "hablarlo" in an.decidir([.2, .21, .1, .3, .15, .25, .12], [-0.1] * 7)["veredicto"]


def test_leer_reparte_las_etiquetas_ambiguas(tmp_path):
    def alerta(descripcion, grupos=("web",), lugar="/var/log/x"):
        return {"rule": {"id": "1", "level": 5, "description": descripcion, "groups": list(grupos)}, "location": lugar,
                "agent": {"ip": "10.0.0.1"}, "@timestamp": "2022-01-21T00:00:01.000000Z"}

    json_, csv_ = tmp_path / "a.zip", tmp_path / "b.zip"
    with zipfile.ZipFile(json_, "w") as z:
        z.writestr("x_wazuh.json", "\n".join(json.dumps(a) for a in [alerta("E")] * 3 + [alerta("I", ("ids",))]))
    with zipfile.ZipFile(csv_, "w") as z:
        z.writestr("alerts_csv/x_alerts.txt", "time,name,ip,host,short,time_label,event_label\n"
                   + "1642723201,Wazuh: E,10.0.0.1,h,s,-,dirb\n" + "1642723201,Wazuh: E,10.0.0.1,h,s,-,-\n" * 2)
    d = an.leer("x", "equipo", json_, csv_)
    assert len(d["t"]) == 3 and d["ataque"].sum() == 1 and d["ambiguas"] == 3
