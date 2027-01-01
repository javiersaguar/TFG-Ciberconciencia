"""Dónde se pierde cada acción de un ataque etiquetado. Sirve para cualquier conjunto: solo necesita una fila por acción.

Los pasos van en orden y cada uno se arregla en un sitio distinto:

    sin registro   no hay ningún suceso suyo en los datos           no tiene arreglo: el sensor no lo vio
    sin leer       lo hay, pero el lector no saca nada útil         lector (pipeline/normalize)
    sin regla      se lee, y ninguna regla dice nada                reglas
    otra técnica   una regla avisa, con una técnica distinta        se revisa: puede ser otra forma de llamarlo
    señal          su técnica queda anotada, sin avisar             suele ser lo correcto en el descubrimiento
    alerta         una alerta dice su técnica
"""
from collections import Counter
import json
from pathlib import Path

# ATT&CK cambia de identificador algunas técnicas y cada conjunto usa la versión de su año: T1562.004 es hoy T1686.
RENOMBRADAS = json.loads((Path(__file__).parent/"attack-coverage/renombradas-v19.json").read_text(encoding="utf-8"))
PASOS = "sin registro", "sin leer", "sin regla", "otra técnica", "señal", "alerta"


def familia(tecnica):
    """La técnica vigente, sin subtécnica: «T1562.004: …» -> T1686."""
    tecnica = tecnica.upper().removeprefix("ATTACK.").split(":")[0].strip().replace("-", ".")
    return RENOMBRADAS.get(tecnica, tecnica).split(".")[0]


def paso(quiere, registrado, leido, reglas):
    """El paso más lejano al que llega una acción."""
    suyas = [r for r in reglas if familia(quiere) in map(familia, r.summary["techniques"])]
    if any(not r.senal for r in suyas):
        return "alerta"
    return "señal" if suyas else "otra técnica" if reglas else "sin regla" if leido else "sin leer" if registrado else "sin registro"


def fila(tecnica, registrado, leido, reglas, propias):
    """Una acción medida dos veces: con las reglas públicas y añadiendo las de la carpeta `propias`. «avisa» es cualquier alerta."""
    reglas = list(reglas)
    publicas = [r for r in reglas if propias not in r.fichero]
    return dict(tecnica=familia(tecnica), publicas=paso(tecnica, registrado, leido, publicas), todas=paso(tecnica, registrado, leido, reglas),
                avisa_publicas=any(not r.senal for r in publicas), avisa=any(not r.senal for r in reglas))


def tabla(filas, por_tecnica=True):
    lineas = [f"{len(filas)} acciones"]
    for cual in ("publicas", "todas"):
        c = Counter(f[cual] for f in filas)
        avisa = sum(f["avisa_publicas" if cual == "publicas" else "avisa"] for f in filas)
        lineas.append(f"  {cual:9}" + "".join(f"  {p}: {c[p]}" for p in PASOS) + f"  | con alguna alerta: {avisa}")
    for t, n in Counter(f["tecnica"] for f in filas).most_common() if por_tecnica else ():
        c = Counter(f["todas"] for f in filas if f["tecnica"] == t)
        lineas.append(f"  {t} {n:4}" + "".join(f"  {p}: {c[p]}" for p in PASOS if c[p]))
    return "\n".join(lineas)
