"""Registros de auditd (Linux) a OCSF 1.5.0.

El núcleo escribe un suceso en varias líneas con el mismo número: la llamada al sistema (SYSCALL), los argumentos (EXECVE),
los ficheros (PATH), la carpeta (CWD) y el destino de la conexión (SOCKADDR). Aquí se juntan en un solo evento, que guarda
las líneas originales en unmapped.auditd: es donde las busca una regla de Sigma escrita para auditd.
"""
from collections import OrderedDict
from datetime import datetime, timezone
import ipaddress
import posixpath
import re
import struct

from pipeline.normalize.ocsf_common import (CAT_IAM, CAT_NETWORK, CAT_SYSTEM, CLASS_AUTHENTICATION, CLASS_FILE_SYSTEM,
                                            CLASS_NETWORK, CLASS_PROCESS, base_event)

CABECERA = re.compile(r"(?:node=(?P<equipo>\S+) )?type=(?P<tipo>\S+) msg=audit\((?P<hora>[^)]*?):(?P<serie>\d+)\) ?: ?(?P<resto>.*)", re.S)
CAMPO = re.compile(r"""([A-Za-z_][\w-]*(?:\[\d+\])?)=("[^"]*"|'[^']*'|\{[^}]*\}|\([^)]*\)|[^\s\x1d]*)""")
# auditd escribe en hexadecimal, y sin comillas, el texto que lleva espacios o caracteres raros.
CODIFICADOS = re.compile(r"a\d+(\[\d+\])?|name|exe|comm|cwd|cmd|proctitle|acct|key|path|data|watch|dir")
HEX = re.compile(r"(?:[0-9A-Fa-f]{2})+")
TROZO = re.compile(r"a(\d+)\[(\d+)\]")
# Solo las que hacen falta, en x86-64. Con log_format=ENRICHED el propio registro trae el nombre en SYSCALL.
LLAMADAS = {2: "open", 41: "socket", 42: "connect", 59: "execve", 76: "truncate", 82: "rename", 83: "mkdir", 84: "rmdir",
            85: "creat", 86: "link", 87: "unlink", 88: "symlink", 90: "chmod", 92: "chown", 99: "sysinfo", 101: "ptrace",
            103: "syslog", 133: "mknod", 135: "personality", 175: "init_module", 176: "delete_module", 257: "openat",
            258: "mkdirat", 259: "mknodat", 260: "fchownat", 263: "unlinkat", 264: "renameat", 266: "symlinkat",
            268: "fchmodat", 313: "finit_module", 316: "renameat2", 319: "memfd_create", 321: "bpf", 322: "execveat"}
EJECUTA = {"execve", "execveat"}
EN_CURSO = "-115", "EINPROGRESS"   # Una conexión que no espera respuesta acaba así aunque salga bien
SESIONES = {"USER_LOGIN": (1, "Logon"), "USER_START": (1, "Logon"), "USER_END": (2, "Logoff"), "USER_LOGOUT": (2, "Logoff"),
            "USER_AUTH": (1, "Logon"), "USER_ERR": (1, "Logon")}
RECUERDA = 50_000   # Procesos de los que se guarda el programa para saber quién es el padre de quién
ABRE = {"open": "a1", "openat": "a2", "openat2": "-", "creat": None}   # Qué argumento dice si se abre para escribir
NEGADO = "-13", "EACCES", "-1", "EPERM"
PERMISOS = {"chmod", "fchmodat", "fchmodat2", "chown", "lchown", "fchownat"}


def descifrar(nombre, valor, interpretado):
    if valor[:1] in "\"'" and len(valor) > 1:
        return valor[1:-1]
    if not interpretado and CODIFICADOS.fullmatch(nombre) and HEX.fullmatch(valor):
        return bytes.fromhex(valor).decode("utf-8", "replace").replace("\0", " ").rstrip()
    return valor


def leer_linea(linea):
    """Una línea como diccionario, o None si no es de auditd. Los nombres de campo son los del registro."""
    if not (m := CABECERA.fullmatch(linea.strip("\r\n "))):
        return None
    hora, resto = m["hora"], m["resto"]
    # `ausearch -i` escribe la fecha legible, los nombres en vez de los números y el texto sin codificar.
    interpretado = "/" in hora
    datos = {"type": m["tipo"]}
    if m["equipo"]:
        datos["node"] = m["equipo"]
    for nombre, valor in CAMPO.findall(resto):
        if nombre == "msg" and valor[:1] == "'":   # Los de PAM y systemd llevan sus campos dentro
            datos.update((n, descifrar(n, v, interpretado)) for n, v in CAMPO.findall(valor[1:-1]))
        else:
            datos.setdefault(nombre, descifrar(nombre, valor, interpretado))
    if (llamada := datos.get("syscall")) and "SYSCALL" not in datos:
        datos["SYSCALL"] = LLAMADAS.get(int(llamada), llamada) if llamada.isdecimal() else llamada
    return hora, int(m["serie"]), datos


def epoca(hora):
    """Milisegundos UTC. La fecha legible no dice su zona: se toma como UTC y se declara en time_source."""
    if "/" not in hora:
        segundos, _, fraccion = hora.partition(".")
        return int(segundos)*1000+int((fraccion+"000")[:3]), "audit"
    ano = "%Y" if len(hora.split(" ")[0].rsplit("/", 1)[1]) == 4 else "%y"
    return int(datetime.strptime(hora, f"%m/%d/{ano} %H:%M:%S.%f").replace(tzinfo=timezone.utc).timestamp()*1000), "audit-sin-zona"


def agrupar(lineas, abiertos=1024, leer=leer_linea):
    """Junta las líneas de cada suceso: (hora, serie, [registros], primera línea). Se entrelazan, así que se dejan unos
    cuantos abiertos: con 64, un equipo con mucha actividad partía uno de cada cuatro. Con `None` en registros devuelve la línea que no se entiende."""
    espera = OrderedDict()
    for n, linea in enumerate(lineas, 1):
        if not linea.strip():
            continue
        if (leida := leer(linea)) is None:
            yield None, None, None, n
            continue
        hora, serie, datos = leida
        clave = datos.get("node"), hora, serie
        espera.setdefault(clave, ([], n))[0].append(datos)
        if datos["type"] == "EOE" or len(espera) > abiertos:
            fuera = clave if datos["type"] == "EOE" else next(iter(espera))
            registros, primera = espera.pop(fuera)
            yield fuera[1], fuera[2], registros, primera
    for (_, hora, serie), (registros, primera) in espera.items():
        yield hora, serie, registros, primera


def argumentos(registros):
    """Los argumentos de una orden, en orden. Uno muy largo viene partido en trozos."""
    lista, trozos = {}, {}
    for r in registros:
        if r["type"] != "EXECVE":
            continue
        for k, v in r.items():
            if m := TROZO.fullmatch(k):
                trozos.setdefault(int(m[1]), {})[int(m[2])] = v
            elif k[0] == "a" and k[1:].isdecimal():
                lista[int(k[1:])] = v
    lista.update({n: "".join(t[i] for i in sorted(t)) for n, t in trozos.items()})
    return [lista[n] for n in sorted(lista)]


def destino(saddr):
    """(ip, puerto) de un SOCKADDR de IPv4 o IPv6."""
    try:
        crudo = bytes.fromhex(saddr)
        familia, puerto = struct.unpack("<H", crudo[:2])[0], struct.unpack(">H", crudo[2:4])[0]
        if familia == 2:
            return str(ipaddress.ip_address(crudo[4:8])), puerto
        if familia == 10:
            ip = ipaddress.ip_address(crudo[8:24])
            return str(ip.ipv4_mapped or ip), puerto
    except (ValueError, struct.error):
        pass
    return None


def entero(valor):
    return int(valor) if str(valor).isdecimal() else None


def escribe(opciones):
    """True si un fichero se abre para escribir. Según la herramienta que exportó el registro, es un número o sus nombres."""
    if "O_" in (opciones or ""):
        return "O_WRONLY" in opciones or "O_RDWR" in opciones
    try:
        return bool(int(opciones or "0", 16) & 3)
    except ValueError:
        return False


def con_permiso(modo):
    """True si el fichero es setuid: arranca con los permisos de su dueño."""
    return "suid" in (modo or "") or (modo or "").isdecimal() and bool(int(modo, 8) & 0o4000)


def quien(r, campo="uid"):
    """El nombre del usuario si el registro lo trae y, si no, su número."""
    return r.get(campo.upper()) or r.get(campo)


class Auditd:
    """Normaliza los sucesos de un equipo, en orden. Recuerda qué programa es cada proceso, porque el registro de una orden
    solo trae el número de su padre."""

    def __init__(self, equipo, dataset_id=None):
        self.equipo, self.dataset_id, self.procesos = equipo, dataset_id, OrderedDict()
        self.permisos = OrderedDict()   # pid -> ((uid, euid, suid), programa, se ha hecho root)

    def proceso(self, pid, exe=None, orden=None):
        if exe:
            antes = self.procesos.pop(pid, {})
            self.procesos[pid] = {"exe": exe, "orden": orden or (antes.get("orden") if antes.get("exe") == exe else None)}
            if len(self.procesos) > RECUERDA:
                self.procesos.popitem(last=False)
        return self.procesos.get(pid, {})

    def se_hace_root(self, r, rutas, arranca):
        """True si el proceso pasa a ser root sin un programa autorizado (setuid) de por medio. Así se ve un fallo que da
        permisos de administrador, sea cual sea. sudo y su no cuentan: llevan el permiso en el fichero."""
        pid, ahora = entero(r.get("pid")), tuple("0" if r.get(c) == "root" else r.get(c) for c in ("uid", "euid", "suid"))
        antes = self.permisos.get(pid)
        if antes and not arranca and antes[1] != r.get("exe"):   # Número de proceso reutilizado
            antes = None
        if arranca and not antes:
            antes = self.permisos.get(entero(r.get("ppid")))
        # Sin la línea del programa no se sabe si tiene el permiso: no se acusa.
        autorizado = arranca and (not rutas or rutas[0].get("item") != "0" or con_permiso(rutas[0].get("mode")))
        gana = bool(antes) and "0" not in antes[0] and None not in antes[0] and ahora[1] == "0" and not autorizado
        pendiente = ahora[1] == "0" and (gana or bool(antes and antes[2])) and not autorizado   # Si lo gana sin arrancar nada, se cuenta en lo siguiente que arranque
        self.permisos.pop(pid, None)
        self.permisos[pid] = ahora, r.get("exe"), pendiente and not arranca
        if arranca and antes and antes[2] and (padre := self.permisos.get(entero(r.get("ppid")))):
            self.permisos[entero(r.get("ppid"))] = *padre[:2], False
        if len(self.permisos) > RECUERDA:
            self.permisos.popitem(last=False)
        return pendiente and arranca

    def evento(self, hora, serie, registros, clase, categoria, actividad, nombre, linea=None):
        ms, origen = epoca(hora)
        ocsf = base_event({"Hostname": registros[0].get("node") or self.equipo, "Channel": "auditd", "EventID": registros[0]["type"],
                           "RecordNumber": serie}, clase, categoria, actividad)
        ocsf["time"], ocsf["type_name"] = ms, nombre
        ocsf["device"]["os"] = {"name": "Linux", "type_id": 200}
        ocsf["tfg"].update(dataset_id=self.dataset_id, time_source=origen)
        ocsf["unmapped"] = {"auditd": registros}
        if linea is not None:
            ocsf["unmapped"]["line"] = linea
        return ocsf

    def __call__(self, hora, serie, registros, linea=None):
        """Evento OCSF del suceso. El que no encaja en ninguna clase sale como Base Event: las reglas también lo miran."""
        def hacer(*clase):
            return self.evento(hora, serie, registros, *clase, linea=linea)
        llamada = next((r for r in registros if r["type"] == "SYSCALL"), None)
        if llamada:
            return self.de_llamada(llamada, registros, hacer)
        r = registros[0]
        if r["type"] in SESIONES:
            actividad, nombre = SESIONES[r["type"]]
            ocsf = hacer(CLASS_AUTHENTICATION, CAT_IAM, actividad, f"Authentication: {nombre}")
            ocsf["status_id"] = 1 if r.get("res") in ("success", "1", "yes") else 2
            ocsf["user"] = {"name": r.get("acct") or quien(r, "id") or quien(r, "auid")}
            ocsf["session"] = {"uid": r.get("ses")}
            if r.get("addr") not in (None, "?"):
                ocsf["src_endpoint"] = {"ip": r["addr"]}
            ocsf["actor"] = {"process": self.ficha(entero(r.get("pid")), r.get("exe"))}
            return ocsf
        return self.sin_llamada(registros, hacer) or hacer(0, 0, 0, "Base Event: Unknown")

    def sin_llamada(self, registros, hacer):
        """Un registro filtrado puede traer solo las líneas de una orden o de un fichero, sin la llamada al sistema. Dicen qué
        se ejecutó o qué se tocó, pero no quién ni con qué permisos."""
        orden = " ".join(argumentos(registros)) or next((p["proctitle"] for p in registros if p["type"] == "PROCTITLE" and p.get("proctitle")), None)
        if orden:
            ocsf = hacer(CLASS_PROCESS, CAT_SYSTEM, 1, "Process Activity: Launch")
            ocsf["process"] = self.ficha(None, orden.split(" ", 1)[0], orden) | {
                "user": {"name": None, "uid": None}, "session": {"uid": None}, "working_directory": None, "parent_process": self.ficha(None, None)}
            ocsf["actor"] = {"user": {"name": None}}
            return ocsf
        rutas = [p for p in registros if p["type"] == "PATH" and p.get("name") not in (None, "(null)")]
        carpeta = next((c["cwd"] for c in registros if c["type"] == "CWD" and c.get("cwd")), None)
        ocsf = self.de_fichero("open", rutas, carpeta, hacer, {})
        if ocsf:
            ocsf["actor"] = {"user": {"name": None}, "process": self.ficha(None, None)}
        return ocsf

    @staticmethod
    def ficha(pid, exe, orden=None):
        ficha = {"name": posixpath.basename(exe) if exe else None, "pid": pid, "file": {"path": exe}}
        return ficha | {"cmd_line": orden} if orden else ficha

    def de_llamada(self, r, registros, hacer):
        nombre, pid, exe = r.get("SYSCALL"), entero(r.get("pid")), r.get("exe")
        bien = r.get("success") != "no" or r.get("exit", "").startswith(EN_CURSO)
        # Las líneas PATH no siempre llegan en orden. En una orden, la 0 es el programa.
        rutas = sorted((p for p in registros if p["type"] == "PATH" and p.get("name") not in (None, "(null)")), key=lambda p: entero(p.get("item")) or 0)
        carpeta = next((c["cwd"] for c in registros if c["type"] == "CWD" and c.get("cwd")), None)
        usuario = {"name": quien(r), "uid": r.get("uid")}
        arranca = nombre in EJECUTA and bien
        root = self.se_hace_root(r, rutas, arranca)
        if arranca:
            orden = " ".join(argumentos(registros)) or next((p.get("proctitle") for p in registros if p["type"] == "PROCTITLE"), None)
            padre = self.proceso(entero(r.get("ppid")))
            ocsf = hacer(CLASS_PROCESS, CAT_SYSTEM, 1, "Process Activity: Launch")
            ocsf["process"] = self.ficha(pid, exe, orden) | {
                "user": usuario, "session": {"uid": r.get("ses")}, "working_directory": carpeta,
                "parent_process": self.ficha(entero(r.get("ppid")), padre.get("exe"), padre.get("orden"))}
            # exe es el fichero de verdad: /usr/bin/dash aunque se haya llamado a /bin/sh.
            if rutas and (llamado := self.entera(rutas[0]["name"], carpeta)) != exe:
                ocsf["unmapped"]["invoked_path"] = llamado
            if root:
                ocsf["unmapped"]["gained_root"] = "true"
            ocsf["actor"] = {"user": {"name": quien(r, "auid")}}
            self.proceso(pid, exe, orden)
            return ocsf
        # Un programa que trabaja sin que se haya registrado su arranque: se sabe cuál es, pero no con qué argumentos.
        padre = self.procesos.get(entero(r.get("ppid")), {})
        sin_arranque = exe and self.procesos.get(pid, {}).get("exe") != exe and padre.get("exe") != exe
        quien_es = {"user": usuario, "process": self.ficha(pid, exe, self.proceso(pid, exe).get("orden"))}
        negado = nombre in ABRE and r.get("exit", "").startswith(NEGADO)
        ocsf = (bien or negado) and (self.de_red(nombre, registros, hacer) or self.de_fichero(nombre, rutas, carpeta, hacer, r))
        if not ocsf:
            ocsf = hacer(0, 0, 0, "Base Event: Unknown")
        ocsf["actor"] = quien_es
        if negado:   # Intentar leer un fichero sin permiso también es una pista
            ocsf["status_id"] = 2
        if sin_arranque:
            ocsf["unmapped"]["first_seen"] = "true"
        return ocsf

    @staticmethod
    def entera(ruta, carpeta):
        return posixpath.normpath(posixpath.join(carpeta or "", ruta))

    def de_red(self, nombre, registros, hacer):
        if nombre != "connect":
            return None
        donde = next((d for s in registros if s["type"] == "SOCKADDR" and (d := destino(s.get("saddr", "")))), None)
        if not donde:
            return None
        ocsf = hacer(CLASS_NETWORK, CAT_NETWORK, 1, "Network Activity: Open")
        ocsf["metadata"]["profiles"] = ["host", "network"]
        ocsf["dst_endpoint"], ocsf["connection_info"] = {"ip": donde[0], "port": donde[1]}, {"direction_id": 2}
        return ocsf

    def de_fichero(self, nombre, rutas, carpeta, hacer, r):
        """Un fichero creado, borrado, cambiado de nombre, abierto o con otros permisos. Abrir uno que ya existe no es crearlo."""
        nuevos, borrados = ([p for p in rutas if p.get("nametype") == t] for t in ("CREATE", "DELETE"))
        if nuevos and borrados:
            actividad, que, fichero = 5, "Rename", nuevos[0]
        elif nuevos:
            actividad, que, fichero = 1, "Create", nuevos[0]
        elif borrados:
            actividad, que, fichero = 4, "Delete", borrados[0]
        elif nombre in ABRE and rutas:
            para_escribir = ABRE[nombre] is None or escribe(r.get(ABRE[nombre]))
            actividad, que, fichero = (3, "Update", rutas[-1]) if para_escribir else (14, "Open", rutas[-1])
        elif nombre in PERMISOS and rutas:
            actividad, que, fichero = 6, "Set Attributes", rutas[-1]
        else:
            return None
        ruta = self.entera(fichero["name"], carpeta)
        ocsf = hacer(CLASS_FILE_SYSTEM, CAT_SYSTEM, actividad, f"File System Activity: {que}")
        ocsf["file"] = {"name": posixpath.basename(ruta), "path": ruta, "type_id": 2 if nombre in ("mkdir", "mkdirat", "rmdir") else 1}
        return ocsf


def normalizar(lineas, equipo, dataset_id=None):
    """Eventos OCSF de un fichero de auditd. Devuelve None por cada línea que no se entiende."""
    auditd = Auditd(equipo, dataset_id)
    for hora, serie, registros, linea in agrupar(lineas):
        yield auditd(hora, serie, registros, linea) if registros else None
