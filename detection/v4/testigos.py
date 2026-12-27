"""Fabrica, para cada regla, un registro de Windows que debería dispararla.

Una regla que no salta con ningún registro posible está cargada, pero no cubre nada. El testigo solo usa los
campos que emite la fuente según tests/logsource.json de SigmaHQ: una regla que pide la línea de órdenes a un
evento de fichero de Sysmon no puede saltar, por bien traducida que esté.
"""
from collections import defaultdict
from itertools import chain, islice, product
import json
import re

from sigma.conditions import ConditionAND, ConditionFieldEqualsValueExpression, ConditionNOT, ConditionOR
from sigma.types import (SigmaBool, SigmaCIDRExpression, SigmaCompareExpression, SigmaExists, SigmaExpansion,
                         SigmaFieldReference, SigmaNull, SigmaNumber, SigmaRegularExpression, SigmaString)

from detection.v4.motor import MULTI, UNO, Vista
from detection.v4.normalizar import CON_MENSAJE
from detection.v4.registro import campos, clave
from detection.v4.tabla import CANALES

INTENTOS, LIBRE = 4000, "palabras sueltas"
METADATOS = {"EventID", "Channel", "Provider_Name", "SourceName", "Computer", "Level", "Keywords", "Message"}


def vocabulario(ruta="data/sigma-7e5653f/tests/logsource.json"):
    """Campos que emite cada fuente. Vacío: la lista oficial no la detalla."""
    with open(ruta, encoding="utf-8") as f:
        oficial = json.load(f)["legit"]["windows"]
    return {**oficial["service"], **oficial["category"]}


def ramas(cond, quiero=True):
    """Combinaciones de comparaciones que cumplen la condición: listas de (campo, valor, si o no)."""
    if isinstance(cond, ConditionNOT):
        return ramas(cond.args[0], not quiero)
    if isinstance(cond, (ConditionAND, ConditionOR)):
        if isinstance(cond, ConditionAND) == quiero:
            # Se vuelve a pedir cada generador: el producto entero no cabe en memoria.
            return (list(chain(*c)) for c in product(*(list(islice(ramas(a, quiero), 60)) for a in cond.args)))
        return chain.from_iterable(ramas(a, quiero) for a in cond.args)
    return iter([[(getattr(cond, "field", None), cond.value, quiero)]])


def ejemplo(patron):
    """Una cadena que cumple una expresión regular. `re` no da el árbol de forma pública estable."""
    import re._parser as arbol

    def de(nodos):
        return "".join(uno(op, v) for op, v in nodos)

    def uno(op, v):
        nombre = str(op)
        if nombre == "LITERAL":
            return chr(v)
        if nombre == "NOT_LITERAL":
            return "a" if v != 97 else "b"
        if nombre == "ANY":
            return "a"
        if nombre == "IN":
            negado = str(v[0][0]) == "NEGATE"
            sirve = lambda c: any(caso(o, x, c) for o, x in v if str(o) != "NEGATE") != negado
            return next(c for c in map(chr, chain(range(97, 123), range(48, 58), range(32, 48), range(58, 97),
                                                  range(123, 0x2100))) if sirve(c))
        if nombre in ("MAX_REPEAT", "MIN_REPEAT", "POSSESSIVE_REPEAT"):
            return de(v[2])*v[0]
        if nombre == "SUBPATTERN":
            return de(v[-1])
        if nombre == "BRANCH":
            return de(v[1][0])
        if nombre == "ATOMIC_GROUP":
            return de(v)
        return ""   # Anclas y miradas: las comprueba después la propia regla

    def caso(op, x, c):
        if str(op) == "LITERAL":
            return ord(c) == x
        if str(op) == "RANGE":
            return x[0] <= ord(c) <= x[1]
        return re.fullmatch({"DIGIT": r"\d", "WORD": r"\w", "SPACE": r"\s", "NOT_DIGIT": r"\D", "NOT_WORD": r"\W",
                             "NOT_SPACE": r"\S"}[str(x).removeprefix("CATEGORY_")], c) is not None
    return de(arbol.parse(patron))


def trozos(v):
    """(principio, medio, final, exacto) que pide un valor."""
    if isinstance(v, SigmaRegularExpression):
        return "", ejemplo(str(v.regexp)), "", None
    if isinstance(v, SigmaString):
        partes = list(v.s)
        plano = "".join("" if p is MULTI else "a" if p is UNO else p for p in partes)
        abre, cierra = partes[:1] == [MULTI], partes[-1:] == [MULTI]
        if abre and cierra:
            return "", plano, "", None
        if abre:
            return "", "", plano, None
        if cierra:
            return plano, "", "", None
        return "", "", "", plano
    if isinstance(v, SigmaCompareExpression):
        n = int(v.number.number)
        return "", "", "", str(n+{"<": -1, ">": 1}.get(v.op.value, 0))
    if isinstance(v, SigmaCIDRExpression):
        return "", "", "", str(v.network[min(1, v.network.num_addresses-1)])
    if isinstance(v, SigmaBool):
        return "", "", "", str(v.boolean).lower()
    if isinstance(v, SigmaNumber):
        return "", "", "", str(v.number)
    raise TypeError(type(v).__name__)


def componer(pedidos):
    """Textos que intentan cumplir a la vez todo lo que se pide de un campo."""
    for eleccion in islice(product(*(v.values if isinstance(v, SigmaExpansion) else [v] for v in pedidos)), 40):
        partes = [trozos(v) for v in eleccion]
        exactos = [p[3] for p in partes if p[3] is not None]
        if exactos:
            yield exactos[0]
            continue
        inicio = max((p[0] for p in partes), key=len)
        medio = list(dict.fromkeys(p[1] for p in partes if p[1]))
        final = max((p[2] for p in partes), key=len)
        yield inicio+" ".join(medio)+final
        yield inicio+" "+" ".join(reversed(medio))+" "+final
        yield inicio+"".join(medio)+final
        yield inicio+" ".join(medio)+"a"+final


def registros(rama):
    """Registros de Windows candidatos para una rama."""
    pedidos, ausentes, copias, distintos, libres = defaultdict(list), set(), [], [], []
    for campo, valor, quiero in rama:
        if campo is None:
            if quiero:
                libres.append(trozos(valor))
        elif isinstance(valor, SigmaNull) or (isinstance(valor, SigmaExists) and not valor.exists):
            ausentes.add(campo) if quiero else pedidos[campo]
        elif isinstance(valor, SigmaExists):
            pedidos[campo] if quiero else ausentes.add(campo)
        elif isinstance(valor, SigmaFieldReference):
            (copias if quiero else distintos).append((campo, valor.field))
        elif quiero:
            pedidos[campo].append(valor)
    if ausentes & set(pedidos):
        return
    opciones = [list(islice(componer(v), 8)) if v else ["a"] for v in pedidos.values()]
    for textos in islice(product(*opciones), 60):
        datos = dict(zip(pedidos, textos))
        for a, b in copias:
            datos[a] = datos.setdefault(b, "a")
        for a, b in distintos:
            if datos.get(a) is not None and datos.get(a) == datos.get(b):
                datos[a] += "b"
        if libres:
            datos[LIBRE] = " ".join("".join(p[:3])+(p[3] or "") for p in libres)
        yield datos


def crudo(datos, regla):
    """El registro tal como lo entrega un recolector."""
    fuente = regla.fuente
    alias, vistos = fuente["alias"], dict(datos)
    evento = {alias.get(k, k): v for k, v in vistos.items()}
    if LIBRE in evento:   # Donde el mensaje no se guarda, la palabra tiene que venir en un campo
        evento["Message" if fuente["canal"] in CON_MENSAJE else "Data"] = evento.pop(LIBRE)
    evento["EventID"] = int(fuente["evento"] or evento.get("EventID", 1))
    evento["Channel"] = fuente["canal"] or evento.get("Channel", CANALES["security"])
    evento["Hostname"] = evento.pop("Computer", "equipo.ejemplo")
    evento["TimeCreated"] = "2026-01-01T00:00:00.000000Z"
    for campo, valores in fuente["si"].items():
        evento.setdefault(campo, valores[0])
    if proveedor := evento.pop("Provider_Name", None) or evento.get("SourceName"):
        evento["SourceName"] = proveedor
    return evento


def fabricar(regla, campos_fuente):
    """Primer registro que dispara la regla original y solo usa campos de la fuente, o None."""
    permitidos = set(campos_fuente) | METADATOS if campos_fuente else None
    numero = regla.fuente["evento"]
    for condicion in regla.sigma.detection.parsed_condition:
        for rama in islice(ramas(condicion.parsed), INTENTOS):
            pide = {c for c, v, quiero in rama if c and quiero and not isinstance(v, SigmaNull)}
            if permitidos and not pide <= permitidos:
                continue
            if numero and any(c == "EventID" and quiero and str(v) != str(numero) for c, v, quiero in rama):
                continue
            for datos in registros(rama):
                evento = crudo(datos, regla)
                leidos = campos(evento)
                if clave(evento) and regla.evaluar(Vista(leidos, leidos.values)) is not None:
                    return evento
    return None
