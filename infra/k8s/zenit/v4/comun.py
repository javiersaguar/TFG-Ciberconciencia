"""Perfiles de carga y medidas que se usan dentro y fuera del clúster."""
import hashlib
import json

import numpy as np

# Modo, hora de COMISET, equipos, segundo inicial, segundos y velocidad. Los de E5.2d se llaman igual aquí.
PERFILES = {
    "adjust": ("mixed", 6, 13, 600, 300, 1), "apt": ("control", 6, 13, 0, 3600, 1),
    "background": ("background", 6, 13, 0, 3600, 1), "h6": ("mixed", 6, 13, 0, 3600, 1),
    "h7": ("mixed", 7, 13, 0, 3600, 1), "double": ("mixed", 6, 13, 0, 3600, 2),
    "quad": ("mixed", 6, 13, 0, 3600, 4), "copies": ("mixed", 6, 50, 0, 3600, 1),
    # APT29 entero con el doble de actividad normal, en 18 minutos.
    "short": ("mixed", 6, 13, 600, 2100, 2)}
SIN_APT = {"adjust", "background"}   # No llevan la captura entera


def huella(algo):
    return hashlib.sha256(json.dumps(sorted(algo), ensure_ascii=False).encode()).hexdigest()


def hecho(alerta, secuencias):
    """Con qué se compara una alerta. Windows anota cada arranque dos veces, en Sysmon y en Security, y una secuencia
    avisa con el registro que llega antes. Por eso en ellas cuentan la regla, el equipo y el segundo."""
    if alerta["rule_id"] not in secuencias:
        return alerta["alert_id"]
    return f"{alerta['rule_id']}|{alerta['device']['hostname']}|{alerta['time']//1000}"


def etapas(doc, hechos):
    return [doc["finding_info"]["uid"], [[s["name"], sorted(hechos.get(u, u) for u in s["evidence_uids"])]
                                         for s in sorted(doc["tfg"]["stages"], key=lambda s: s["order"])]]


def percentiles(ms):
    return dict(n=len(ms), **{k: int(np.percentile(ms, p)) for k, p in (("p50", 50), ("p95", 95), ("p99", 99), ("max", 100))}) if ms else {}
