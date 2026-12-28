"""P1, P2 y P3 de la v2 sobre los temas de la v4. Las consultas se leen de la v2, que está congelada, y se cambian dos cosas:
de dónde leen y dónde escriben, y el orden de lo que ocurre en el mismo milisegundo.

  python -m detection.v4.correlacion CARPETA    escribe los ficheros para el cliente SQL de Flink

Cada paso se lanza con `sql-client.sh -i PASO-comun.sql -f PASO.sql`, en el orden de PASOS. Para repetirlos hay que borrar y
crear antes los temas FLUJOS, como en la v2.
"""
from pathlib import Path
import re
import sys

from detection.v3.flink import replace_once
from detection.v4.servicio import EVIDENCIAS

V2 = Path("infra/flink/jobs/v2")
PASOS = ("p1_06_flujo", "p1_08_emision", "p2_02_flujo", "p2_04_emision", "p3_01_flujo", "p3_03_emision")
FLUJOS = {f"det.p{i}_flujo.v4": 3 for i in (1, 2, 3)}
# En la v2 el orden dentro de un milisegundo es el de llegada: al repetir la correlación, una campaña puede empezar en otra
# evidencia, cambiar de identificador y quedar dos veces. Aquí manda el orden que la v2 ya da a las etapas de un mismo segundo.
DESEMPATE = {"p1": "cred DESC", "p2": "tipo, origen", "p3": "rango"}
RANGO = "etapa, CASE etapa WHEN 'escalada' THEN 1 WHEN 'descubrimiento' THEN 2 ELSE 3 END AS rango"


def sql(paso, temas=True):
    """(definiciones comunes, trabajo) de un paso. Sin `temas`, lee y escribe en los de la v2: es para los Flink efímeros de la evaluación."""
    comun = (V2/f"{paso[:2]}_comun.sql").read_text(encoding="utf-8")
    if temas:
        comun = re.sub(r"'topic' = '(.+?)'", lambda m: f"'topic' = '{EVIDENCIAS if m[1] == 'det.alerts' else m[1]+'.v4'}'", comun)
    # Flink lee por defecto lo que está a medio publicar.
    comun = re.sub(r"'properties.group.id' = '(.+?)'",
                   r"'properties.group.id' = '\1-v4', 'properties.isolation.level' = 'read_committed'", comun)
    comun = replace_once(comun, "    ORDER BY ts\n", f"    ORDER BY ts, {DESEMPATE[paso[:2]]}\n")
    if paso.startswith("p3"):
        comun = replace_once(comun, "t_ms, etapa\n    FROM p3_flujo", f"t_ms, {RANGO}\n    FROM p3_flujo")
    return comun, (V2/f"{paso}.sql").read_text(encoding="utf-8")


if __name__ == "__main__":
    for paso in PASOS:
        for nombre, texto in zip((f"{paso}-comun.sql", f"{paso}.sql"), sql(paso)):
            Path(sys.argv[1], nombre).write_text(texto, encoding="utf-8")
