"""Lectura del registro de Windows: los campos del evento, sin los que añade el recolector.

Es la referencia de la detección v4. La regla original se evalúa sobre lo que sale de aquí, y la
traducida, sobre el evento OCSF. Las dos deben coincidir siempre.
"""
import re

from pipeline.normalize.comiset import adapt_comiset
from pipeline.normalize.vm_lab import adapt_vm_lab

# Los pone NXLog, Winlogbeat o Logstash. Ninguna regla de Windows de Sigma los pide.
RECOLECTOR = {
    "EventTime", "EventReceivedTime", "SourceModuleName", "SourceModuleType", "SeverityValue", "Severity",
    "Task", "Opcode", "OpcodeValue", "Category", "Version", "ThreadID", "ExecutionProcessID",
    "ExecutionThreadID", "ProviderGuid", "port", "tags", "@version", "host", "@timestamp", "TimeCreated",
    "TimeCreatedLocal", "LevelDisplayName", "RecordNumber", "EventRecordID", "Hostname", "AccountType",
    "Domain", "UserID", "ActivityID", "RelatedActivityID", "ProviderName", "SourceName", "UtcTime",
}
# Con un bloque largo, NXLog deja el mensaje de PowerShell y pierde los campos con los que Windows lo compone.
POWERSHELL = {
    4103: re.compile(r"(?P<Payload>.*)\n\r?\nContext:\r?\n(?P<ContextInfo>.*?)\r?\n\r?\n\r?\nUser Data:\r?\n.*", re.S),
    4104: re.compile(r"Creating Scriptblock text \((?P<MessageNumber>\d+) of (?P<MessageTotal>\d+)\):\r?\n"
                     r"(?P<ScriptBlockText>.*)\n\r?\nScriptBlock ID: (?P<ScriptBlockId>\S*)\r?\nPath: ?(?P<Path>.*)", re.S)}
CAMPO = re.compile(r"([A-Z]\w*):(?: (.*))?")
TIPO = re.compile(r"^EventType:\s*(\S+)\s*$", re.M)
SYSMON = "microsoft-windows-sysmon/operational"
WMI = {(SYSMON, 19), (SYSMON, 20), (SYSMON, 21)}


def clave(evento):
    """(canal, número de evento) de un registro crudo."""
    try:
        return str(evento.get("Channel") or "").strip().lower(), int(evento.get("EventID"))
    except (TypeError, ValueError):
        return None


def de_sysmon(mensaje):
    """Campos de un mensaje de Sysmon: uno por línea. La línea que no empieza por un nombre sigue al campo anterior."""
    datos, ultimo = {}, None
    for linea in str(mensaje or "").splitlines():
        if visto := CAMPO.fullmatch(linea):
            ultimo = visto[1]
            datos[ultimo] = visto[2] or ""
        elif ultimo:
            datos[ultimo] += "\n"+linea
    return datos


def plano(evento):
    """Deja cualquier origen con los nombres de campo de Windows."""
    formato = evento.get("_tfg_input_format")
    if formato == "comiset":
        crudo = adapt_comiset(evento)
        fuente = evento["_source"]
        if fuente.get("hash_imphash"):
            crudo["Hashes"] = ",".join(filter(None, [crudo.get("Hashes"), f"IMPHASH={fuente['hash_imphash']}"]))
        crudo["SourceName"], crudo["Message"] = fuente.get("source_name"), fuente.get("event_original_message")
        return {k: v for k, v in crudo.items() if k[:1].isupper()}
    if formato == "vm_lab":
        return adapt_vm_lab(evento)
    return evento


def campos(crudo):
    """Campos del registro. El resultado no depende de con qué se recogió."""
    # Defender escribe sus campos con espacios («New Value») y las reglas los piden sin ellos.
    datos = {k.replace(" ", ""): crudo[k] for k in sorted(crudo, key=lambda k: " " in k)
             if crudo[k] is not None and k not in RECOLECTOR and not k.startswith("_tfg_")}
    if proveedor := crudo.get("SourceName") or crudo.get("ProviderName"):
        datos["Provider_Name"] = proveedor
        datos.setdefault("SourceName", proveedor)   # En Defender, «Source Name» es qué protección avisó
    if crudo.get("Hostname"):
        datos.setdefault("Computer", crudo["Hostname"])
    if isinstance(datos.get("Keywords"), int):
        datos["Keywords"] = hex(datos["Keywords"] & 0xFFFFFFFFFFFFFFFF)
    # NXLog reutiliza el nombre EventType para su propia gravedad («INFO») y pisa el de Sysmon, que
    # solo se conserva en el mensaje. Sin él no se distingue borrar una clave del registro de crearla.
    if str(crudo.get("Channel", "")).lower() == SYSMON and (visto := TIPO.search(str(datos.get("Message", "")))):
        datos["EventType"] = visto[1]
    elif "EventReceivedTime" in crudo:
        datos.pop("EventType", None)
    if clave(crudo) in WMI and "Operation" not in datos:   # A veces NXLog solo deja el mensaje
        datos = {k: v for k, v in de_sysmon(datos.get("Message")).items() if k not in RECOLECTOR} | datos
    return datos | de_powershell(crudo, datos)


def de_powershell(crudo, datos):
    """Campos de PowerShell que solo han quedado en el mensaje."""
    canal, numero = clave(crudo) or (None, None)
    mensaje = str(datos.get("Message", ""))
    if canal == "windows powershell" and "Data" not in datos and mensaje:
        return {"Data": mensaje}   # Sus datos no tienen nombre y el mensaje es su única copia
    if canal in ("microsoft-windows-powershell/operational", "powershellcore/operational") and numero in POWERSHELL:
        if partes := POWERSHELL[numero].fullmatch(mensaje):
            return {k: v.removesuffix("\r") for k, v in partes.groupdict().items() if v and k not in datos}
    return {}
