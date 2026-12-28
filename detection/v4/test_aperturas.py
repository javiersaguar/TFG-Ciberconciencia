"""Una apertura de un objeto cuenta una vez, aunque Windows la anote al pedirla (4656) y al usarla (4663)."""
import pytest

from detection.v4.motor import HORA, Repetidas
from detection.v4.normalizar import normalizar
from detection.v4.test_motor import motor

LSASS = r"\Device\HarddiskVolume1\Windows\System32\lsass.exe"
COMUN = dict(Channel="Security", Hostname="pc", TimeCreated="2026-01-01T00:00:00Z", ObjectName=LSASS,
             ProcessId="0x13c0", HandleId="0xc90", AccessMask="0x10")
PIDE, USA = dict(EventID=4656), dict(EventID=4663)
OTRA = dict(HandleId="0xc9c")


@pytest.fixture(scope="module")
def regla():
    return motor(dict(service="security"), s={"EventID": [4656, 4663], "ObjectName|endswith": r"\lsass.exe"})


def cuentan(regla, *registros):
    """Qué alertas salen. Cada registro es (cambios sobre COMUN, milisegundo)."""
    repetida, salen = Repetidas(), []
    for cambios, ms in registros:
        ocsf = normalizar({k: v for k, v in {**COMUN, **cambios}.items() if v is not None}, cambios.get("dataset", "prueba"), 1)
        (salta, _), = regla.detectar(ocsf)
        salen.append(not repetida(salta.grupo(ocsf), ms))
    return salen


@pytest.mark.parametrize("registros, esperado", [
    pytest.param([(PIDE, 0), (USA, 0)], [1, 0], id="la pareja"),
    pytest.param([(PIDE, 0), (USA, 0), (USA, 900)], [1, 0, 0], id="dos usos de una apertura"),
    pytest.param([(USA, 32), (PIDE, 0)], [1, 0], id="el uso llega antes"),
    pytest.param([(USA, 5), (PIDE, 0), (USA, 6)], [1, 0, 0], id="el uso llega antes y se repite"),
    pytest.param([(USA, 5), (PIDE, 0), (PIDE, 1)], [1, 0, 1], id="el uso llega antes y se abre otra"),
    pytest.param([(PIDE, 0), (USA, 0), (PIDE, 0), (USA, 0)], [1, 0, 1, 0], id="identificador reutilizado"),
    pytest.param([(USA, 9), (PIDE, 8), (USA, 1), (PIDE, 0)], [1, 0, 1, 0], id="reutilizado y al revés"),
    pytest.param([(PIDE, 0), (PIDE, 5)], [1, 1], id="dos peticiones"),
    pytest.param([(USA, 0), (USA, 5)], [1, 1], id="usos sin su petición"),
    pytest.param([(PIDE, 5), (USA, 0)], [1, 1], id="uso anterior a la petición"),
    pytest.param([(PIDE, 0), (USA, HORA-1)], [1, 0], id="menos de una hora"),
    pytest.param([(PIDE, 0), (USA, HORA)], [1, 1], id="una hora"),
    pytest.param([(PIDE, 0), (USA | OTRA, 0)], [1, 1], id="otra apertura"),
    pytest.param([(PIDE, 0), (USA | OTRA, 0), (USA, 0)], [1, 1, 0], id="otra apertura en medio"),
    pytest.param([(PIDE, 0), (USA | dict(ProcessId="0x13c4"), 0)], [1, 1], id="otro proceso"),
    pytest.param([(PIDE, 0), (USA | dict(ObjectName=LSASS.replace("1", "2")), 0)], [1, 1], id="otro objeto"),
    pytest.param([(PIDE, 0), (USA | dict(Hostname="otro"), 0)], [1, 1], id="otro equipo"),
    pytest.param([(PIDE, 0), (USA | dict(dataset="otra"), 0)], [1, 1], id="otra captura"),
])
def test_cuentan(regla, registros, esperado):
    assert cuentan(regla, *registros) == [bool(e) for e in esperado]


@pytest.mark.parametrize("falta", [dict(HandleId="0x0"), dict(HandleId=None), dict(ProcessId=None)])
def test_sin_identificador_no_se_une(regla, falta):
    assert cuentan(regla, (PIDE | falta, 0), (USA | falta, 0)) == [True, True]


def test_dos_reglas_son_dos_alertas(regla):
    otra = motor(dict(service="security"), s={"EventID": 4663})
    (nueva, _), = otra.detectar(ocsf := normalizar({**COMUN, **USA}, "prueba", 1))
    nueva.id = "otra"
    (primera, _), = regla.detectar(pide := normalizar({**COMUN, **PIDE}, "prueba", 1))
    repetida = Repetidas()
    assert not repetida(primera.grupo(pide), 0)
    assert not repetida(nueva.grupo(ocsf), 0)


def test_otros_accesos_no_se_unen():
    """El 4661 también lleva identificador, pero no forma pareja con ningún otro registro."""
    (salta, _), = motor(dict(service="security"), s={"EventID": 4661}).detectar(
        ocsf := normalizar({**COMUN, "EventID": 4661}, "prueba", 1))
    assert salta.grupo(ocsf) is None
