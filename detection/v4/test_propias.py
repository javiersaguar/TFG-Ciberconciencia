"""Pruebas de las reglas propias con los registros de detection/rules/casos.yml."""
from pathlib import Path
import re
from uuid import UUID

import pytest
import yaml

from detection.v4.lote import DE_SIGMA, PROPIAS, SIGMA
from detection.v4.motor import HORA, Motor, Repetidas
from detection.v4.normalizar import normalizar

COMUN = dict(Channel="Microsoft-Windows-Sysmon/Operational", Hostname="pc", TimeCreated="2026-01-01T00:00:00Z")
CASOS = yaml.safe_load(Path("detection/rules/casos.yml").read_text(encoding="utf-8"))
REGLAS = {f.stem: yaml.safe_load(f.read_text(encoding="utf-8")) for f in PROPIAS.glob("*.yml")}


@pytest.fixture(scope="module")
def propias():
    return Motor([PROPIAS]), Motor([PROPIAS], original=True)


def salta(motores, nombre, registro):
    """La traducida y la original tienen que coincidir."""
    traducidas, originales = motores
    evento, uid = {**COMUN, **registro}, REGLAS[nombre]["id"]
    traducida = uid in {r.id for r, _ in traducidas.detectar(normalizar(dict(evento), "prueba", 1))}
    assert traducida == (uid in {r.id for r, _ in originales.detectar_original(dict(evento))})
    return traducida


def casos(clave):
    return [pytest.param(nombre, {**caso["ataque"], **cambio}, id=f"{nombre}-{titulo}")
            for nombre, caso in CASOS.items()
            for titulo, cambio in (caso[clave].items() if isinstance(caso[clave], dict) else enumerate(caso[clave]))]


def test_todas_tienen_casos():
    assert CASOS.keys() == REGLAS.keys()


@pytest.mark.parametrize("nombre", CASOS)
def test_ataque(propias, nombre):
    ataque = CASOS[nombre]["ataque"]
    assert salta(propias, nombre, ataque)
    assert salta(propias, nombre, {k: v.upper() if isinstance(v, str) else v for k, v in ataque.items()})


@pytest.mark.parametrize("nombre, registro", casos("evasiones"))
def test_evasion(propias, nombre, registro):
    assert salta(propias, nombre, registro)


@pytest.mark.parametrize("nombre, registro", casos("normal"))
def test_normal(propias, nombre, registro):
    assert not salta(propias, nombre, registro)


@pytest.mark.skipif(not SIGMA.exists(), reason=f"{SIGMA} no se versiona")
def test_lo_que_no_ve_lo_ve_otra():
    motor = Motor(DE_SIGMA)
    for caso in CASOS.values():
        for otra in caso.get("la_ve_otra", {}).values():
            salen = motor.detectar(normalizar({**COMUN, **otra["registro"]}, "prueba", 1))
            assert otra["regla"] in {r.sigma.title for r, _ in salen if not r.senal}


@pytest.mark.parametrize("nombre", REGLAS)
def test_ficha(nombre):
    """Lo que hace falta para defender una regla: de dónde sale, qué técnica es y cuándo se equivoca."""
    regla = REGLAS[nombre]
    UUID(regla["id"])
    assert regla["level"] in ("low", "medium", "high", "critical")
    assert regla["description"] and regla["falsepositives"]
    assert any(re.match(r"https://attack\.mitre\.org/techniques/T", r) for r in regla["references"])
    assert any(re.match(r"attack\.t\d", t) for t in regla["tags"])


def test_agrupa_la_misma_conexion_una_hora(propias):
    ataque = {**COMUN, **CASOS["net_connection_carpeta_escribible_puerto_no_web"]["ataque"]}

    def grupo(**cambios):
        ocsf = normalizar({**ataque, **cambios}, "prueba", 1)
        return next(r for r, _ in propias[0].detectar(ocsf)).grupo(ocsf)
    repetida, mismo = Repetidas(), grupo()
    assert not repetida(mismo, 0)
    assert repetida(grupo(SourcePort="50001"), HORA-1)
    assert not repetida(mismo, HORA)
    for cambio in (dict(ProcessGuid="{2}"), dict(DestinationIp="203.0.113.8"), dict(DestinationPort="4445"), dict(Hostname="otro")):
        assert not repetida(grupo(**cambio), HORA)


def test_las_demas_no_agrupan(propias):
    ataque = {**COMUN, **CASOS["file_event_interprete_escribe_en_windows_temp"]["ataque"]}
    ocsf = normalizar(ataque, "prueba", 1)
    (regla, _), = propias[0].detectar(ocsf)
    assert regla.grupo(ocsf) is None and not Repetidas()(None, 0)
