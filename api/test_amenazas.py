"""Pruebas de lo que se sabe de los atacantes, sin Neo4j ni ClickHouse."""
import json

import pytest

from api import amenazas, datos, modelos

FICHA = ("[APT29](https://attack.mitre.org/groups/G0016) is threat group.(Citation: UK Gov April 2021) They have operated since 2008 "
         "(Citation: F-Secure The Dukes), often in Europe. " + "Una frase más larga que lo que cabe en el resumen " * 6 + ". Y otra.")
FILAS = {
    amenazas.GRUPOS: [
        {"group_id": "G0016", "name": "APT29", "aliases": ["APT29", "Cozy Bear"], "description": FICHA, "technique_ids": ["T1059.001", "T1003"],
         "software_ids": ["S0002"]},
        {"group_id": "G0500", "name": "Solo campañas", "aliases": None, "description": None, "technique_ids": [], "software_ids": []},
        {"group_id": "G0999", "name": "Sin nada", "aliases": None, "description": None, "technique_ids": [], "software_ids": []}],
    amenazas.CAMPANAS: [
        {"group_id": "G0500", "campaign_id": "C0001", "name": "Una", "first_seen": "2019-08-01T05:00:00.000Z", "last_seen": None,
         "technique_ids": ["T1190"], "software_ids": ["S0154"]}],
    amenazas.LEIDO: [{"group_id": "G0016", "technique_id": "T1566", "confidence": 100, "sentences": 29, "method": "ambos"}],
    amenazas.PROGRAMAS: [
        {"software_id": "S0154", "name": "Cobalt Strike", "tool": False, "indicators": 9, "active_indicators": 2},
        {"software_id": "S0002", "name": "Mimikatz", "tool": True, "indicators": 0, "active_indicators": 0},
        {"software_id": "S9999", "name": "De nadie", "tool": False, "indicators": 0, "active_indicators": 0}],
    amenazas.MITIGACIONES: [{"mitigation_id": "M1026", "name": "Privileged Account Management", "technique_ids": ["T1003", "T1001"]}],
    amenazas.INFORMES: [
        {"report_id": "MS-2020-12-18", "title": "Solorigate", "published": "2020-12-18T00:00:00.000Z", "group_id": "G0016", "technique_ids": ["T1105"]},
        {"report_id": "OTRO", "title": "Sin enlace", "published": "2021-01-01T00:00:00.000Z", "group_id": None, "technique_ids": []}],
    amenazas.TIPOS: [
        {"type": "ip:port", "total": 3, "expired": 3, "newest": "2026-11-06T12:05:07Z", "checked": "2026-12-24T00:00:00Z"},
        {"type": "raro", "total": 1, "expired": 0, "newest": "2026-11-01T00:00:00Z", "checked": "2026-12-24T00:00:00Z"}],
    amenazas.CADUCAN: [
        {"type": "ip:port", "day": "2026-11-06", "total": 1}, {"type": "ip:port", "day": "2026-11-20", "total": 2},
        {"type": "raro", "day": "2026-10-01", "total": 1}],
    amenazas.EJEMPLOS: [{"type": "ip:port", "value": "1.2.3.4:443"}, {"type": "sha256_hash", "value": "ab" * 32}],
    amenazas.FAMILIAS_IOC: [
        {"name": "Cobalt Strike", "total": 3, "expired": 3, "software_id": "S0154"},
        {"name": "Vidar", "total": 1, "expired": 0, "software_id": None}]}
HASH = "a75c85f3b089993e9c042fb82ecb7757e8f460ed8065fc7991caa38a6de0f50c"


def grafo(consulta, **parametros):
    if consulta == amenazas.VALORES:
        return [{"valor": v} for v in (["1.2.3.4:443", "9.9.9.9:80"] if parametros["tipos"] == ["ip:port"] else [HASH])]
    return [dict(f) for f in FILAS[consulta]]


def eventos(sql):
    return [{"valor": v} for v in ([HASH, "b" * 64] if sql == amenazas.HASHES else ["9.9.9.9", "10.0.1.5", "8.8.8.8", "::"])]


def test_la_ficha_se_resume_sin_citas_ni_enlaces():
    assert amenazas.resumir(FICHA) == "APT29 is threat group. They have operated since 2008, often in Europe."
    assert amenazas.resumir(None) == ""


def test_reune_grupos_programas_informes_e_indicadores():
    t = modelos.Threats(**amenazas.construir(grafo, eventos))
    apt29, campanas = t.groups
    assert (apt29.aliases, apt29.technique_ids, apt29.learned[0].method) == (["Cozy Bear"], ["T1003", "T1059.001"], "both")
    # quien solo tiene técnicas por sus campañas también cuenta, y quien no tiene ninguna no
    assert (campanas.group_id, campanas.technique_ids, campanas.software_ids, str(campanas.campaigns[0].first_seen)) == ("G0500", [], ["S0154"], "2019-08-01")
    assert [s.software_id for s in t.software] == ["S0154", "S0002"]
    assert (t.reports[0].url or "").startswith("https://www.microsoft.com/") and t.reports[1].url is None
    i = t.indicators
    assert (i.total, i.expired, str(i.snapshot), i.types[0].days, i.types[1].days) == (4, 3, "2026-11-06", 47, None)
    assert (i.families, i.linked_families, i.linked) == (2, 1, 3)
    # el día en que caduca todavía vale, y la lista acaba cuando no queda ninguno
    assert [t.alive for t in i.types] == [[3, 2, 2, 0], [0, 0]]
    assert i.examples == ["1.2.3.4", "ab" * 32]


def test_cruza_los_hashes_y_solo_las_direcciones_publicas():
    assert amenazas.cruzar(grafo, eventos) == {"hashes": 2, "addresses": 2, "matches": [HASH, "9.9.9.9"]}


def test_sin_eventos_da_el_ultimo_cruce_guardado(monkeypatch, tmp_path):
    guardada = tmp_path / "amenazas.json"
    guardada.write_text(json.dumps({"indicators": {"seen": {"hashes": 7, "addresses": 1, "matches": []}}}))
    monkeypatch.setattr(amenazas, "GUARDADA", guardada)
    assert amenazas.construir(grafo)["indicators"]["seen"]["hashes"] == 7


@pytest.mark.parametrize("valor, valores, prefijo", [
    (" 1.2.3.4 ", ["1.2.3.4"], "1.2.3.4:"), ("1.2.3.4:443", ["1.2.3.4:443"], None), ("Evil.COM", ["Evil.COM", "evil.com"], None)])
def test_una_direccion_sin_puerto_busca_en_todos(valor, valores, prefijo):
    pedido = {}
    amenazas.buscar(lambda consulta, **p: pedido.update(p) or [], valor)
    assert pedido == {"valores": valores, "prefijo": prefijo}


def test_los_informes_del_grafo_tienen_su_enlace():
    assert len(amenazas.URLS) == 15 and all(u.startswith(i[3:].replace("-", "/")) for i, u in amenazas.URLS.items())


def test_no_se_vuelve_a_resumir_en_cada_peticion(monkeypatch):
    veces, reloj = [], [0]
    monkeypatch.setattr(datos.amenazas, "construir", lambda *a: veces.append(a) or {"vez": len(veces)})
    monkeypatch.setattr(datos.time, "monotonic", lambda: reloj[0])
    almacen = datos.Almacen()
    assert [almacen.amenazas()["vez"], almacen.amenazas()["vez"]] == [1, 1]
    reloj[0] = datos.VALIDEZ_AMENAZAS_S + 1
    assert almacen.amenazas()["vez"] == 2
    # cruzar con los eventos siempre se hace de nuevo
    assert almacen.amenazas(cruzar=True)["vez"] == 3
