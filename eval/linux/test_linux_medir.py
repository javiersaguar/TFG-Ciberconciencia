"""Qué se cuenta como paso detectado."""
import unittest

from eval.linux.medir import ataque, cubrir


def aviso(t, orden, regla="r1", senal=False, tecnicas=("T1059.004",), equipo="videoserver"):
    return dict(equipo=equipo, time=t, regla=regla, titulo=regla, senal=senal, tecnicas=list(tecnicas), orden=orden)


PASOS = [dict(time=100_000, tipo="shell", orden="a", tecnicas=["T1059"]), dict(time=110_000, tipo="sleep", orden="sleep", tecnicas=[]),
         dict(time=200_000, tipo="ssh", orden="b", tecnicas=["T1003.008"])]


class Cubrir(unittest.TestCase):
    def test_la_espera_es_del_paso_anterior_y_lo_de_antes_no_cuenta(self):
        avisos = [aviso(50_000, "rutina"), aviso(120_000, "rutina", "r1"), aviso(150_000, "nueva", "r2"), aviso(205_000, "x", "r3", senal=True)]
        a, b = cubrir(PASOS, avisos, [(50_000, "rutina"), (120_000, "rutina"), (150_000, "nueva")])
        self.assertEqual((a["alertas"], a["alertas con su técnica"], a["procesos nuevos"]), (["r2"], ["r2"], 1))
        self.assertEqual((b["alertas"], b["señales"], b["señales con su técnica"], b["procesos nuevos"]), ([], ["r3"], [], 0))

    def test_solo_cuentan_las_victimas(self):
        self.assertEqual(cubrir(PASOS, [aviso(150_000, "x", equipo="inetfw")], [])[0]["alertas"], [])

    def test_la_reserva_no_se_abre_sin_querer(self):
        with self.assertRaises(SystemExit):
            ataque("scenario_3_ssh_apt")


if __name__ == "__main__":
    unittest.main()
