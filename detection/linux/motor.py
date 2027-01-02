"""Reglas Sigma de Linux. La condición se compila con el motor v4; aquí solo cambia de qué registro sale cada campo.

- Las de proceso, fichero y red leen el evento OCSF.
- Las de auditd leen cada línea original del suceso por separado, que es como están escritas.
- Las de un servicio (sshd, sudo, cron) y las que no dicen cuál buscan en el mensaje.
- Las de conteo (`correlation`, tipo event_count) avisan cuando otra regla salta muchas veces en poco tiempo.
"""
from collections import OrderedDict, defaultdict
from pathlib import Path
import re

from sigma.collection import SigmaCollection
from sigma.correlations import SigmaCorrelationRule, SigmaCorrelationType
from sigma.conditions import ConditionAND, ConditionOR, ConditionValueExpression
from sigma.types import SigmaString

from detection.loader import rule_summary
from detection.v4.motor import RECUERDA, NoCompila, Vista, compilar, es_senal, hojas, leer, texto

SIGMA = Path("data/sigma-7e5653f")
PROPIAS = Path("detection/rules/linux")
CARPETAS = [SIGMA/"rules/linux", SIGMA/"rules-threat-hunting/linux", SIGMA/"rules-emerging-threats", PROPIAS]

CAMPOS = {
    "process_creation": {"Image": "process.file.path", "CommandLine": "process.cmd_line", "ParentImage": "process.parent_process.file.path",
                         "ParentCommandLine": "process.parent_process.cmd_line", "User": "process.user.name",
                         "CurrentDirectory": "process.working_directory", "LogonId": "process.session.uid", "ProcessId": "process.pid",
                         "GainedRoot": "unmapped.gained_root"},
    "file_event": {"TargetFilename": "file.path", "Image": "actor.process.file.path"},
    "file_access": {"FileName": "file.path", "Image": "actor.process.file.path"},
    "file_delete": {"TargetFilename": "file.path", "Image": "actor.process.file.path"},
    "file_change": {"TargetFilename": "file.path", "Image": "actor.process.file.path"},
    "network_connection": {"DestinationIp": "dst_endpoint.ip", "DestinationPort": "dst_endpoint.port", "Initiated": "initiated",
                           "DestinationHostname": "dst_endpoint.hostname", "Image": "actor.process.file.path"},
    "authentication": {"ProcessName": "actor.process.name", "User": "user.name", "SourceIp": "src_endpoint.ip", "Status": "status_id",
                       "EventID": "tfg.source_event_id"}}
CLASES = {(1007, 1): "process_creation", (1001, 1): "file_event", (1001, 5): "file_event", (1001, 14): "file_access", (1001, 4): "file_delete",
          (1001, 3): "file_change", (1001, 6): "file_change", (4001, 1): "network_connection", (3002, 1): "authentication"}
TEXTO = {"auth", "clamav", "cron", "guacamole", "sshd", "sudo", "syslog", "vsftpd"}
IMAGEN = ("process", "file", "path")
SUDO = re.compile(r"(?:\S*/)?sudo\s+(?:-[ugphCrtTUDR]\s+\S+\s+|-\S+\s+|\w+=\S*\s+)*([^\s-]\S*)")


def posible(cond):
    """Función texto en minúsculas -> bool: False solo si la condición no puede cumplirse, porque falta algún trozo de sus
    palabras clave. Ahorra casi todas las búsquedas con comodines, que son lo más lento."""
    if isinstance(cond, (ConditionAND, ConditionOR)):
        partes, junta = [posible(a) for a in cond.args], all if isinstance(cond, ConditionAND) else any
        return lambda t: junta(f(t) for f in partes)
    if isinstance(cond, ConditionValueExpression) and type(cond.value) is SigmaString:
        trozos = [x.lower() for x in cond.value.s if isinstance(x, str)]
        return lambda t: all(x in t for x in trozos)
    return lambda t: True


def envuelto(orden):
    """El programa que lanza sudo: «sudo -u ana docker ps» -> «/docker». Hay registros en los que solo queda la orden de fuera."""
    m = SUDO.match(orden)
    return "/"+m[1].rsplit("/", 1)[-1] if m else None


class ReglaLinux:
    def __init__(self, sigma, fichero=""):
        origen = sigma.logsource
        self.fuente = origen.category or origen.service or "todo"
        if self.fuente not in CAMPOS and self.fuente not in TEXTO | {"auditd", "todo"}:
            raise NoCompila(f"registro {self.fuente}")
        campos, self.lee = CAMPOS.get(self.fuente), set()

        def donde(campo):
            if campos is not None and campo not in campos:
                raise NoCompila(f"campo {campo}")
            partes = (campo,) if campos is None else tuple(campos[campo].split("."))
            self.lee.add(partes)
            return partes
        self.sigma, self.summary, self.fichero, self.senal = sigma, rule_summary(sigma), fichero, es_senal(sigma)
        self.id = self.summary["rule_id"]
        self.condiciones = [compilar(c.parsed, donde) for c in sigma.detection.parsed_condition]
        self.posibles = [posible(c.parsed) for c in sigma.detection.parsed_condition]
        # Las que buscan palabras miran el registro entero; las demás, solo sus campos.
        self.libre = any(isinstance(h, ConditionValueExpression) for c in sigma.detection.parsed_condition for h in hojas(c.parsed))

    def evaluar(self, vista):
        for condicion, puede in zip(self.condiciones, self.posibles):
            if self.libre and not puede(vista.todo()[1]):
                continue
            casados = {}
            if condicion(vista, casados):
                return casados
        return None


class ReglaConteo:
    """Avisa cuando otra regla, que por sí sola no avisa, salta `minimo` veces en `plazo` ms en el mismo equipo y con los
    mismos valores de `comun`."""

    def __init__(self, sigma, base, fichero=""):
        if sigma.type is not SigmaCorrelationType.EVENT_COUNT or sigma.condition.op.name != "GTE":
            raise NoCompila("solo se cuentan repeticiones con gte")
        sigma.logsource = base.sigma.logsource   # Una correlación no lo declara, pero el resumen lo pide
        self.sigma, self.summary, self.fichero, self.senal = sigma, rule_summary(sigma), fichero, es_senal(sigma)
        self.id, self.minimo, self.plazo = self.summary["rule_id"], sigma.condition.count, sigma.timespan.seconds*1000
        self.comun = {c: tuple(CAMPOS[base.fuente][c].split(".")) for c in sigma.group_by or ()}


class Conteos:
    """Cuándo saltó cada regla que se cuenta. Al llegar al mínimo avisa y vuelve a empezar."""

    def __init__(self):
        self.veces = OrderedDict()

    def __call__(self, regla, ocsf):
        """Lo que explica la alerta, o None si todavía no ha llegado al mínimo."""
        comun = {c: leer(ocsf, partes) for c, partes in regla.comun.items()}
        clave = ocsf["tfg"]["dataset_id"], ocsf["device"]["hostname"], regla.id, *map(str, comun.values())
        # También se descartan las que quedan muy por delante: el reloj de un equipo puede volver atrás.
        horas = [h for h in self.veces.pop(clave, ()) if abs(ocsf["time"]-h) < regla.plazo]+[ocsf["time"]]
        if len(horas) >= regla.minimo:
            return {"intentos": str(len(horas)), **{c: texto(v) for c, v in comun.items() if v is not None}}
        self.veces[clave] = horas
        if len(self.veces) > RECUERDA:
            self.veces.popitem(last=False)
        return None


class MotorLinux:
    def __init__(self, carpetas=CARPETAS):
        self.por_fuente, self.reglas, self.retiradas, self.vistos = defaultdict(list), {}, [], {}
        self.conteos, self.cuentan = Conteos(), {}   # Regla que se cuenta -> la que avisa
        for carpeta in map(Path, carpetas):
            for fichero in sorted(carpeta.rglob("*.yml")) if carpeta.is_dir() else [carpeta]:
                juntas = SigmaCollection.from_yaml(fichero.read_text(encoding="utf-8")).rules
                for sigma in juntas:
                    if isinstance(sigma, SigmaCorrelationRule) and sigma.rules[0].rule.logsource.product == "linux":
                        base = ReglaLinux(sigma.rules[0].rule, fichero.as_posix())
                        base.id = f"cuenta-{sigma.id}"
                        regla = ReglaConteo(sigma, base, fichero.as_posix())
                        self.cuentan[base.id] = self.reglas[regla.id] = regla
                        self.por_fuente[base.fuente, base.libre].append(base)
                        continue
                    if any(isinstance(o, SigmaCorrelationRule) and any(r.rule is sigma for r in o.rules) for o in juntas):
                        continue   # Solo sirve para contar
                    if getattr(getattr(sigma, "logsource", None), "product", None) != "linux":
                        continue
                    try:
                        regla = ReglaLinux(sigma, fichero.as_posix())
                    except NoCompila as motivo:
                        self.retiradas.append((str(sigma.id), sigma.title, str(motivo)))
                        continue
                    self.reglas[regla.id] = regla
                    self.por_fuente[regla.fuente, regla.libre].append(regla)
        self.lee = {k: sorted(set().union(*(r.lee for r in reglas))) for k, reglas in self.por_fuente.items()}

    def detectar(self, ocsf, conteos=None):
        """Reglas que saltan en un evento: [(regla, campos que casan)]. Una vez cada una, aunque case en varias de sus líneas.
        Los sucesos de un equipo tienen que llegar en orden: de ellos depende lo que se cuenta, que se guarda en `conteos`."""
        salen, libre = {}, ocsf["unmapped"]
        if registros := libre.get("auditd"):
            vistas = [Vista(r, lambda r=r: r.values()) for r in registros]
            self.saltan("auditd", vistas, salen)
            # En una orden, cada argumento es un campo: juntos son la orden que busca una regla de texto.
            texto = [(ocsf.get("process") or {}).get("cmd_line") or " ".join(v for r in registros for v in r.values())]
            self.saltan("todo", [Vista({}, lambda: texto)], salen)
        else:
            vistas = [Vista(libre, lambda: [libre.get("message")])]
            for servicio in (*libre.get("services", ()), "todo"):
                self.saltan(servicio, vistas, salen)
        if categoria := CLASES.get((ocsf["class_uid"], ocsf["activity_id"])):
            vista = Vista(ocsf, lambda: [])
            if categoria == "network_connection":
                vista[("initiated",)] = [("true", "true")] if ocsf["connection_info"]["direction_id"] == 2 else [("false", "false")]
            if llamado := libre.get("invoked_path"):   # /bin/sh y /usr/bin/dash son el mismo programa: vale cualquiera
                vista[IMAGEN] = [*vista[IMAGEN], (llamado, llamado.lower())]
            # De un registro filtrado solo se sabe cómo se llamó al programa: «cat», sin su carpeta.
            if categoria == "process_creation" and (como := ocsf["process"]["file"]["path"]) and "/" not in como:
                vista[IMAGEN] = [*vista[IMAGEN], ("/"+como, "/"+como.lower())]
            if categoria == "process_creation" and (dentro := envuelto(ocsf["process"].get("cmd_line") or "")):
                vista[IMAGEN] = [*vista[IMAGEN], (dentro, dentro.lower())]
            self.saltan(categoria, [vista], salen)
        # Un programa cuyo arranque no se registró: las reglas de proceso lo miran igual, aunque sin argumentos.
        if libre.get("first_seen"):
            self.saltan("process_creation", [Vista({"process": ocsf["actor"]["process"], "unmapped": {}}, lambda: [])], salen)
        for base in [i for i in salen if i in self.cuentan]:
            del salen[base]
            if casados := (self.conteos if conteos is None else conteos)(regla := self.cuentan[base], ocsf):
                salen[regla.id] = regla, casados
        return list(salen.values())

    def saltan(self, fuente, vistas, salen):
        """Dos registros iguales en lo que miran las reglas dan lo mismo, así que se evalúan una vez."""
        for libre in (False, True):
            if not (reglas := self.por_fuente.get((fuente, libre))):
                continue
            for vista in vistas:
                clave = fuente, libre, vista.todo()[0] if libre else None, *(tuple(t for t, _ in vista[p]) for p in self.lee[fuente, libre])
                if (casan := self.vistos.get(clave)) is None:
                    if len(self.vistos) >= RECUERDA:
                        self.vistos.clear()
                    casan = self.vistos[clave] = [(r, m) for r in reglas if (m := r.evaluar(vista)) is not None]
                for regla, casados in casan:
                    salen.setdefault(regla.id, (regla, dict(casados)))
