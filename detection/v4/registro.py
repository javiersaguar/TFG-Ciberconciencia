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
TIPO = re.compile(r"^EventType:\s*(\S+)\s*$", re.M)
SYSMON = "microsoft-windows-sysmon/operational"


def clave(evento):
    """(canal, número de evento) de un registro crudo."""
    try:
        return str(evento.get("Channel") or "").strip().lower(), int(evento.get("EventID"))
    except (TypeError, ValueError):
        return None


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
    datos = {k: v for k, v in crudo.items()
             if v is not None and k not in RECOLECTOR and not k.startswith("_tfg_")}
    proveedor = crudo.get("SourceName") or crudo.get("ProviderName")
    if proveedor:
        datos["Provider_Name"] = datos["SourceName"] = proveedor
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
    return datos
