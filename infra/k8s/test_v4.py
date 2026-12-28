"""Pruebas del informe de la v4 en Kubernetes. No necesitan clúster."""
import json
from pathlib import Path
import tempfile
import unittest

from detection.v4.lote import CARPETAS
from detection.v4.motor import Motor
from infra.k8s.v4_informe import fila, informe, sostenidas
from infra.k8s.v4_referencia import secuencias
from infra.k8s.zenit.v4.comun import etapas, hecho, huella, percentiles

REFERENCIA = Path("infra/k8s/zenit/v4/referencia.json")


def corrida(carpeta, cola, guardado_ms, **otros):
    """Los ficheros que deja una corrida de 300 s con 1.000 registros por segundo."""
    envio = dict(duration_ns=300*10**9, scheduled_ns=300*10**9, sends=300_000, timing_valid=True, send_delay={}, logical_sha256="x")
    datos = dict(perfil="adjust", envio=envio, enviado_ms=1_000_000, guardado_ms=guardado_ms, apt29=None,
                 datos={"c": dict(alerts_v4=dict(n=2, p50=900, p95=1100, p99=1200, max=1200))}, **otros)
    (carpeta/"comprobar.json").write_text(json.dumps(datos))
    (carpeta/"colas.jsonl").write_text("\n".join(json.dumps(dict(s=5*n, enviando=True, colas={
        "raw.host.windows/0": q, "raw.host.windows/1": 10, "norm.events.v4/0": 1, "det.alerts.v4/0": 0, "det.signals.v4/0": 0}))
        for n, q in enumerate(cola)))
    (carpeta/"nodo.tsv").write_text("0 0 1073741824 1073741824\n10 40000000 2147483648 1073741824\n20 60000000 1073741824 1073741824\n")
    (carpeta/"version").write_text("abc\n")
    return informe(carpeta)


class Informe(unittest.TestCase):
    def test_una_cola_que_crece_tres_minutos_es_saturacion(self):
        self.assertTrue(sostenidas(range(1, 60)))
        self.assertFalse(sostenidas([1, 900]*30))   # Sube y baja
        self.assertFalse(sostenidas(range(1, 30)))   # No llega a tres minutos
        self.assertFalse(sostenidas([0]*20+list(range(20))))   # Se vacía por el camino

    def test_lo_que_procesa_cuenta_el_tiempo_de_vaciar_la_cola(self):
        with tempfile.TemporaryDirectory() as d:
            a_tiempo, tarde = corrida(Path(d), [5]*60, 1_000_000), corrida(Path(d), range(1, 61), 1_300_000)
        self.assertEqual((a_tiempo["procesados_s"], a_tiempo["drenaje_s"], a_tiempo["saturadas"]), (1000, 0, []))
        self.assertEqual((tarde["procesados_s"], tarde["drenaje_s"], tarde["saturadas"]), (500, 300, ["raw.host.windows/0"]))
        self.assertEqual(tarde["cola_mayor"]["servicio"], 70)   # Las dos particiones a la vez
        self.assertEqual((tarde["nodo"]["nucleos_media"], tarde["nodo"]["nucleos_pico"], tarde["nodo"]["memoria_gib"]), (3, 4, 2))
        self.assertIn("| 0,9 / 1,2 s |", fila(tarde))
        self.assertEqual(fila(tarde).count("|"), 12)

    def test_la_huella_no_depende_del_orden(self):
        self.assertEqual(huella(["b", "a"]), huella(["a", "b"]))
        self.assertNotEqual(huella(["a"]), huella(["a", "a"]))
        self.assertEqual(percentiles([]), {})

    def test_una_secuencia_se_compara_por_el_hecho(self):
        sysmon = dict(alert_id="a", rule_id="s", device=dict(hostname="PC"), time=46_470)
        security = {**sysmon, "alert_id": "b", "time": 46_000}   # El mismo arranque, anotado sin milisegundos
        self.assertEqual(hecho(sysmon, ["s"]), hecho(security, ["s"]))
        self.assertNotEqual(hecho(sysmon, ["s"]), hecho({**security, "time": 47_000}, ["s"]))
        self.assertEqual([hecho(x, []) for x in (sysmon, security)], ["a", "b"])   # En las demás reglas cuenta el registro
        campana = lambda uid: dict(finding_info=dict(uid="c"), tfg=dict(stages=[dict(name="e", order=1, evidence_uids=[uid, "z"])]))
        hechos = {x["alert_id"]: hecho(x, ["s"]) for x in (sysmon, security)}
        self.assertEqual(etapas(campana("a"), hechos), etapas(campana("b"), hechos))
        self.assertNotEqual(etapas(campana("a"), {}), etapas(campana("b"), {}))

    def test_la_referencia_conoce_las_secuencias_de_ahora(self):
        self.assertEqual(json.loads(REFERENCIA.read_text())["secuencias"], secuencias())

    @unittest.skipUnless(all(Path(c).exists() for c in CARPETAS), "Faltan las reglas publicadas en data/")
    def test_la_referencia_es_de_las_reglas_de_ahora(self):
        self.assertEqual(json.loads(REFERENCIA.read_text())["reglas"], len(Motor(CARPETAS).reglas),
                         "Han cambiado las reglas: repite python -m infra.k8s.v4_referencia BANCO")


if __name__ == "__main__":
    unittest.main()
