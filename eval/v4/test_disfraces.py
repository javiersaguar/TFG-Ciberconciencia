"""Pruebas del examen con órdenes disfrazadas."""
from random import Random

import pytest

from detection.v4.orden import formas
from eval.v4.disfraces import CODIFICAR, contar, disfrazar, VARIOS


@pytest.mark.parametrize("orden, programa, truco, vale", [
    ("net user pepe /add", "net", "Comillas de más", True), ("net user pepe /add", "net", "- por / y al revés", False),
    ("cmd /c whoami", "cmd", "Circunflejos en cmd", True), ("reg add HKLM\\X /f", "reg", VARIOS, True),
    ("powershell -w hidden -c whoami", "powershell", CODIFICAR, True), ("powershell -enc QQBBAEEAQQBBAEEAQQA=", "powershell", CODIFICAR, False)])
def test_disfrazar(orden, programa, truco, vale):
    """Solo se usan trucos que el programa acepta, y la limpieza deshace los que dice deshacer."""
    for semilla in range(30):
        disfrazada = disfrazar(orden, programa, truco, Random(semilla))
        assert (disfrazada is not None) is vale
        if vale:
            esperada = orden.replace(" -c ", " -enc ") if truco == CODIFICAR else orden
            assert esperada.lower() in (f.lower() for f in formas(disfrazada)), disfrazada


@pytest.mark.parametrize("orden, programa, truco, queda", [
    ('cmd /c reg add "HKLM\\Uno dos" /v pepe', "cmd", "Circunflejos en cmd", '"HKLM\\Uno dos"'),        # Entre comillas, ^ es una letra más
    ('cmd /c "C:\\a b\\c.exe" /todo', "cmd", "Circunflejos en cmd", None),                             # cmd rompería la ruta
    ("reg add HKLM\\X /v clave /d secreto", "reg", "Letras parecidas", "HKLM\\X"),
    ("reg add HKLM\\X /v clave /d secreto", "reg", "Caracteres invisibles", " secreto"),              # Un valor sería otro
    ("powershell -nop & {copy a -Force}", "powershell", "- por / y al revés", " & {copy a -Force}")])   # En el código, -Force no es /Force
def test_no_cambia_lo_que_hace(orden, programa, truco, queda):
    for semilla in range(30):
        disfrazada = disfrazar(orden, programa, truco, Random(semilla))
        assert disfrazada is None or queda and queda in disfrazada, disfrazada
    assert (disfrazada is None) is (queda is None) or truco == "Letras parecidas"


def test_contar():
    pruebas = [("t", "orden 1", "a", False, True), ("t", "orden 1", "b", True, True), ("t", "orden 2", "a", False, False)]
    d = contar(pruebas, dict(a="A", b="B"))
    assert (d["ordenes"], d["invisibles_sin"], d["invisibles_con"]) == (2, 1, 1)
    assert (d["alertas"], d["aguantan_sin"], d["aguantan_con"], d["fallan_sin"], d["fallan_con"]) == (3, 1, 2, ["A"], ["A"])
