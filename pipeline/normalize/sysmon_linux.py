"""Lector de Sysmon para Linux: el XML que escribe en syslog, uno por línea. Procesos (1), conexiones (3) y ficheros creados (11)."""
from datetime import datetime, timezone
import posixpath
import re
from xml.etree import ElementTree

from pipeline.normalize.auditd import Auditd
from pipeline.normalize.ocsf_common import (CAT_NETWORK, CAT_SYSTEM, CLASS_FILE_SYSTEM, CLASS_NETWORK, CLASS_PROCESS, base_event)

EVENTO = re.compile(r"<Event[ >].*?</Event>", re.S)
CLASES = {1: (CLASS_PROCESS, CAT_SYSTEM, 1, "Process Activity: Launch"), 3: (CLASS_NETWORK, CAT_NETWORK, 1, "Network Activity: Open"),
          11: (CLASS_FILE_SYSTEM, CAT_SYSTEM, 1, "File System Activity: Create")}


def leer(xml, dataset_id=None):
    """Evento OCSF, o None si no es de los tres tipos o no se entiende."""
    try:
        raiz = ElementTree.fromstring(xml)
    except ElementTree.ParseError:
        return None
    sistema, d = raiz.find("System"), {x.get("Name"): x.text or "" for x in raiz.iter("Data")}
    tipo = int(sistema.findtext("EventID", "0"))
    if tipo not in CLASES:
        return None
    clase, categoria, actividad, nombre = CLASES[tipo]
    e = base_event({"Hostname": sistema.findtext("Computer"), "Channel": sistema.findtext("Channel"), "EventID": tipo,
                    "RecordNumber": int(sistema.findtext("EventRecordID", "0"))}, clase, categoria, actividad)
    try:
        e["time"] = int(datetime.strptime(d["UtcTime"], "%Y-%m-%d %H:%M:%S.%f").replace(tzinfo=timezone.utc).timestamp()*1000)
    except (KeyError, ValueError):
        return None
    e["type_name"], e["unmapped"] = nombre, {"sysmon": d}
    e["device"]["os"], e["tfg"]["dataset_id"] = {"name": "Linux", "type_id": 200}, dataset_id
    pid, orden = int(d.get("ProcessId") or 0), d.get("CommandLine")
    ficha = Auditd.ficha(pid, d.get("Image"), orden) | {"user": {"name": d.get("User")}}
    if tipo == 1:
        e["process"] = ficha | {"session": {"uid": d.get("LogonId")}, "working_directory": d.get("CurrentDirectory"),
                                "parent_process": Auditd.ficha(int(d.get("ParentProcessId") or 0), d.get("ParentImage"), d.get("ParentCommandLine"))}
        return e
    e["actor"] = {"user": ficha.pop("user"), "process": ficha}
    if tipo == 3:
        e["dst_endpoint"] = {"ip": d.get("DestinationIp"), "port": int(d.get("DestinationPort") or 0)}
        e["connection_info"] = {"direction_id": 2 if d.get("Initiated") == "true" else 1}
    else:
        e["file"] = {"name": posixpath.basename(d.get("TargetFilename", "")), "path": d.get("TargetFilename"), "type_id": 1}
    return e


def normalizar(texto, dataset_id=None):
    for m in EVENTO.finditer(texto):
        if e := leer(re.sub(r'\sxmlns="[^"]*"', "", m[0]), dataset_id):
            yield e
