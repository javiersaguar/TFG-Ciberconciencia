"""Lector de Tracee: una llamada al sistema por línea, en JSON. Solo interesan las que arrancan un programa.

Su execve se anota al entrar en la llamada, antes de saber si sale bien: cuando la consola prueba carpeta por carpeta aparecen
varios intentos del mismo programa. Se descartan los que repiten proceso y argumentos.
"""
import json
import posixpath

from pipeline.normalize.auditd import Auditd
from pipeline.normalize.ocsf_common import CAT_SYSTEM, CLASS_PROCESS, base_event

MARCA = b'eventName\\":\\"execve'


class Tracee:
    def __init__(self, dataset_id=None):
        self.dataset_id, self.procesos, self.n = dataset_id, {}, 0

    def __call__(self, linea):
        """Evento OCSF, o None si la línea no arranca un programa."""
        if MARCA not in linea:
            return None
        e = json.loads(json.loads(linea)["event"])
        d = {a["name"]: a["value"] for a in e["args"]}
        argumentos = [str(a) for a in d.get("argv") or ()]
        if not argumentos or e["returnValue"] < 0:
            return None
        equipo, pid, padre = e["hostName"], e["hostProcessId"], e["hostParentProcessId"]
        orden, exe = " ".join(argumentos), d["pathname"]
        antes, de = self.procesos.get((equipo, pid), {}), self.procesos.get((equipo, padre), {})
        if antes.get("orden") == orden and posixpath.basename(antes["exe"]) == posixpath.basename(exe):
            return None
        self.procesos[equipo, pid] = {"exe": exe, "orden": orden}
        self.n += 1
        ocsf = base_event({"Hostname": equipo, "Channel": "tracee", "EventID": e["eventName"], "RecordNumber": self.n}, CLASS_PROCESS, CAT_SYSTEM, 1)
        ocsf["time"], ocsf["type_name"] = e["timestamp"]//1_000_000, "Process Activity: Launch"
        ocsf["device"]["os"], ocsf["tfg"]["dataset_id"] = {"name": "Linux", "type_id": 200}, self.dataset_id
        ocsf["unmapped"] = {"tracee": {"returnValue": e["returnValue"], "containerId": e.get("containerId")}}
        ocsf["process"] = Auditd.ficha(pid, exe, orden) | {
            "user": {"name": str(e["userId"]), "uid": str(e["userId"])}, "session": {"uid": None}, "working_directory": None,
            "parent_process": Auditd.ficha(padre, de.get("exe"), de.get("orden"))}
        return ocsf
