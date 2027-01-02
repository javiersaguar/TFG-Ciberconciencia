"""Agrupa los avisos repetidos. Un programa en bucle da 100.000 iguales, y una campaña que los guarda todos pasa de 1 MB, que es
lo más que admite un mensaje de Redpanda: Flink se para."""
from collections import OrderedDict
import re

from detection.v4.motor import RECUERDA

MINUTO = 60_000
DE_TODO = "c0d3734d-330f-4a03-aae2-65dacc6a8222"   # Webshell Remote Command Execution: avisa de todo lo que ejecuta www-data
# Con lo que empieza una campaña: una escalada en P3, unas credenciales en P1. Una señal acompaña, pero no abre ninguna: usar sudo
# a diario es «T1548» y cualquier administrador abriría una.
ANCLAS = re.compile(r"T(1548|1134|1055|1068|1003)")


def prueba(alerta, senal):
    """True si la alerta sirve de prueba a los patrones."""
    return alerta["rule_id"] != DE_TODO and not (senal and any(map(ANCLAS.match, alerta["attack"]["technique_ids"])))


class Repetidas:
    """Por equipo: el mismo aviso con los mismos datos sale una vez por minuto, y cada regla deja una prueba por minuto."""

    def __init__(self):
        self.ultima = OrderedDict()

    def nueva(self, clave, ms):
        antes = self.ultima.get(clave)
        if antes is not None and abs(ms-antes) < MINUTO:
            return False
        self.ultima.pop(clave, None)
        self.ultima[clave] = ms
        if len(self.ultima) > RECUERDA:
            self.ultima.popitem(last=False)
        return True

    def __call__(self, alerta):
        """(si sale, si además es la primera de su regla en este minuto)."""
        regla = alerta["tfg"]["dataset_id"], alerta["device"]["hostname"], alerta["rule_id"]
        distinta = self.nueva((regla, *sorted(map(str, alerta["matched_fields"].items()))), alerta["time"])
        primera = self.nueva(regla, alerta["time"])
        return distinta or primera, primera   # La prueba de un minuto siempre sale también como aviso
