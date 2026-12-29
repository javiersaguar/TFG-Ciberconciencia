"""Pruebas del normalizador y del motor de la v4 con reglas y registros escritos a mano."""
import io

import pytest
from sigma.rule import SigmaRule
from sigma.types import SigmaNumber, SigmaString

from detection.v4 import xml_windows
from detection.v4.motor import FILTROS, SENALES, Motor, alternativas, valor
from detection.v4.normalizar import normalizar
from detection.v4.registro import campos, de_sysmon
from detection.v4.tabla import CLASES
from detection.v4.winlogbeat import aplanar
from pipeline.normalize.registry import UnmappedEvent

SYSMON = "Microsoft-Windows-Sysmon/Operational"
WHOAMI = dict(EventID=1, Channel=SYSMON, Hostname="pc", TimeCreated="2026-01-01T00:00:00Z",
              Image=r"C:\Windows\System32\cmd.exe", CommandLine="cmd /c whoami", OriginalFileName="Cmd.Exe",
              Description="Windows Command Processor", IntegrityLevel="High")


def motor(fuente, original=False, condicion="s", uid="00000000-0000-4000-8000-000000000001", nivel="low", fichero="", **detecciones):
    m = Motor([], original)
    m.anadir(SigmaRule.from_dict(dict(title="Prueba", id=uid, level=nivel, logsource=dict(product="windows", **fuente),
                                      detection=dict(detecciones, condition=condicion))), original, fichero)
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
    evento = dict(EventID=7036, Channel="System", Hostname="pc", TimeCreated="2026-01-01T00:00:00Z",
                  SourceName="Service Control Manager", param1="Windows Defender", param2="stopped")
    regla = {"Provider_Name": "Service Control Manager", "EventID": 7036, "param1|contains": "defender"}
    assert normalizar(dict(evento), "prueba", 1)["class_uid"] == 0
    assert salta(evento, dict(service="system"), s=regla)
    assert not salta(evento, dict(service="security"), s=regla)


@pytest.mark.parametrize("canal, servicio, numero, orden", [
    ("System", "system", 7045, "ImagePath"), ("Security", "security", 4697, "ServiceFileName")])
def test_servicio_nuevo(canal, servicio, numero, orden):
    evento = {"EventID": numero, "Channel": canal, "Hostname": "pc", "TimeCreated": "2026-01-01T00:00:00Z",
              "ServiceName": "X", orden: r"C:\Temp\x.exe"}
    ocsf = normalizar(dict(evento), "prueba", 1)
    assert (ocsf["type_uid"], ocsf["category_uid"], ocsf["type_name"]) == (20100401, 1, "Windows Service Activity: Create")
    assert ocsf["win_service"] == {"name": "X", "cmd_line": r"C:\Temp\x.exe"} and not ocsf["unmapped"]
    assert salta(evento, dict(service=servicio), s={"EventID": numero, f"{orden}|contains": r"\temp" "\\"})
    # Sin número de evento, la regla mira todo el canal y no debe contar el mismo registro dos veces.
    assert len(motor(dict(service=servicio), s={"ServiceName": "x"}).detectar(ocsf)) == 1
    assert salta(evento, dict(service=servicio), s={"ServiceName": "otro"}, condicion="not s")
    assert not salta(evento, dict(service=servicio), s={"ServiceName": "x"}, condicion="not s")


def test_no_se_repite_el_trabajo(monkeypatch):
    """Dos registros iguales en lo que miran las reglas se evalúan una vez. Una regla de palabras mira todo el registro."""
    m = motor(dict(category="process_creation"), s={"Image|endswith": "cmd.exe"})
    assert m.detectar(normalizar(dict(WHOAMI), "prueba", 1))   # Una regla añadida después también cuenta
    m.anadir(SigmaRule.from_dict(dict(title="Palabra", id="00000000-0000-4000-8000-000000000002", level="low",
                                      logsource=dict(product="windows"), detection=dict(s=["mimikatz"], condition="s"))), False)
    veces, evaluar = [], type(m.reglas["00000000-0000-4000-8000-000000000001"][0]).evaluar
    monkeypatch.setattr("detection.v4.motor.Regla.evaluar", lambda r, v: veces.append(r.summary["rule_title"]) or evaluar(r, v))

    def salen(**cambios):
        veces.clear()
        return [(r.summary["rule_title"], casados) for r, casados in m.detectar(normalizar({**WHOAMI, **cambios}, "prueba", 1))]
    primera = salen(CommandLine="uno")
    assert [t for t, _ in primera] == ["Prueba"] and len(veces) == 2
    primera[0][1]["borrado"] = "sí"   # Quien recibe el resultado puede cambiarlo sin estropear el siguiente
    assert salen(CommandLine="otro") == [("Prueba", {k: v for k, v in primera[0][1].items() if k != "borrado"})] and veces == ["Palabra"]
    assert [t for t, _ in salen(CommandLine="mimikatz")] == ["Prueba", "Palabra"]
    assert not salen(CommandLine="uno", Image=r"C:\otro.exe") and len(veces) == 2
    monkeypatch.setattr("detection.v4.motor.RECUERDA", 1)
    salen(Image=r"C:\tres.exe")
    assert len(m.vistos) == 1 and salen(CommandLine="uno")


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
    (4, "sysmon_status", dict(State="Stopped")),
    (6, "driver_load", dict(ImageLoaded=r"C:\malo.sys", Hashes="SHA1=AA,MD5=BB", Signed="false")),
    (15, "create_stream_hash", dict(Image=r"C:\a.exe", TargetFilename=r"C:\b.exe:Zone.Identifier", Contents="x", Hash="MD5=BB")),
    (16, "sysmon_status", dict(Configuration=r"C:\c.xml")),
    (17, "pipe_created", dict(Image=r"C:\a.exe", PipeName=r"\lsass", ProcessId="8")),
    (19, "wmi_event", dict(Name=' "x"', Query=' "SELECT"')),
    (20, "wmi_event", dict(Destination=' "powershell -e AA"', User="pc\\ana")),
    (21, "wmi_event", dict(Consumer="x", Filter="y")),
    (22, "dns_query", dict(Image=r"C:\a.exe", QueryName="x.example", QueryResults="10.0.0.1;")),
    (25, "process_tampering", dict(Image=r"C:\a.exe", Type="Image is replaced", ProcessId="8")),
    (26, "file_delete", dict(Image=r"C:\a.exe", TargetFilename=r"C:\b.txt", IsExecutable="false")),
    (29, "file_executable_detected", dict(Image=r"C:\a.exe", TargetFilename=r"C:\b.exe")),
    (255, "sysmon_error", dict(Description="Failed to open", ID="x")),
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


NUEVA, RUIDOSA = SENALES["nuevas"][0], next(iter(SENALES["reglas"].keys() - set(SENALES["nuevas"])), None)


@pytest.mark.parametrize("fichero, nivel, uid, senal, evidencia", [
    ("data/x/rules/windows/powershell/a.yml", "low", None, True, False),
    ("data/x/rules/windows/powershell/a.yml", "medium", None, False, True),
    ("data/x/rules-threat-hunting/windows/process_creation/a.yml", "informational", None, True, False),
    ("data/x/rules/windows/process_creation/a.yml", "low", None, True, True),      # La v2 la cargaba: baja, pero acompaña
    ("data/x/rules/windows/process_creation/a.yml", "high", None, False, True),
    ("data/x/rules/windows/process_creation/a.yml", "low", NUEVA, True, False),
    ("data/x/rules/windows/registry/registry_set/a.yml", "high", RUIDOSA, True, True),
    ("detection/rules/windows/a.yml", "low", None, True, False),
])
def test_alerta_o_senal(fichero, nivel, uid, senal, evidencia):
    m = motor(dict(category="process_creation"), nivel=nivel, fichero=fichero, s=dict(Image="a"),
              **({"uid": uid} if uid else {}))
    (regla,), = [rs[:1] for rs in m.reglas.values()]
    assert (regla.senal, regla.evidencia) == (senal, evidencia)


def test_campos_con_espacios():
    evento = {"EventID": 1119, "Channel": "Microsoft-Windows-Windows Defender/Operational", "Hostname": "pc",
              "TimeCreated": "2026-01-01T00:00:00Z", "SourceName": "Microsoft-Windows-Windows Defender",
              "New Value": r"HKLM\X", "Source Name": "Real-Time Protection"}
    regla = {"NewValue|contains": "hklm", "SourceName": "Real-Time Protection", "Provider_Name|endswith": "Windows Defender"}
    assert salta(evento, dict(service="windefend"), s=regla)


def test_clases_nuevas():
    for (canal, numero), clase in CLASES.items():
        ocsf = normalizar(dict(EventID=numero, Channel=canal, Hostname="pc", TimeCreated="2026-01-01T00:00:00Z", ProcessId="0"),
                          "prueba", 1)
        assert ocsf["type_uid"] == clase["clase"]*100+clase["actividad"] and ocsf["type_name"] == clase["nombre"]
        assert ocsf.get("status_id") == (2 if numero in (27, 28) else None)   # Lo que Sysmon impide no ha ocurrido
    with pytest.raises(UnmappedEvent):
        normalizar(dict(EventID=24, Channel=SYSMON, Hostname="pc", TimeCreated="2026-01-01T00:00:00Z"), "prueba", 1)


def test_nombre_y_proceso():
    ocsf = normalizar(dict(EventID=15, Channel=SYSMON, Hostname="pc", TimeCreated="2026-01-01T00:00:00Z", ProcessId="8",
                           Image=r"C:\Temp\a.exe", TargetFilename=r"C:\b.exe:Zone.Identifier"), "prueba", 1)
    assert ocsf["actor"]["process"] == {"name": "a.exe", "pid": 8, "file": {"path": r"C:\Temp\a.exe"}}
    assert ocsf["file"]["name"] == "b.exe:Zone.Identifier"


def test_reglas_del_canal_de_sysmon():
    """Piden el evento por su número, y sus campos están donde los deja ese evento."""
    evento = dict(EventID=27, Channel=SYSMON, Hostname="pc", TimeCreated="2026-01-01T00:00:00Z", Image=r"C:\a.exe")
    assert salta(evento, dict(service="sysmon"), s={"EventID": 27, "Image|endswith": "a.exe"})
    assert not salta(evento, dict(service="sysmon"), s={"EventID": 28, "Image|endswith": "a.exe"})


def test_wmi_solo_en_el_mensaje():
    evento = dict(EventID=20, Channel=SYSMON, Hostname="pc", TimeCreated="2026-01-01T00:00:00Z", EventType="INFO",
                  Message="WmiEventConsumer activity detected:\r\nRuleName: -\r\nEventType: WmiConsumerEvent\r\n"
                          "UtcTime: 2026-01-01 00:00:00.000\r\nOperation: Created\r\nDestination:  \"powershell\r\n-e AA\"")
    for destino in ("powershell", "-e aa"):
        assert salta(evento, dict(category="wmi_event"), s={"Destination|contains": destino, "EventType": "WmiConsumerEvent"})
    assert "UtcTime" not in campos(evento)   # La hora la pone el evento, venga de donde venga
    assert salta({**evento, "Operation": "x"}, dict(category="wmi_event"), s={"Destination": None})   # Sus campos mandan


def test_mensaje_de_sysmon():
    assert de_sysmon("Dns query:\r\nRuleName: -\r\nQueryName: a.b\r\nCommandLine: x\r\n  y: z\r\nUser:") == {
        "RuleName": "-", "QueryName": "a.b", "CommandLine": "x\n  y: z", "User": ""}
    assert de_sysmon(None) == {}


HIJO = ('"C:\\Python37\\python.exe" "-B" "-c" "from multiprocessing.spawn import spawn_main; spawn_main(parent_pid=6476, pipe_handle=2120)" '
        '"--multiprocessing-fork"')
SERVICIO = r"C:\Program Files (x86)\Faronics\Deep Freeze\Install C-0\DFServ.exe"


@pytest.mark.parametrize("numero, legitimo, ajeno", [
    (1, dict(ParentImage=SERVICIO), dict(ParentImage=r"C:\Users\ana\DFServ.exe")),
    (1, dict(CommandLine=HIJO), dict(CommandLine=HIJO.replace("spawn_main(", "malo(); spawn_main("))),
    (13, dict(Image=SERVICIO, TargetObject=r"HKLM\System\CurrentControlSet\Control\CrashControl\LogEvent"),
         dict(Image=SERVICIO, TargetObject=r"HKLM\System\CurrentControlSet\Control\CrashControl\CrashDumpEnabled")),
    (13, dict(Image=r"c:\windows\system32\svchost.exe", TargetObject=r"HKU\S-1\X\CurrentVersion\Group Policy\Scripts\Logon\0\Script"),
         dict(Image=r"C:\Windows\System32\svchost.exe", TargetObject=r"HKU\S-1\X\CurrentVersion\Run\malo")),
    (13, dict(Image=r"C:\Windows\Sysmon64.exe"), dict(Image=r"C:\Windows\Temp\Sysmon64.exe")),
])
def test_filtros(numero, legitimo, ajeno):
    """Un filtro quita un programa por su ruta entera, o por su orden entera si es siempre la misma, y solo en su regla."""
    fuente = dict(category="process_creation" if numero == 1 else "registry_set")
    evento = dict(EventID=numero, Channel=SYSMON, Hostname="pc", TimeCreated="2026-01-01T00:00:00Z", Details="x")

    def avisa(datos, **resto):
        return salta({**evento, **datos}, fuente, s={"EventID": numero}, **resto)
    filtradas = [r.reference for f in FILTROS for r in f.filter.rules]
    assert avisa(legitimo) and len(filtradas) == len(set(filtradas)) == 5
    assert sum(not avisa(legitimo, uid=uid) for uid in filtradas) == 1
    assert all(avisa(ajeno, uid=uid) for uid in filtradas if not avisa(legitimo, uid=uid))


def test_winlogbeat():
    """El módulo de Sysmon vacía event_data: los campos se recuperan del mensaje."""
    documento = {"@timestamp": "2024-12-27T13:00:01.422Z", "log": {"level": "information"},
                 "message": "Pipe Created:\nRuleName: -\nEventType: CreatePipe\nUtcTime: 2024-12-27 13:00:01.422\nPipeName: \\a\nImage: C:\\b.exe",
                 "winlog": {"channel": SYSMON, "event_id": 17, "computer_name": "pc.dominio", "provider_name": "Microsoft-Windows-Sysmon",
                            "record_id": 3, "event_data": {"RuleName": "-", "EventType": "CreatePipe"}}}
    evento = aplanar(documento)
    assert salta(evento, dict(category="pipe_created"), s={"PipeName": r"\a", "Image|endswith": r"\b.exe", "Level": 4})
    assert normalizar(evento, "prueba", 1)["time"] == 1735304401422
    assert campos(aplanar({**documento, "message": None}))["EventType"] == "CreatePipe"
    acceso = {**documento, "message": "Se inició sesión.", "winlog": {**documento["winlog"], "channel": "Security", "event_id": 4624,
              "keywords": ["Audit Success"], "event_data": {"LogonType": "3"}, "user_data": None}}
    assert salta(aplanar(acceso), dict(service="security"), s={"EventID": 4624, "LogonType": 3, "Keywords": "0x8020000000000000"})
    orden = {**documento, "message": 'CommandInvocation(whoami): "whoami"\n\n\nContext:\n        Severity = Informational\n\n\nUser Data:',
             "winlog": {**documento["winlog"], "channel": "Microsoft-Windows-PowerShell/Operational", "event_id": 4103, "event_data": {}}}
    assert campos(aplanar(orden))["Payload"].startswith("CommandInvocation(whoami)")


def test_xml_de_windows():
    """Lo que exportan el Visor de eventos (ATLASv2) y wevtutil: con nombres, sin ellos y con datos de usuario."""
    def evento(canal, numero, datos):
        return (f"<Event xmlns='http://schemas.microsoft.com/win/2004/08/events/event'><System><Provider Name='prov'/><EventID Qualifiers='0'>{numero}"
                "</EventID><Level>4</Level><Keywords>0x8020000000000000</Keywords><TimeCreated SystemTime='2022-07-19T23:04:24.270933100Z'/>"
                f"<EventRecordID>7</EventRecordID><Channel>{canal}</Channel><Computer>pc</Computer></System>{datos}</Event>")
    texto = "<Events>"+"".join((
        evento("Security", 4688, "<EventData><Data Name='NewProcessName'>C:\\a.exe</Data><Data Name='CommandLine'/></EventData>"),
        evento("Windows PowerShell", 400, "<EventData><Data>Available</Data><Data>HostName=ñ</Data></EventData>"),
        evento("System", 104, "<UserData><LogFileCleared xmlns='x'><Channel>System</Channel><SubjectUserName>ana</SubjectUserName></LogFileCleared></UserData>"),
    ))+"</Events>"
    proceso, antiguo, borrado = xml_windows.eventos(io.BytesIO(texto.encode()))
    assert salta(proceso, dict(category="process_creation"), s={"Image|endswith": r"\a.exe"})
    assert normalizar(proceso, "prueba", 1)["time"] == 1658271864270 and proceso["CommandLine"] == ""
    assert antiguo["Data"] == "Available\nHostName=ñ"
    assert borrado["SubjectUserName"] == "ana" and borrado["Channel"] == "System" and borrado["RecordNumber"] == 7


def test_las_alternativas_juntas_dan_lo_mismo_que_una_a_una():
    valores = [SigmaString(x) for x in (r"*\cmd.exe", "net*", "*usuario*", "WhoAmI", "", "a?c", "x*z")]+[SigmaNumber(5)]
    juntas, una = alternativas(valores), [valor(v) for v in valores]
    dan = {t: juntas((t, t.lower())) for t in (r"C:\CMD.exe", "NETSH", "un Usuario más", "whoami", "", "abc", "x--z", "5", "nada", "whoami2")}
    assert dan == {t: any(f((t, t.lower())) for f in una) for t in dan} and [t for t in dan if not dan[t]] == ["nada", "whoami2"]
