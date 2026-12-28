"""Normalizador v4: el evento OCSF de la v2 más todo lo que se perdía del registro de Windows."""
from detection.v4.registro import campos, clave, plano
from detection.v4.tabla import CANAL_SERVICIO, CLASES, ruta
from pipeline.normalize.fa_registry import normalize as normalize_v2
from pipeline.normalize.ocsf_common import base_event
from pipeline.normalize.registry import UnmappedEvent

# Fuera de estos canales, el mensaje solo repite los campos. En ellos es a veces lo único que hay.
CON_MENSAJE = CANAL_SERVICIO - {"security"}
# Clase 0, Base Event: la que da OCSF a un evento que no encaja en ninguna otra.
BASE = dict(clase=0, actividad=0, nombre="Base Event: Unknown")


def texto(valor):
    return str(valor).lower() if isinstance(valor, bool) else str(valor)


def leer(evento, partes):
    for parte in partes:
        evento = evento.get(parte) if isinstance(evento, dict) else None
    return evento


def poner(evento, partes, valor):
    for parte in partes[:-1]:
        if not isinstance(evento.get(parte), dict):
            evento[parte] = {}
        evento = evento[parte]
    evento[partes[-1]] = valor


def sin_mapeador(crudo, clase):
    """Evento con la clase que le da campos.yml. Las extensiones de OCSF numeran sus clases como 201004."""
    ocsf = base_event(crudo, clase["clase"], clase["clase"] // 1000 % 100, clase["actividad"])
    ocsf["type_name"] = clase["nombre"]
    if "status_id" in clase:
        ocsf["status_id"] = clase["status_id"]
    return ocsf


def completar(ocsf):
    """Lo que cada mapeador de la v2 rellena a mano: el nombre del fichero y el identificador como entero."""
    for partes in (("actor", "process"), ("process",), ("file",), ("driver", "file")):
        if (algo := leer(ocsf, partes)) is None:
            continue
        if fichero := algo.get("path") or leer(algo, ("file", "path")):
            algo["name"] = str(fichero).rsplit("\\", 1)[-1]
        if texto(algo.get("pid")).isdecimal():
            algo["pid"] = int(algo["pid"])


def normalizar(evento, dataset_id=None, ordinal=None):
    """Lanza UnmappedEvent si ningún mapeador ni ninguna regla necesita el registro."""
    crudo = plano(evento)
    canal, numero = clave(crudo) or (None, None)
    clase = None
    try:
        ocsf = normalize_v2(evento, dataset_id=dataset_id, ordinal=ordinal)
    except UnmappedEvent:
        clase = CLASES.get((canal, numero), BASE)
        if clase is BASE and canal not in CANAL_SERVICIO:
            raise
        ocsf = sin_mapeador(crudo if ordinal is None else {**crudo, "_tfg_ordinal": ordinal}, clase)
        ocsf["tfg"]["dataset_id"] = dataset_id
        if "_tfg_source_ref" in evento:
            ocsf["unmapped"]["source_ref"] = evento["_tfg_source_ref"]
    # Los mapeadores de la v2 dejan vacío el campo que no venía. Para una regla no es lo mismo vacío que ausente.
    ocsf["unmapped"] = {k: v for k, v in ocsf["unmapped"].items() if k != "comiset_source" and v not in (None, "")}
    for campo, valor in campos(crudo).items():
        # El canal y el número ya están en su sitio, y el canal, en minúsculas a propósito.
        if campo in ("Channel", "EventID") or (campo == "Message" and canal not in CON_MENSAJE):
            continue
        partes = ruta(canal, numero, campo)
        # Donde la v2 ya guarda el mismo valor con su tipo (un puerto como entero), se deja.
        if texto(leer(ocsf, partes)) != texto(valor):
            poner(ocsf, partes, valor)
    if clase:
        completar(ocsf)
    return ocsf
