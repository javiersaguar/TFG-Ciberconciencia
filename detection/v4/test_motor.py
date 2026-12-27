"""Pruebas del normalizador y del motor de la v4 con reglas y registros escritos a mano."""
import pytest
from sigma.rule import SigmaRule

from detection.v4.motor import Motor, es_senal
from detection.v4.normalizar import normalizar
from detection.v4.registro import campos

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


POWERSHELL = "Microsoft-Windows-PowerShell/Operational"
BLOQUE = 'Write-Host "a"\r\nGet-Clipboard\n\nPath: C:\\no\\es\\la\\ruta'
MENSAJES = {
    4104: (dict(MessageNumber="1", MessageTotal="2", ScriptBlockText=BLOQUE, ScriptBlockId="0943f7fe", Path=r"C:\a.ps1"),
           "Creating Scriptblock text (1 of 2):\r\n{ScriptBlockText}\r\n\r\nScriptBlock ID: {ScriptBlockId}\r\nPath: {Path}"),
    4103: (dict(Payload='CommandInvocation(Get-Clipboard): "Get-Clipboard"\r\n', ContextInfo="        Host Name = ConsoleHost\r\n        User = x"),
           "{Payload}\r\n\r\nContext:\r\n{ContextInfo}\r\n\r\n\r\nUser Data:\r\n\r\n"),
}


@pytest.mark.parametrize("numero", MENSAJES)
def test_powershell_sin_campos(numero):
    """El recolector de APT29 deja un bloque largo solo en el mensaje. Se lee igual que si trajera los campos."""
    datos, plantilla = MENSAJES[numero]
    comun = dict(EventID=numero, Channel=POWERSHELL, Hostname="pc", TimeCreated="2026-01-01T00:00:00Z")
    solo_mensaje = {**comun, "Message": plantilla.format(**datos)}
    assert {k: v for k, v in campos(solo_mensaje).items() if k in datos} == datos
    assert campos({**solo_mensaje, **datos}) == campos(solo_mensaje)
    for campo in datos:
        assert campos({**solo_mensaje, campo: "otro"})[campo] == "otro"
    campo, categoria = ("ScriptBlockText", "ps_script") if numero == 4104 else ("Payload", "ps_module")
    for evento in (solo_mensaje, {**comun, **datos}):
        assert salta(evento, dict(category=categoria), s={f"{campo}|contains": "get-clipboard"})


def test_powershell_clasico():
    evento = dict(EventID=400, Channel="Windows PowerShell", Hostname="pc", TimeCreated="2026-01-01T00:00:00Z", SourceName="PowerShell",
                  Message="Engine state is changed from None to Available. \r\n\r\nDetails: \r\n\tHostApplication=powershell -ep bypass")
    for forma in (evento, {**evento, "Data": ["Available", "None", "HostApplication=powershell -ep bypass"]}):
        assert salta(forma, dict(category="ps_classic_start"), s={"Data|contains": "hostapplication=powershell -ep"})
        assert not salta(forma, dict(category="ps_classic_provider_start"), s={"Data|contains": "powershell"})


def test_vacio_no_es_ausente():
    """El mapeador de la v2 rellena con vacíos lo que no venía, y «contiene cualquier cosa» también casa con vacío."""
    evento = dict(EventID=4103, Channel=POWERSHELL, Hostname="pc", TimeCreated="2026-01-01T00:00:00Z", Payload="x")
    assert not salta(evento, dict(category="ps_module"), s={"ContextInfo|contains": "*"})
    assert salta({**evento, "ContextInfo": ""}, dict(category="ps_module"), s={"ContextInfo|contains": "*"})


@pytest.mark.parametrize("numero, categoria, campos_evento", [
    (2, "file_change", dict(Image=r"C:\a.exe", TargetFilename=r"C:\b.txt", PreviousCreationUtcTime="2026")),
    (8, "create_remote_thread", dict(SourceImage=r"C:\a.exe", TargetImage=r"C:\lsass.exe", StartModule="-")),
    (9, "raw_access_thread", dict(Image=r"C:\a.exe", Device=r"\Device\Harddisk0\DR0")),
    (18, "pipe_created", dict(Image=r"C:\a.exe", PipeName=r"\lsass")),
    (23, "file_delete", dict(Image=r"C:\a.exe", TargetFilename=r"C:\b.txt", User="pc\\ana")),
])
def test_sysmon_sin_cargar_en_la_v2(numero, categoria, campos_evento):
    evento = dict(EventID=numero, Channel=SYSMON, Hostname="pc", TimeCreated="2026-01-01T00:00:00Z", **campos_evento)
    assert not {"Image", "SourceImage", "TargetFilename"} & normalizar(dict(evento), "prueba", 1)["unmapped"].keys()
    for campo, valor in campos_evento.items():
        assert salta(evento, dict(category=categoria), s={campo: valor})
        assert not salta(evento, dict(category="file_event"), s={campo: valor})


def test_palabra_con_expresion_regular():
    evento = dict(EventID=1000, Channel="Application", Hostname="pc", TimeCreated="2026-01-01T00:00:00Z", SourceName="X",
                  Message="Error 0x80 en a.dll")
    assert salta(evento, dict(service="application"), s={"|re": r"0x\d+ en \w+\.dll"})
    assert not salta(evento, dict(service="application"), s={"|re": r"0x\d+ en \w+\.exe"})
    (_, casados), = motor(dict(service="application"), s={"|re": r"0x\d+"}).detectar(normalizar(dict(evento), "prueba", 1))
    assert casados == {"_palabras_clave": [r"0x\d+"]}   # El analista ve qué ha casado


@pytest.mark.parametrize("fichero, nivel, senal", [
    ("data/x/rules/windows/powershell/a.yml", "low", True), ("data/x/rules/windows/powershell/a.yml", "medium", False),
    ("data/x/rules-threat-hunting/windows/process_creation/a.yml", "informational", True),
    ("data/x/rules/windows/process_creation/a.yml", "low", False), ("detection/rules/windows/a.yml", "low", True),
])
def test_alerta_o_senal(fichero, nivel, senal):
    regla = SigmaRule.from_dict(dict(title="Prueba", id="00000000-0000-4000-8000-000000000001", level=nivel,
                                     logsource=dict(product="windows", category="process_creation"),
                                     detection=dict(s=dict(Image="a"), condition="s")))
    assert es_senal(regla, fichero) is senal


def test_campos_con_espacios():
    evento = {"EventID": 1119, "Channel": "Microsoft-Windows-Windows Defender/Operational", "Hostname": "pc",
              "TimeCreated": "2026-01-01T00:00:00Z", "SourceName": "Microsoft-Windows-Windows Defender",
              "New Value": r"HKLM\X", "Source Name": "Real-Time Protection"}
    regla = {"NewValue|contains": "hklm", "SourceName": "Real-Time Protection", "Provider_Name|endswith": "Windows Defender"}
    assert salta(evento, dict(service="windefend"), s=regla)
