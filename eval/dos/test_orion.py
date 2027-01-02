"""El reparto de flujos en ventanas, y los días que no se pueden abrir."""
import pandas as pd
import pytest

from eval.dos.orion import preparar, ventanas


def flujo(t, dura, paquetes, etiqueta="Benign", destino="10.0.0.1", protocolo=6, vuelta=0):
    return dict(t=t, dura=dura, fwd_pkt_total=paquetes, bwd_pkt_total=vuelta, src_ip="10.0.0.9", str_label=etiqueta, dst_ip=destino, protocol=protocolo)


def test_un_flujo_largo_reparte_sus_paquetes_y_cuenta_una_vez():
    g = ventanas(pd.DataFrame([flujo(5., 20., 200), flujo(12., 0., 10)]))
    assert g.w.tolist() == [0, 1, 2]
    assert g.paquetes.round(6).tolist() == [5, 11, 5]   # Por segundo: 50, 100 y 50, más los 10 sueltos
    assert g.flujos.tolist() == [.1, .1, 0]


def test_cada_destino_y_protocolo_va_aparte_y_el_ataque_se_marca():
    g = ventanas(pd.DataFrame([flujo(0., 0., 1), flujo(1., 0., 1, "DoS ICMP", protocolo=1), flujo(2., 0., 1, destino="10.0.0.2")]))
    assert sorted(zip(g.destino, g.protocolo, g.ataque)) == [("10.0.0.1", 1, "DoS ICMP"), ("10.0.0.1", 6, "Benign"), ("10.0.0.2", 6, "Benign")]


def test_lo_que_vuelve_cuenta_para_quien_abrio_el_flujo():
    g = ventanas(pd.DataFrame([flujo(0., 0., 10, vuelta=30)])).set_index("destino")
    assert g.paquetes.to_dict() == {"10.0.0.1": 1, "10.0.0.9": 3} and g.flujos.to_dict() == {"10.0.0.1": .1, "10.0.0.9": 0}


@pytest.mark.parametrize("dia", ["day1", "day4", "day5"])
def test_los_dias_de_evaluacion_no_se_abren(dia):
    with pytest.raises(ValueError, match="evaluación"):
        preparar(dia)
