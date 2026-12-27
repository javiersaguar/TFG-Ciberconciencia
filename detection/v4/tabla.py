"""Lectura de campos.yml: de dónde sale cada fuente de Sigma y dónde se guarda cada campo."""
from functools import cache
from pathlib import Path

import yaml
from sigma.pipelines.common import windows_logsource_mapping

TABLA = yaml.safe_load((Path(__file__).parent/"campos.yml").read_text(encoding="utf-8"))
CANALES = TABLA["canales"]
PROPIOS = {CANALES[canal]: eventos for canal, eventos in TABLA["campos"].items()}
CLASES = {(CANALES[canal], n): clase for canal, eventos in TABLA["clases"].items() for n, clase in eventos.items()}
# Los servicios que faltan en pySigma o que tienen otro nombre están en tests/thor.yml de SigmaHQ.
SERVICIOS = {**{k: [v] if isinstance(v, str) else v for k, v in windows_logsource_mapping.items()},
             "ldap": ["Microsoft-Windows-LDAP-Client/Debug"],
             "iis-configuration": ["Microsoft-IIS-Configuration/Operational"],
             "microsoft-servicebus-client": ["Microsoft-ServiceBus-Client/Admin", "Microsoft-ServiceBus-Client/Operational"],
             "smbclient-connectivity": ["Microsoft-Windows-SmbClient/Connectivity"],
             "smbserver-connectivity": ["Microsoft-Windows-SMBServer/Connectivity"]}
CANAL_SERVICIO = {c.lower() for v in SERVICIOS.values() for c in v} - {CANALES["sysmon"]}


class SinFuente(ValueError):
    """La regla pide un registro que la tabla no conoce."""


def fuentes(logsource):
    """Registros a los que se aplica una regla: canal, evento, alias y condición."""
    pide = logsource.category or logsource.service
    if pide in TABLA["sin_registro"]:
        raise SinFuente(TABLA["sin_registro"][pide])
    if logsource.category:
        if logsource.category not in TABLA["categorias"]:
            raise SinFuente(f"categoría {logsource.category}")
        return [dict(canal=CANALES[f["canal"]], evento=f["evento"], alias=f.get("alias", {}), si=f.get("si", {}))
                for f in TABLA["categorias"][logsource.category]]
    if logsource.service:
        if logsource.service not in SERVICIOS:
            raise SinFuente(f"servicio {logsource.service}")
        salen = []
        for canal in map(str.lower, SERVICIOS[logsource.service]):
            # Un evento con campos propios se busca en ellos, y el resto del canal, en unmapped.
            propios = PROPIOS.get(canal, {})
            salen += [dict(canal=canal, evento=n, alias={}, si={}) for n in propios]
            salen.append(dict(canal=canal, evento=None, alias={}, si={}, menos=propios.keys()))
        return salen
    return [dict(canal=None, evento=None, alias={}, si={})]


@cache
def rutas(canal, evento):
    """Campo de Windows -> ruta OCSF, para los campos con atributo propio."""
    return {k: tuple(v.split(".")) for k, v in {**TABLA["comunes"], **PROPIOS.get(canal, {}).get(evento, {})}.items()}


def ruta(canal, evento, campo):
    return rutas(canal, evento).get(campo) or ("unmapped", campo)
