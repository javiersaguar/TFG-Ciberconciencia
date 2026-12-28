"""Pruebas de las reglas propias con los registros de detection/rules/casos.yml."""
from pathlib import Path
import re
from uuid import UUID

import pytest
import yaml

from detection.v4.lote import CARPETAS, PROPIAS, SIGMA
from detection.v4.motor import DIA, HORA, Motor, NoCompila, nombre as nombre_de, Paso, Repetidas
from detection.v4.normalizar import normalizar

COMUN = dict(Channel="Microsoft-Windows-Sysmon/Operational", Hostname="pc", TimeCreated="2026-01-01T00:00:00.000Z")
CASOS = yaml.safe_load(Path("detection/rules/casos.yml").read_text(encoding="utf-8"))
# En una secuencia, la ficha es el último documento del fichero; los otros son sus pasos.
REGLAS = {f.stem: list(yaml.safe_load_all(f.read_text(encoding="utf-8")))[-1] for f in PROPIAS.glob("*.yml")}


@pytest.fixture(scope="module")
def propias():
    return Motor([PROPIAS]), Motor([PROPIAS], original=True)


def salta(motores, nombre, registros):
    """La traducida y la original tienen que coincidir en cada registro. Una secuencia avisa en el último."""
    traducidas, originales = motores
    memoria, uid, avisos = Repetidas(), REGLAS[nombre]["id"], 0
    for registro in registros if isinstance(registros, list) else [registros]:
        evento = {**COMUN, **registro}
        ocsf = normalizar(dict(evento), "prueba", 1)
        salen = [r for r, _ in traducidas.detectar(ocsf) if r.id == uid]
        assert len(salen) == [r.id for r, _ in originales.detectar_original(dict(evento))].count(uid)
        avisos += sum(not memoria(r.grupo(ocsf), ocsf["time"]) for r in salen)
    return bool(avisos)


def cambiar(ataque, cambio):
    if isinstance(ataque, list):
        return [{**registro, **cambio.get(n, {})} for n, registro in enumerate(ataque, 1)]
    return {**ataque, **cambio}


def mayusculas(ataque):
    if isinstance(ataque, list):
        return [mayusculas(registro) for registro in ataque]
    return {k: v.upper() if isinstance(v, str) else v for k, v in ataque.items()}


def casos(clave):
    return [pytest.param(nombre, cambiar(caso["ataque"], cambio), id=f"{nombre}-{titulo}")
            for nombre, caso in CASOS.items()
            for titulo, cambio in (caso[clave].items() if isinstance(caso[clave], dict) else enumerate(caso[clave]))]


def test_todas_tienen_casos():
    assert CASOS.keys() == REGLAS.keys()


@pytest.mark.parametrize("nombre", CASOS)
def test_ataque(propias, nombre):
    ataque = CASOS[nombre]["ataque"]
    assert salta(propias, nombre, ataque)
    assert salta(propias, nombre, mayusculas(ataque))
    if isinstance(ataque, list):   # Ningún paso avisa sin los anteriores
        assert not any(salta(propias, nombre, ataque[:n]+ataque[n+1:]) for n in range(len(ataque)))


@pytest.mark.parametrize("nombre, registro", casos("evasiones"))
def test_evasion(propias, nombre, registro):
    assert salta(propias, nombre, registro)


@pytest.mark.parametrize("nombre, registro", casos("normal"))
def test_normal(propias, nombre, registro):
    assert not salta(propias, nombre, registro)


@pytest.mark.skipif(not SIGMA.exists(), reason=f"{SIGMA} no se versiona")
def test_lo_que_no_ve_lo_ve_otra():
    motor = Motor(CARPETAS)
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


def test_una_secuencia_avisa_una_vez_por_cada_comienzo():
    memoria, escrito, usado = Repetidas(), (("c", "pc", "regla", "a.exe"), Paso(1, 2, HORA)), (("c", "pc", "regla", "a.exe"), Paso(2, 2, HORA))
    assert [memoria(g, ms) for g, ms in ((usado, 0), (escrito, 1), (usado, 2), (usado, 3), (escrito, 4), (usado, 5))] == [
        True, True, False, True, True, False]


def test_una_secuencia_se_recuerda_su_plazo_y_no_mas():
    memoria = Repetidas()
    memoria.techo = 1
    for valor, plazo, ms in (("larga", 3*DIA, 0), ("corta", 2*HORA, 0), ("de ahora", HORA, 2*DIA)):
        memoria((("c", "pc", "regla", valor), Paso(1, 2, plazo)), ms)
    assert memoria.olvidar() == [("c", "pc", "regla", "corta")]


@pytest.mark.parametrize("orden, esperado", [
    (r"C:\Windows\Temp\Rar.exe", "rar.exe"), (r'"C:\Program Files\A b\svc.exe" -k x.exe', "svc.exe"),
    (r"C:\Program Files\A b\svc.exe -k C:\x.exe", "svc.exe"), (r"%SystemRoot%\PSEXESVC.exe", "psexesvc.exe"),
    (r"\??\C:\Windows\x.sys", "x.sys"), (r"C:\Windows\svc.dat", "svc.dat"), ("System", "system"), ("", "")])
def test_nombre_del_programa(orden, esperado):
    assert nombre_de(orden) == esperado


def test_solo_admite_secuencias_ordenadas(tmp_path):
    texto = (PROPIAS/"secuencia_herramienta_escrita_ejecutada_y_borrada.yml").read_text(encoding="utf-8")
    (tmp_path/"otra.yml").write_text(texto.replace("temporal_ordered", "temporal"), encoding="utf-8")
    with pytest.raises(NoCompila):
        Motor([tmp_path])


def test_las_demas_no_agrupan(propias):
    ataque = {**COMUN, **CASOS["file_event_interprete_escribe_en_windows_temp"]["ataque"]}
    ocsf = normalizar(ataque, "prueba", 1)
    regla, = (r for r, _ in propias[0].detectar(ocsf) if r.paso is None)
    assert regla.grupo(ocsf) is None and not Repetidas()(None, 0)
