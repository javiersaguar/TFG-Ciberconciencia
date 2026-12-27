"""Reglas Sigma compiladas. La misma compilación sirve para el registro original y para el evento OCSF:
solo cambia dónde se busca cada campo.
"""
from collections import defaultdict
from ipaddress import ip_address
from pathlib import Path
import re

import yaml
from sigma.collection import SigmaCollection
from sigma.conditions import (ConditionAND, ConditionFieldEqualsValueExpression, ConditionNOT, ConditionOR,
                              ConditionValueExpression)
from sigma.types import (SigmaBool, SigmaCasedString, SigmaCIDRExpression, SigmaCompareExpression, SigmaExists,
                         SigmaExpansion, SigmaFieldReference, SigmaNull, SigmaNumber, SigmaRegularExpression, SigmaString,
                         SpecialChars)

from detection.loader import rule_summary
from detection.v4.normalizar import leer, texto
from detection.v4.registro import campos, clave, plano
from detection.v4.tabla import SinFuente, fuentes, ruta, rutas

MULTI, UNO = SpecialChars.WILDCARD_MULTI, SpecialChars.WILDCARD_SINGLE
RETIRADAS = yaml.safe_load((Path(__file__).parent/"retiradas.yml").read_text(encoding="utf-8"))
SENALES = yaml.safe_load((Path(__file__).parent/"senales.yml").read_text(encoding="utf-8"))
HORA = 3_600_000
PEDIR, USAR = 4656, 4663   # Windows anota el acceso a un objeto dos veces: al pedirlo y al usarlo
APERTURA = ("ProcessId", "HandleId", "ObjectName")
COMPARA = {"<": float.__lt__, "<=": float.__le__, ">": float.__gt__, ">=": float.__ge__}


class NoCompila(ValueError):
    """La regla usa algo que el motor no sabe evaluar."""


class Vista(dict):
    """Campos ya leídos de un evento. Cientos de reglas miran los mismos."""

    def __init__(self, evento, libre):
        self.evento, self.libre = evento, libre

    def __missing__(self, partes):
        valor = leer(self.evento, partes)
        valores = valor if isinstance(valor, list) else [] if valor is None else [valor]
        self[partes] = textos = [(t := texto(v), t.lower()) for v in valores]
        return textos

    def todo(self):
        """Texto donde se buscan las palabras clave sin campo."""
        if callable(self.libre):
            t = " ".join(texto(v) for v in self.libre() if v is not None)
            self.libre = (t, t.lower())
        return self.libre


def es_senal(sigma, fichero):
    """La regla deja constancia de lo que ve, pero no avisa."""
    avisaba = any(f"/rules/windows/{c}/" in fichero for c in SENALES["ya_avisaban"])
    return str(sigma.id) in SENALES["reglas"] or not avisaba and sigma.level.name.lower() in SENALES["niveles"]


def comodines(valor, con_mayusculas=False):
    """Función texto -> bool para una cadena de Sigma con sus comodines."""
    partes = [p if isinstance(p, str) or p in (MULTI, UNO) else None for p in valor.s]
    if None in partes:
        raise NoCompila("marcador sin sustituir")
    fijo = "".join(p for p in partes if isinstance(p, str))
    if not con_mayusculas:
        fijo = fijo.lower()
    i = 0 if con_mayusculas else 1
    forma = tuple("t" if isinstance(p, str) else "*" if p is MULTI else "?" for p in partes)
    if forma in ((), ("t",)):
        return lambda t: t[i] == fijo
    if forma == ("*",):
        return lambda t: True
    if forma == ("*", "t", "*"):
        return lambda t: fijo in t[i]
    if forma == ("t", "*"):
        return lambda t: t[i].startswith(fijo)
    if forma == ("*", "t"):
        return lambda t: t[i].endswith(fijo)
    patron = "".join(re.escape(p) if isinstance(p, str) else ".*" if p is MULTI else "." for p in partes)
    rx = re.compile(patron, re.S | (0 if con_mayusculas else re.I))
    return lambda t: rx.fullmatch(t[0]) is not None


def valor(v):
    if isinstance(v, SigmaExpansion):   # Variantes de un modificador: guiones, desplazamientos de Base64
        fs = [valor(x) for x in v.values]
        return lambda t: any(f(t) for f in fs)
    if isinstance(v, SigmaString):
        return comodines(v, isinstance(v, SigmaCasedString))
    if isinstance(v, SigmaRegularExpression):
        rx = re.compile(str(v.regexp), sum(v.sigma_to_python_flags[f] for f in v.flags))
        return lambda t: rx.search(t[0]) is not None
    if isinstance(v, SigmaCompareExpression):
        limite, compara = float(v.number.number), COMPARA.get(v.op.value)
        if compara is None:
            raise NoCompila(f"comparación {v.op}")

        def numerico(t):
            try:
                return compara(float(t[0]), limite)
            except ValueError:
                return False
        return numerico
    if isinstance(v, SigmaCIDRExpression):
        red = v.network

        def en_red(t):
            try:
                ip = ip_address(t[0])
            except ValueError:
                return False
            return ip in red
        return en_red
    if type(v) is SigmaNumber or isinstance(v, SigmaBool):
        fijo = str(v.number) if type(v) is SigmaNumber else str(v.boolean).lower()
        return lambda t: t[1] == fijo
    raise NoCompila(type(v).__name__)


def compilar(cond, donde):
    """Condición de Sigma -> función (vista, casados) -> bool. `donde` da la ruta de cada campo."""
    if isinstance(cond, ConditionAND):
        fs = [compilar(a, donde) for a in cond.args]
        return lambda v, m: all(f(v, m) for f in fs)
    if isinstance(cond, ConditionOR):
        fs = [compilar(a, donde) for a in cond.args]
        return lambda v, m: any(f(v, m) for f in fs)
    if isinstance(cond, ConditionNOT):
        f = compilar(cond.args[0], donde)
        return lambda v, m: not f(v, {})
    if isinstance(cond, ConditionValueExpression):
        if isinstance(cond.value, SigmaRegularExpression):
            busca, patron = valor(cond.value), str(cond.value.regexp)
            return lambda v, m: busca(v.todo()) and bool(m.setdefault("_palabras_clave", [patron]))
        if not isinstance(cond.value, SigmaString):
            raise NoCompila(f"palabra clave {type(cond.value).__name__}")
        libre = SigmaString()
        libre.s = (MULTI, *cond.value.s[cond.value.s[:1] == (MULTI,):], MULTI)
        dentro, palabra = comodines(libre), str(cond.value)

        def clave_libre(v, m):
            if not dentro(v.todo()):
                return False
            m.setdefault("_palabras_clave", []).append(palabra)
            return True
        return clave_libre
    if not isinstance(cond, ConditionFieldEqualsValueExpression):
        raise NoCompila(type(cond).__name__)
    partes = donde(cond.field)
    if isinstance(cond.value, SigmaNull):
        return lambda v, m: not v[partes]
    if isinstance(cond.value, SigmaExists):
        existe = cond.value.exists
        return lambda v, m: bool(v[partes]) == existe
    if isinstance(cond.value, SigmaFieldReference):
        if cond.value.starts_with or cond.value.ends_with:
            raise NoCompila("referencia parcial a otro campo")
        otra = donde(cond.value.field)
        prueba = lambda v: any(a[1] == b[1] for a in v[partes] for b in v[otra])
    else:
        f = valor(cond.value)
        prueba = lambda v: any(map(f, v[partes]))
    nombre = ".".join(partes)

    def campo(v, m):
        if not prueba(v):
            return False
        m[nombre] = v[partes][0][0]
        return True
    return campo


class Regla:
    """Una regla compilada para uno de los registros a los que se aplica."""

    def __init__(self, sigma, fuente, original, senal):
        canal, numero, alias = fuente["canal"], fuente["evento"], fuente["alias"]

        def donde(campo):
            campo = alias.get(campo, campo)
            return (campo,) if original else ruta(canal, numero, campo)
        self.sigma, self.fuente, self.senal, self.summary = sigma, fuente, senal, rule_summary(sigma)
        self.id = self.summary["rule_id"]
        self.si = [(donde(k), {x.lower() for x in v}) for k, v in fuente["si"].items()]
        self.condiciones = [compilar(c.parsed, donde) for c in sigma.detection.parsed_condition]
        self.agrupar = [donde(campo) for campo in sigma.custom_attributes.get("agrupar", ())]

    def evaluar(self, vista):
        """Campos que han casado, o None si la regla no salta."""
        if not all(any(t[1] in v for t in vista[p]) for p, v in self.si):
            return None
        for condicion in self.condiciones:
            casados = {}
            if condicion(vista, casados):
                return casados
        return None

    def grupo(self, ocsf):
        """(lo que comparten dos alertas que cuentan lo mismo, número de evento), o None si la alerta cuenta siempre."""
        canal, numero, partes = ocsf["tfg"]["source_channel"], int(ocsf["tfg"]["source_event_id"]), self.agrupar
        if canal == "security" and numero in (PEDIR, USAR):
            partes = [ruta(canal, numero, campo) for campo in APERTURA]
            # Windows escribe 0x0 cuando no ha guardado el identificador.
            if leer(ocsf, partes[1]) in (None, "0x0") or None in (leer(ocsf, partes[0]), leer(ocsf, partes[2])):
                return None
        if not partes:
            return None
        valores = (texto(leer(ocsf, p)) for p in partes)
        return (ocsf["tfg"]["dataset_id"], ocsf["device"]["hostname"], self.id, *valores), numero


class Repetidas:
    """Dice si una alerta cuenta otra vez lo que ya contó otra de la misma regla en la última hora.

    En un acceso a un objeto, lo que se cuenta es la apertura. El identificador se reutiliza, así que cada
    petición es una apertura nueva y solo el uso puede repetirla. A veces el uso llega antes que su petición.
    """

    def __init__(self):
        self.ultima = {}

    def __call__(self, grupo, ms):
        if grupo is None:
            return False
        comun, numero = grupo
        antes, anterior = self.ultima.get(comun, (ms-HORA, None))
        if numero == PEDIR:
            repite = anterior == USAR and 0 <= antes-ms < HORA
        elif numero == USAR:
            repite = anterior == PEDIR and 0 <= ms-antes < HORA
        else:
            repite = abs(ms-antes) < HORA
        if numero == PEDIR or not repite:
            self.ultima[comun] = ms, numero
        return repite


class Motor:
    """Reglas de unas carpetas, agrupadas por el registro al que se aplican.

    Con `original`, las reglas buscan los campos con su nombre de Windows. Es la referencia contra la que
    se comprueba la traducción.
    """

    def __init__(self, carpetas, original=False):
        self.por_fuente, self.reglas, self.retiradas = defaultdict(list), {}, []
        for carpeta in map(Path, carpetas):
            for fichero in sorted(carpeta.rglob("*.yml")) if carpeta.is_dir() else [carpeta]:
                for sigma in SigmaCollection.from_yaml(fichero.read_text(encoding="utf-8")).rules:
                    if sigma.logsource.product == "windows":   # Las de amenazas emergentes son de varios sistemas
                        self.anadir(sigma, original, fichero.as_posix())

    def anadir(self, sigma, original, fichero=""):
        if str(sigma.id) in RETIRADAS:
            self.retiradas.append((str(sigma.id), sigma.title, RETIRADAS[str(sigma.id)]))
            return
        try:
            compiladas = [Regla(sigma, f, original, es_senal(sigma, fichero)) for f in fuentes(sigma.logsource)]
        except (NoCompila, SinFuente) as motivo:
            self.retiradas.append((str(sigma.id), sigma.title, str(motivo)))
            return
        self.reglas[str(sigma.id)] = compiladas
        for regla in compiladas:
            self.por_fuente[regla.fuente["canal"], regla.fuente["evento"]].append(regla)

    def evaluar(self, canal, numero, vista):
        salen = []
        for k in ((canal, numero), (canal, None), (None, None)):
            for regla in self.por_fuente.get(k, ()):
                if (casados := regla.evaluar(vista)) is not None:
                    salen.append((regla, casados))
        return salen

    def detectar(self, ocsf):
        """Reglas que saltan en un evento normalizado: [(regla, campos que casan)]."""
        canal, numero = ocsf["tfg"]["source_channel"], int(ocsf["tfg"]["source_event_id"])

        def valores():
            yield from ocsf["unmapped"].values()
            for partes in set(rutas(canal, numero).values()):
                yield leer(ocsf, partes)
        return self.evaluar(canal, numero, Vista(ocsf, valores))

    def detectar_original(self, evento):
        """Lo mismo, sobre el registro de Windows sin traducir."""
        crudo = plano(evento)
        if (k := clave(crudo)) is None:
            return []
        datos = campos(crudo)
        return self.evaluar(*k, Vista(datos, datos.values))
