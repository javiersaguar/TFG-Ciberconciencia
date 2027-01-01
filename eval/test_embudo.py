from types import SimpleNamespace

from eval.embudo import familia, fila, paso


def regla(tecnica, senal=False, fichero="publicas/x.yml"):
    return SimpleNamespace(summary={"techniques": [tecnica]}, senal=senal, fichero=fichero)


def test_familia_usa_el_identificador_vigente():
    assert familia("T1562.004: Firewall") == familia("attack.t1686") == "T1686"
    assert familia("T1016-001") == "T1016"


def test_cada_paso():
    assert paso("T1003", False, False, []) == "sin registro"
    assert paso("T1003", True, False, []) == "sin leer"
    assert paso("T1003", True, True, []) == "sin regla"
    assert paso("T1003", True, True, [regla("T1005")]) == "otra técnica"
    assert paso("T1003", True, True, [regla("T1003.008", senal=True), regla("T1005")]) == "señal"
    assert paso("T1003", True, True, [regla("T1003.008", senal=True), regla("T1003")]) == "alerta"


def test_fila_separa_lo_propio():
    f = fila("T1003", True, True, [regla("T1003", fichero="propias/x.yml"), regla("T1005", senal=True)], "propias")
    assert (f["publicas"], f["todas"], f["avisa_publicas"], f["avisa"]) == ("otra técnica", "alerta", False, True)
