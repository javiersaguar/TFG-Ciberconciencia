"""Pruebas de la agrupación de alertas en filas, sin base de datos."""
from datetime import datetime, timezone

import numpy as np
import pytest

from scoring import cargar_alertas as ca
from scoring import filas_windows as fw

AHORA = datetime(2026, 12, 20, tzinfo=timezone.utc)
AZAR = np.random.default_rng(3)


def alerta(id_, segundo, regla="r1", equipo="PC1", captura="D", nivel="high", tecnicas=("T1003",)):
    return {"alert_id": id_, "dataset_id": captura, "device_hostname": equipo, "ms": int(segundo * 1000), "rule_id": regla,
            "rule_title": f"Regla {regla}", "rule_level": nivel, "technique_ids": list(tecnicas)}


def por_regla(filas):
    return {f["rule_id"]: f for f in filas}


def test_junta_las_repetidas_y_explica_la_variedad():
    filas = por_regla(ca.construir(
        [alerta("a", 0), alerta("b", 900, tecnicas=("T1055",)), alerta("c", 900, "r2"), alerta("d", 1800, "r3")],
        {"b": {"i2"}, "a": {"i1"}}, AHORA))
    r1 = filas["r1"]
    assert (r1["alert_count"], r1["alert_ids"], r1["incident_ids"]) == (2, ["a", "b"], ["i1", "i2"])
    assert r1["variety"] == pytest.approx(1 + 1 + .5) and r1["peak_at"].minute == 15
    assert r1["nearby_rules"] == ["Regla r2", "Regla r3"]            # la más cercana, primero
    assert r1["technique_ids"] == ["T1003", "T1055"] and r1["severity_id"] == 4
    assert (r1["first_seen"].minute, r1["last_seen"].minute) == (0, 15)


def test_una_alerta_sola_no_tiene_reglas_alrededor():
    f, = ca.construir([alerta("a", 0)], {}, AHORA)
    assert f["variety"] == 1 and f["nearby_rules"] == [] and f["incident_ids"] == []


def test_dos_capturas_con_el_mismo_equipo_no_se_mezclan():
    filas = ca.construir([alerta("a", 0, captura="D"), alerta("b", 0, "r2", captura="E")], {}, AHORA)
    assert [f["variety"] for f in filas] == [1, 1]


def test_el_identificador_no_depende_del_orden_ni_de_la_carga():
    alertas = [alerta(str(i), s, r) for i, (s, r) in enumerate([(0, "r1"), (10_000, "r1"), (50, "r2")])]
    ids = lambda x, cuando: {f["row_id"] for f in ca.construir(x, {}, cuando)}
    assert len(ids(alertas, AHORA)) == 3 and ids(alertas, AHORA) == ids(alertas[::-1], datetime.now(timezone.utc))


def test_da_lo_mismo_que_el_codigo_del_protocolo():
    n = 300
    t, g, r = AZAR.integers(0, 80_000, n), AZAR.choice(["a", "b", "c"], n), AZAR.choice(["r1", "r2", "r3", "r4"], n)
    filas = ca.construir([alerta(str(i), t[i], r[i], g[i]) for i in range(n)], {}, AHORA)
    f = fw.filas({"t": t.astype(float), "grupo": g, "regla": r, "nombre": r, "severidad": np.zeros(n), "ataque": np.zeros(n, bool)})
    clave = lambda equipo, regla, inicio, alertas, variedad: (str(equipo), str(regla), float(inicio), int(alertas), round(float(variedad), 6))
    assert sorted(clave(x["device_hostname"], x["rule_id"], x["first_seen"].timestamp(), x["alert_count"], x["variety"]) for x in filas) \
        == sorted(clave(*x) for x in zip(f["grupo"], f["regla"], f["inicio"], f["alertas"], f["variedad"]))
    assert sorted(i for x in filas for i in x["alert_ids"]) == sorted(str(i) for i in range(n))


def test_sin_alertas():
    assert ca.construir([], {}, AHORA) == []
