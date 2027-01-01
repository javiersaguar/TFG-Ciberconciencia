"""Registro de texto de Linux (auth.log, syslog, cron) a OCSF 1.5.0.

La línea clásica no trae ni el año ni la zona horaria: los pone quien conoce la captura. De sshd y sudo se sacan los inicios
de sesión y las órdenes con otro usuario; lo demás queda como Base Event con su mensaje, que es lo que miran las reglas.
"""
from datetime import datetime, timedelta, timezone
import re

from pipeline.normalize.ocsf_common import CAT_IAM, CLASS_AUTHENTICATION, CLASS_AUTHORIZE, base_event

LINEA = re.compile(r"(?P<hora>[A-Z][a-z]{2} [ \d]\d \d\d:\d\d:\d\d|\d{4}-\d\d-\d\dT\S+) (?P<equipo>\S+) (?P<programa>[^\s:\[]+)"
                   r"(?:\[(?P<pid>\d+)\])?: ?(?P<mensaje>.*)", re.S)
ENTRA = re.compile(r"(?P<como>Accepted|Failed) (?P<metodo>\S+) for (?:invalid user )?(?P<usuario>\S*) from (?P<ip>\S+) port (?P<puerto>\d+)")
SESION = re.compile(r"pam_unix\((?P<servicio>[\w-]+):session\): session (?P<que>opened|closed) for user (?P<usuario>[^\s(]+)")
SUDO = re.compile(r"\s*(?P<quien>\S+) : (?:(?P<fallo>[^;=]+) ; )?(?:TTY=(?P<tty>\S+) ; )?PWD=(?P<carpeta>.*?) ; USER=(?P<usuario>\S+)"
                  r"(?: ; GROUP=\S+)? ; (?:ENV=.*? ; )?COMMAND=(?P<orden>.*)", re.S)
SERVICIOS = {"cron": {"cron", "crond", "crontab"}, "clamav": {"clamd", "clamscan", "freshclam", "clamav"}, "guacamole": {"guacd"},
             "sshd": {"sshd", "sshd-session"}, "sudo": {"sudo"}, "vsftpd": {"vsftpd"}}
AUTENTICA = {"sshd", "sudo", "su", "login", "polkitd", "pkexec", "systemd-logind"}


def epoca(hora, ano, zona=timezone.utc):
    if hora[0].isdigit():
        fecha = datetime.fromisoformat(hora)
    else:
        fecha = datetime.strptime(f"{ano} {hora}", "%Y %b %d %H:%M:%S")
    return int((fecha if fecha.tzinfo else fecha.replace(tzinfo=zona)).timestamp()*1000)


def servicios(programa):
    """Nombres con los que Sigma llama al registro de este programa."""
    programa = programa.lower().rsplit("/", 1)[-1]
    salen = {s for s, programas in SERVICIOS.items() if programa in programas} | {"syslog"}
    return sorted(salen | {"auth"} if programa in AUTENTICA else salen)


def leer_linea(linea, ano, equipo=None, dataset_id=None, ordinal=0, zona=timezone.utc):
    """Evento OCSF de una línea, o None si no es de syslog."""
    if not (m := LINEA.fullmatch(linea.rstrip("\r\n"))):
        return None
    mensaje, programa, pid = m["mensaje"], m["programa"], int(m["pid"]) if m["pid"] else None
    clase, resto = (0, 0, 0, "Base Event: Unknown"), {}
    unmapped = {"message": mensaje, "program": programa, "services": servicios(programa)}
    if programa.startswith("sshd") and (v := ENTRA.match(mensaje)):
        clase = CLASS_AUTHENTICATION, CAT_IAM, 1, "Authentication: Logon"
        resto = {"user": {"name": v["usuario"]}, "status_id": 1 if v["como"] == "Accepted" else 2, "is_remote": True,
                 "src_endpoint": {"ip": v["ip"], "port": int(v["puerto"])}, "auth_protocol": v["metodo"]}
    elif v := SESION.match(mensaje):
        actividad, nombre = (1, "Logon") if v["que"] == "opened" else (2, "Logoff")
        clase = CLASS_AUTHENTICATION, CAT_IAM, actividad, f"Authentication: {nombre}"
        resto = {"user": {"name": v["usuario"]}, "status_id": 1, "service": {"name": v["servicio"]}}
    elif programa == "sudo" and (v := SUDO.fullmatch(mensaje)):
        clase = CLASS_AUTHORIZE, CAT_IAM, 1, "Authorize Session: Assign Privileges"
        resto = {"user": {"name": v["usuario"]}, "status_id": 2 if v["fallo"] else 1}
        unmapped |= {"USER": v["usuario"], "COMMAND": v["orden"], "PWD": v["carpeta"], "TTY": v["tty"]}
        resto["actor"] = {"user": {"name": v["quien"]}, "process": {"name": "sudo", "pid": pid}}
    ocsf = base_event({"Hostname": equipo or m["equipo"], "Channel": "syslog", "EventID": programa, "RecordNumber": ordinal}, *clase[:3])
    ocsf["type_name"], ocsf["time"] = clase[3], epoca(m["hora"], ano, zona)
    ocsf["device"]["os"] = {"name": "Linux", "type_id": 200}
    ocsf["actor"] = {"process": {"name": programa, "pid": pid}}
    ocsf.update(resto)
    ocsf["tfg"].update(dataset_id=dataset_id, time_source="syslog")
    ocsf["unmapped"] = {k: v for k, v in unmapped.items() if v is not None}
    return ocsf


def normalizar(lineas, ano, equipo=None, dataset_id=None, zona=timezone.utc):
    """Eventos OCSF de un fichero. Si el mes salta de diciembre a enero, ha cambiado el año. None por cada línea ilegible."""
    anterior = None
    for n, linea in enumerate(lineas, 1):
        if not linea.strip():
            continue
        ocsf = leer_linea(linea, ano, equipo, dataset_id, n, zona)
        if ocsf and not linea[0].isdigit():
            if anterior and anterior-ocsf["time"] > timedelta(days=180).total_seconds()*1000:
                ano += 1
                ocsf = leer_linea(linea, ano, equipo, dataset_id, n, zona)
            anterior = ocsf["time"]
        yield ocsf
