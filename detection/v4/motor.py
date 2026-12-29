"""Reglas Sigma compiladas. La misma compilación sirve para el registro original y para el evento OCSF:
solo cambia dónde se busca cada campo.
"""
from collections import defaultdict, namedtuple
import copy
from ipaddress import ip_address
from pathlib import Path
import re

import yaml
from sigma.collection import SigmaCollection
from sigma.conditions import (ConditionAND, ConditionFieldEqualsValueExpression, ConditionNOT, ConditionOR,
                              ConditionValueExpression)
from sigma.correlations import SigmaCorrelationRule, SigmaCorrelationType
from sigma.filters import SigmaFilter
from sigma.types import (SigmaBool, SigmaCasedString, SigmaCIDRExpression, SigmaCompareExpression, SigmaExists,
                         SigmaExpansion, SigmaFieldReference, SigmaNull, SigmaNumber, SigmaRegularExpression, SigmaString,
                         SpecialChars)

from detection.loader import rule_summary
from detection.v4.normalizar import leer, texto
from detection.v4.orden import formas
from detection.v4.registro import campos, clave, plano
from detection.v4.tabla import SinFuente, fuentes, ruta, rutas

MULTI, UNO = SpecialChars.WILDCARD_MULTI, SpecialChars.WILDCARD_SINGLE
RETIRADAS = yaml.safe_load((Path(__file__).parent/"retiradas.yml").read_text(encoding="utf-8"))
SENALES = yaml.safe_load((Path(__file__).parent/"senales.yml").read_text(encoding="utf-8"))
# Programas legítimos conocidos que no cuentan para una regla concreta. El criterio está en docs/v4-registros.md.
FILTROS = [SigmaFilter.from_yaml(f.read_text(encoding="utf-8"))
           for f in sorted((Path(__file__).parent.parent/"rules/filtros").glob("*.yml"))]
HORA = 3_600_000
DIA = 24*HORA
RECUERDA = 50_000   # Combinaciones de valores que guarda el motor antes de empezar de nuevo
PEDIR, USAR = 4656, 4663   # Windows anota el acceso a un objeto dos veces: al pedirlo y al usarlo
APERTURA = ("ProcessId", "HandleId", "ObjectName")
SIN_TEXTO = SigmaNull, SigmaExists, SigmaFieldReference   # No se comparan con el texto del campo
ORDENES = "CommandLine", "ParentCommandLine", "ImagePath", "ServiceFileName"
DESFASE = 1000   # Hay recolectores que no guardan los milisegundos
PROGRAMA = re.compile(r"(.+?\.(?:exe|scr|com|pif|sys))(?:\s|$)")   # Una ruta sin comillas puede llevar espacios
Paso = namedtuple("Paso", "numero total plazo")   # Qué parte de una secuencia es una regla, y en cuánto tiempo tiene que acabar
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

    def con(self, otras):
        """El mismo evento con otras formas de escribir sus órdenes, además de la original. A una regla le basta con que case
        una, y para que un filtro la calle también."""
        vista = Vista(self.evento, (t := " ".join((self.todo()[0], *(f for fs in otras.values() for f in fs))), t.lower()))
        vista.update(self)
        vista.update({p: self[p]+[(f, f.lower()) for f in fs] for p, fs in otras.items()})
        return vista


def es_senal(sigma):
    """La regla deja constancia de lo que ve, pero no avisa. La vara es la misma para todas."""
    return str(sigma.id) in SENALES["reglas"] or sigma.level.name.lower() in SENALES["niveles"]


def es_evidencia(sigma, fichero):
    """Lo que leen P1, P2 y P3: las alertas, y las señales de las reglas con las que se validaron."""
    de_la_v2 = any(f"/rules/windows/{c}/" in fichero for c in SENALES["carpetas_v2"]) and str(sigma.id) not in SENALES["nuevas"]
    return de_la_v2 or not es_senal(sigma)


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


def alternativas(valores):
    """Función texto -> bool que se cumple con cualquiera de los valores. Los de texto se miran juntos: hay reglas con cientos."""
    iguales, principios, finales, dentro, otras, quedan = set(), [], [], [], [], list(valores)
    sitio = {(): lambda _: iguales.add(""), (0,): iguales.add, (0, 1): principios.append, (1, 0): finales.append, (1, 0, 1): dentro.append}
    while quedan:
        v = quedan.pop()
        if isinstance(v, SigmaExpansion):
            quedan += v.values
        elif type(v) is SigmaString and (forma := tuple(0 if isinstance(p, str) else 1 if p is MULTI else 2 for p in v.s)) in sitio:
            sitio[forma]("".join(p for p in v.s if isinstance(p, str)).lower())
        else:
            otras.append(valor(v))
    principios, finales = tuple(principios), tuple(finales)

    def alguna(t):
        bajo = t[1]
        if bajo in iguales or bajo.startswith(principios) or bajo.endswith(finales):
            return True
        for x in dentro:
            if x in bajo:
                return True
        for f in otras:
            if f(t):
                return True
        return False
    return alguna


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
        todas = [compilar(a, donde) for a in cond.args]

        def cada_una(v, m):
            for f in todas:
                if not f(v, m):
                    return False
            return True
        return cada_una
    if isinstance(cond, ConditionOR):
        if {type(a) for a in cond.args} == {ConditionFieldEqualsValueExpression} and len({a.field for a in cond.args}) == 1 \
                and not any(isinstance(a.value, SIN_TEXTO) for a in cond.args):
            return casa(donde(cond.args[0].field), alternativas(a.value for a in cond.args))
        varias = [compilar(a, donde) for a in cond.args]

        def alguna(v, m):
            for f in varias:
                if f(v, m):
                    return True
            return False
        return alguna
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
        otra, nombre = donde(cond.value.field), ".".join(partes)

        def iguales(v, m):
            if not any(a[1] == b[1] for a in v[partes] for b in v[otra]):
                return False
            m[nombre] = v[partes][0][0]
            return True
        return iguales
    return casa(partes, valor(cond.value))


def casa(partes, prueba):
    """Algún valor del campo cumple la prueba. Se anota el campo, no cuál de las alternativas ha sido."""
    nombre = ".".join(partes)

    def campo(v, m):
        textos = v[partes]
        for t in textos:
            if prueba(t):
                m[nombre] = textos[0][0]
                return True
        return False
    return campo


def hojas(cond):
    if isinstance(cond, (ConditionAND, ConditionOR, ConditionNOT)):
        for a in cond.args:
            yield from hojas(a)
    else:
        yield cond


def nombre(orden):
    """Nombre del fichero de una ruta, o el del programa de una orden con sus parámetros."""
    orden = orden.strip().lower()
    if orden.startswith('"'):
        orden = orden[1:].partition('"')[0]
    elif m := PROGRAMA.match(orden):
        orden = m[1]
    return re.split(r"[\\/]", orden)[-1]


class Regla:
    """Una regla compilada para uno de los registros a los que se aplica. En una secuencia hay una por cada paso."""

    def __init__(self, sigma, fuente, original, fichero, paso=None, comun=None):
        canal, numero, alias = fuente["canal"], fuente["evento"], fuente["alias"]
        self.lee = set()

        def donde(campo):
            campo = alias.get(campo, campo)
            partes = (campo,) if original else ruta(canal, numero, campo)
            self.lee.add(partes)
            return partes
        self.sigma, self.fuente, self.summary, self.fichero = sigma, fuente, rule_summary(sigma), fichero
        self.id, self.menos = self.summary["rule_id"], fuente.get("menos", ())
        self.senal, self.evidencia = es_senal(sigma), es_evidencia(sigma, fichero)
        self.si = [(donde(k), {x.lower() for x in v}) for k, v in fuente["si"].items()]
        self.condiciones = [compilar(c.parsed, donde) for c in sigma.detection.parsed_condition]
        self.todo = any(isinstance(h, ConditionValueExpression) for c in sigma.detection.parsed_condition for h in hojas(c.parsed))
        self.agrupar = [donde(campo) for campo in sigma.custom_attributes.get("agrupar", ())]
        self.paso, self.comun = paso, comun and donde(comun)

    def evaluar(self, vista):
        """Campos que han casado, o None si la regla no salta."""
        if self.si and not all(any(t[1] in v for t in vista[p]) for p, v in self.si):
            return None
        for condicion in self.condiciones:
            casados = {}
            if condicion(vista, casados):
                return casados
        return None

    def grupo(self, ocsf):
        """(lo que comparten dos alertas que cuentan lo mismo, número de evento), o None si la alerta cuenta siempre.
        En una secuencia, (lo que comparten sus pasos, qué paso es)."""
        if self.paso:
            return (ocsf["tfg"]["dataset_id"], ocsf["device"]["hostname"], self.id, nombre(texto(leer(ocsf, self.comun)))), self.paso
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

    También lleva por qué paso va cada secuencia: solo avisa el último, y una vez por cada comienzo.
    """

    def __init__(self):
        self.ultima, self.techo = {}, RECUERDA

    def __call__(self, grupo, ms):
        if grupo is None:
            return False
        comun, numero = grupo
        if isinstance(numero, Paso):
            return not self.completa(comun, numero, ms)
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

    def completa(self, comun, paso, ms):
        if paso.numero == 1:
            self.ultima[comun] = ms, 1, paso.plazo
            return False
        inicio, van, _ = self.ultima.get(comun, (ms, 0, 0))
        if van != paso.numero-1 or not -DESFASE <= ms-inicio <= paso.plazo:
            return False
        self.ultima[comun] = inicio, paso.numero, paso.plazo
        return paso.numero == paso.total

    def olvidar(self):
        """Quita lo que un equipo dejó de hacer hace más de un día, y las secuencias a las que se les ha pasado el plazo.
        Así no crece sin fin. Devuelve lo que quita."""
        if len(self.ultima) < self.techo:
            return []
        reciente = {}
        for (captura, equipo, *_), (ms, *_) in self.ultima.items():
            reciente[captura, equipo] = max(ms, reciente.get((captura, equipo), ms))
        viejos = [g for g, (ms, _, *plazo) in self.ultima.items() if reciente[g[0], g[1]]-ms > (plazo or [DIA])[0]]
        for grupo in viejos:
            del self.ultima[grupo]
        self.techo = max(RECUERDA, 2*len(self.ultima))
        return viejos


class Motor:
    """Reglas de unas carpetas, agrupadas por el registro al que se aplican.

    Con `original`, las reglas buscan los campos con su nombre de Windows. Es la referencia contra la que
    se comprueba la traducción.
    """

    def __init__(self, carpetas, original=False):
        self.por_fuente, self.reglas, self.retiradas, self.original = defaultdict(list), {}, [], original
        for carpeta in map(Path, carpetas):
            for fichero in sorted(carpeta.rglob("*.yml")) if carpeta.is_dir() else [carpeta]:
                reglas = SigmaCollection.from_yaml(fichero.read_text(encoding="utf-8")).rules
                if secuencias := [s for s in reglas if isinstance(s, SigmaCorrelationRule)]:
                    for secuencia in secuencias:   # Las demás del fichero son sus pasos
                        self.anadir_secuencia(secuencia, original, fichero.as_posix())
                    continue
                for sigma in reglas:
                    if sigma.logsource.product == "windows":   # Las de amenazas emergentes son de varios sistemas
                        self.anadir(sigma, original, fichero.as_posix())

    def anadir_secuencia(self, secuencia, original, fichero=""):
        """Cada paso es una regla normal con el nombre, el nivel y las técnicas de la secuencia."""
        if secuencia.type != SigmaCorrelationType.TEMPORAL_ORDERED or len(secuencia.group_by or ()) != 1:
            raise NoCompila(f"{fichero}: solo se admiten secuencias ordenadas que comparten un campo")
        campos_ = {r.reference: c for r, c in secuencia.aliases.aliases[secuencia.group_by[0]].mapping.items()}
        for n, referencia in enumerate(secuencia.rules, 1):
            sigma = copy.copy(referencia.rule)
            for dato in ("id", "title", "level", "status", "tags"):
                setattr(sigma, dato, getattr(secuencia, dato))
            self.anadir(sigma, original, fichero, Paso(n, len(secuencia.rules), 1000*secuencia.timespan.seconds),
                        campos_[referencia.reference])

    def anadir(self, sigma, original, fichero="", paso=None, comun=None):
        if str(sigma.id) in RETIRADAS:
            self.retiradas.append((str(sigma.id), sigma.title, RETIRADAS[str(sigma.id)]))
            return
        for filtro in FILTROS:
            sigma = filtro.apply_on_rule(sigma)
        try:
            compiladas = [Regla(sigma, f, original, fichero, paso, comun) for f in fuentes(sigma.logsource)]
        except (NoCompila, SinFuente) as motivo:
            self.retiradas.append((str(sigma.id), sigma.title, str(motivo)))
            return
        self.reglas[str(sigma.id)] = compiladas   # De una secuencia queda el último paso, que es el que avisa
        self.candidatas, self.vistos = {}, {}
        for regla in compiladas:
            self.por_fuente[regla.fuente["canal"], regla.fuente["evento"]].append(regla)

    def evaluar(self, canal, numero, vista):
        """Dos registros iguales en todo lo que miran las reglas dan lo mismo, así que se evalúan una vez. Las que buscan
        palabras en el registro entero se evalúan siempre."""
        if (canal, numero) not in self.candidatas:
            reglas = [r for k in ((canal, numero), (canal, None), (None, None)) for r in self.por_fuente.get(k, ())
                      if numero not in r.menos]
            fijas, libres = [r for r in reglas if not r.todo], [r for r in reglas if r.todo]
            lee = set().union(*(r.lee for r in fijas))
            ordenes = {(campo,) if self.original else ruta(canal, numero, campo) for campo in ORDENES}
            self.candidatas[canal, numero] = fijas, libres, sorted(lee), sorted(ordenes if libres else ordenes & lee)
        fijas, libres, lee, ordenes = self.candidatas[canal, numero]
        valores = canal, numero, *(tuple(t for t, _ in vista[p]) for p in lee)
        otras = {p: fs for p in ordenes if (fs := [f for t, _ in vista[p] for f in formas(t)])}
        if (salen := self.vistos.get(valores)) is None:
            if len(self.vistos) >= RECUERDA:
                self.vistos.clear()
            salen = self.vistos[valores] = self.saltan(fijas, vista, otras)
        return [(r, dict(m)) for r, m in salen] + self.saltan(libres, vista, otras)

    @staticmethod
    def saltan(reglas, vista, otras):
        """Las que saltan con el registro tal cual y, si trae una orden que se puede escribir de otra forma, también las que
        saltan así. Lo segundo solo añade: una secuencia no lo mira, porque repetir un paso la haría empezar de nuevo."""
        salen = [(r, m) for r in reglas if (m := r.evaluar(vista)) is not None]
        if otras and reglas:
            ya, limpia = {r.id for r, _ in salen}, vista.con(otras)
            for r in reglas:
                if r.paso is None and r.id not in ya and (r.todo or r.lee & otras.keys()) and (m := r.evaluar(limpia)) is not None:
                    salen.append((r, {**m, "_orden_limpia": next(fs[0] for p, fs in otras.items() if r.todo or p in r.lee)}))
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
