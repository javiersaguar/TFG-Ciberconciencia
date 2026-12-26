"""Pruebas del normalizador y del motor de la v4 con reglas y registros escritos a mano."""
import pytest
from sigma.rule import SigmaRule

from detection.v4.motor import Motor
from detection.v4.normalizar import normalizar

SYSMON = "Microsoft-Windows-Sysmon/Operational"
WHOAMI = dict(EventID=1, Channel=SYSMON, Hostname="pc", TimeCreated="2026-01-01T00:00:00Z",
              Image=r"C:\Windows\System32\cmd.exe", CommandLine="cmd /c whoami", OriginalFileName="Cmd.Exe",
              Description="Windows Command Processor", IntegrityLevel="High")


def motor(fuente, original=False, condicion="s", **detecciones):
    m = Motor([], original)
    m.anadir(SigmaRule.from_dict(dict(title="Prueba", id="00000000-0000-4000-8000-000000000001", level="low",
                                      logsource=dict(product="windows", **fuente),
                                      detection=dict(detecciones, condition=condicion))), original)
    return m


def salta(evento, fuente, **resto):
    """La regla traducida y la original tienen que coincidir siempre."""
    traducida = bool(motor(fuente, **resto).detectar(normalizar(dict(evento), "prueba", 1)))
    assert traducida == bool(motor(fuente, original=True, **resto).detectar_original(dict(evento)))
    return traducida


@pytest.mark.parametrize("deteccion, esperado", [
    ({"CommandLine|contains": "WHOAMI"}, True),
    ({"CommandLine|contains|cased": "WHOAMI"}, False),
    ({"CommandLine|windash|contains": " -c "}, True),        # La v2 no evaluaba las variantes de guion
    ({"CommandLine|re": "WHOAMI"}, False),
    ({"CommandLine|re|i": "WHOAMI$"}, True),
    ({"CommandLine|startswith": "cmd", "Image|endswith": r"\cmd.exe"}, True),
    ({"Description": "Windows Command Processor"}, True),    # Campos que la v2 perdía
    ({"OriginalFileName": "cmd.exe", "IntegrityLevel": ["High", "System"]}, True),
    ({"ParentImage": None}, True),
    ({"ParentImage|exists": True}, False),
    ({"EventID": 1}, True),
    ({"EventID": 2}, False),
])
def test_valores(deteccion, esperado):
    assert salta(WHOAMI, dict(category="process_creation"), s=deteccion) is esperado


def test_creacion_de_proceso_en_security():
    evento = dict(EventID=4688, Channel="Security", Hostname="pc", TimeCreated="2026-01-01T00:00:00Z",
                  NewProcessName=r"C:\Temp\a.exe", ParentProcessName=r"C:\Windows\explorer.exe")
    regla = {"Image|endswith": r"\a.exe", "ParentImage|endswith": r"\explorer.exe"}
    assert salta(evento, dict(category="process_creation"), s=regla)
    assert not salta(evento, dict(category="file_event"), s=regla)


def test_red():
    evento = dict(EventID=3, Channel=SYSMON, Hostname="pc", TimeCreated="2026-01-01T00:00:00Z", Image=r"C:\a.exe",
                  SourceIsIpv6="false", Initiated="true", DestinationIp="10.0.1.4", DestinationPort=5985)
    fuente = dict(category="network_connection")
    assert salta(evento, fuente, s={"DestinationPort": 5985, "Initiated": "true", "SourceIsIpv6": "false"})
    assert salta(evento, fuente, s={"DestinationIp|cidr": "10.0.0.0/8"})
    assert not salta(evento, fuente, s={"DestinationIp|cidr": "192.168.0.0/16"})


@pytest.mark.parametrize("numero, tipo, categoria, esperado", [
    (12, "CreateKey", "registry_add", True), (12, "CreateKey", "registry_delete", False),
    (12, "DeleteValue", "registry_delete", True), (13, "SetValue", "registry_delete", False),
    (13, "SetValue", "registry_set", True), (13, "SetValue", "registry_event", True),
])
@pytest.mark.parametrize("pisado", [False, True])
def test_registro(numero, tipo, categoria, esperado, pisado):
    """Borrar no es escribir. El recolector de APT29 pisa el tipo con INFO y solo queda en el mensaje."""
    evento = dict(EventID=numero, Channel=SYSMON, Hostname="pc", TimeCreated="2026-01-01T00:00:00Z",
                  EventType="INFO" if pisado else tipo, Image=r"C:\a.exe", TargetObject=r"HKLM\Software\X",
                  Message=f"Registry object added or deleted:\r\nRuleName: -\r\nEventType: {tipo}\r\nUtcTime: -")
    assert salta(evento, dict(category=categoria), s={"TargetObject|contains": "software"}) is esperado


def test_canal_sin_mapeador():
    """Lo que no tiene mapeador propio se conserva como evento base, con todos sus campos."""
    evento = dict(EventID=7045, Channel="System", Hostname="pc", TimeCreated="2026-01-01T00:00:00Z",
                  SourceName="Service Control Manager", ServiceName="X", ImagePath=r"C:\Temp\x.exe")
    regla = {"Provider_Name": "Service Control Manager", "EventID": 7045, "ImagePath|contains": r"\temp" "\\"}
    assert normalizar(dict(evento), "prueba", 1)["class_uid"] == 0
    assert salta(evento, dict(service="system"), s=regla)
    assert not salta(evento, dict(service="security"), s=regla)


def test_palabras_sin_campo():
    evento = dict(EventID=1000, Channel="Application", Hostname="pc", TimeCreated="2026-01-01T00:00:00Z",
                  SourceName="X", Message="Se bloqueó Mimikatz")
    assert salta(evento, dict(service="application"), s=["mimikatz"])
    assert not salta(evento, dict(service="application"), s=["mimikatz"], condicion="not s")


def test_lo_que_no_se_entiende_se_retira():
    m = motor(dict(category="process_creation"), s={"CommandLine|expand": "%usuarios%"})
    assert not m.reglas and len(m.retiradas) == 1
