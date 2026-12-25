"""Pruebas de la situación con hora y del simulador de contención. Las de reglas necesitan la imagen tfg/souffle."""
import unittest

from graph import contencion, situacion
from graph.datalog.test_reglas import hay_souffle

T0 = 1_588_406_400_000                                   # 2020-05-02 08:00:00 UTC


def app(regla, conclusion, pre, base="observado", detalle="", confirmado=()):
    return {"rule": regla, "conclusion": conclusion, "detail": detalle, "basis": base, "pre": list(pre),
            "confirmed": [{"kind": k, "ref": r} for k, r in confirmado]}


class PasosConHora(unittest.TestCase):
    def test_cada_paso_guarda_desde_cuando_se_cumple_y_en_que_se_apoya(self):
        robo = lambda **k: app("robo_credenciales", "creds:ana", ["exec:PC1:admin"], **k)
        pasos = situacion.pasos_con_hora([
            (T0, {"R4|PC1|ana": robo(base="inferido", detalle="sesion previa")}),
            (T0 + 5000, {"R4|PC1|ana": robo(detalle="sesion", confirmado=[("campana", "c1")]),
                         "R0|PC1": app("admin_implica_usuario", "exec:PC1:user", ["exec:PC1:admin"], base="trivial")})])
        self.assertEqual([p["id"] for p in pasos], ["R4|PC1|ana"])           # lo trivial lo aplica quien razona
        p = pasos[0]
        self.assertEqual((p["at"], p["account"], p["source"], p["since"]), ("PC1", "ana", None, T0))
        self.assertEqual([(b["since"], b["basis"]) for b in p["basis"]], [(T0, "inferido"), (T0 + 5000, "observado")])
        self.assertEqual(p["confirmed_by"], [{"since": T0 + 5000, "kind": "campana", "ref": "c1"}])

    def test_un_paso_que_se_cumple_no_puede_dejar_de_cumplirse(self):
        with self.assertRaises(ValueError):
            situacion.pasos_con_hora([(T0, {"R9|ana": app("dominio_por_credenciales", "dominio", ["creds:ana"])}), (T0 + 1, {})])

    def test_el_puerto_es_un_numero_y_las_partes_van_en_su_sitio(self):
        p = situacion.pasos_con_hora([(T0, {"R5|A|ana|B|445": app("movimiento_lateral_credenciales", "exec:B:admin",
                                                                  ["exec:A:user", "creds:ana"])})])[0]
        self.assertEqual((p["source"], p["account"], p["target"], p["port"], p["cve"]), ("A", "ana", "B", 445, None))


class Fechas(unittest.TestCase):
    def test_iso_utc_con_milisegundos(self):
        self.assertEqual(situacion.fecha(T0 + 7), "2020-05-02T08:00:00.007Z")
        self.assertEqual(situacion.con_fechas({"since": T0, "events": 3, "x": [{"last_seen": T0}]}),
                         {"since": "2020-05-02T08:00:00.000Z", "events": 3, "x": [{"last_seen": "2020-05-02T08:00:00.000Z"}]})
        self.assertEqual(contencion.ms("2020-05-02T08:00:00.007Z"), T0 + 7)


class Alcanzables(unittest.TestCase):
    def test_un_paso_necesita_todas_sus_precondiciones(self):
        apps = {"a": app("r", "x", ["adversario"]), "b": app("r", "z", ["x", "y"])}
        self.assertEqual(situacion.alcanzables(apps), {"adversario", "x"})
        self.assertIn("z", situacion.alcanzables(apps, ["adversario", "y"]))


def escenario():
    """Un puesto tomado (A) con las credenciales de ana, que valen en B y dan el dominio; B tiene un CVE."""
    paso = lambda id_, regla, conclusion, requiere, confirma=(), **k: {
        "id": id_, "rule": regla, "conclusion": conclusion, "requires": requiere, "since": situacion.fecha(T0),
        "confirmed_by": [{"kind": "campana", "ref": r, "since": situacion.fecha(T0 + 1000)} for r in confirma],
        **dict.fromkeys(("at", "source", "target", "account", "cve", "port")), **k}
    equipo = lambda n: {"name": n, "zone_kind": "interna"}
    return {"scenario_id": "x", "starts_at": situacion.fecha(T0), "ends_at": situacion.fecha(T0 + 9000),
            "devices": [equipo("A"), equipo("B"), equipo("DC"), {"name": "fuera", "zone_kind": "externa"}],
            "accounts": [{"name": "ana"}], "vulnerabilities": [{"cve": "CVE-1", "device": "B"}],
            "incidents": [{"incident_id": "i1", "last_seen": situacion.fecha(T0 + 1000), "devices": [{"name": "A"}]}],
            "steps": [
                paso("R1|DC|z", "acceso_inicial_usuario", "exec:DC:user", ["adversario"], at="DC", account="z"),
                paso("R4|A|ana", "robo_credenciales", "creds:ana", ["exec:A:admin"], ["i1"], at="A", account="ana"),
                paso("R5|A|ana|B|445", "movimiento_lateral_credenciales", "exec:B:admin", ["exec:A:user", "creds:ana"],
                     source="A", account="ana", target="B", port=445),
                paso("R7|A|B|CVE-1", "explotacion_remota", "exec:B:admin", ["exec:A:user"], source="A", target="B", cve="CVE-1"),
                paso("R9|ana", "dominio_por_credenciales", "dominio", ["creds:ana"], account="ana"),
                paso("R11|DC", "dominio_administra_equipos", "exec:DC:admin", ["dominio"], at="DC")]}


@unittest.skipUnless(hay_souffle(), "sin la imagen tfg/souffle")
class Contencion(unittest.TestCase):
    def resolver(self, *medidas, momento=9000, supuesto=None, descartado=None):
        doc = escenario()
        caso = {"momento": situacion.fecha(T0 + momento), "medidas": medidas, "supuesto": supuesto, "descartado": descartado}
        tiene, alcanza = contencion.resolver(doc, [caso])[0]
        return tiene, alcanza - tiene

    def test_lo_que_ya_tiene_sale_de_los_incidentes_y_no_de_lo_posible(self):
        tiene, nuevo = self.resolver()
        self.assertEqual(tiene, {"adversario", "exec:A:user", "exec:A:admin", "creds:ana"})
        self.assertEqual(nuevo, {"exec:B:admin", "exec:B:user", "dominio", "exec:DC:admin", "exec:DC:user"})

    def test_antes_de_conocer_el_incidente_no_hay_nada_tomado_ni_entradas_supuestas(self):
        self.assertEqual(self.resolver(momento=500), ({"adversario"}, set()))
        self.assertEqual(self.resolver(descartado="i1"), ({"adversario"}, set()))

    def test_aislar_el_unico_equipo_tomado_lo_para_todo(self):
        # La contraseña sigue valiendo, pero no le queda un equipo desde el que usarla.
        self.assertEqual(self.resolver(("aislar", "A"))[1], set())

    def test_restablecer_la_cuenta_deja_solo_la_vulnerabilidad(self):
        self.assertEqual(self.resolver(("cuenta", "ana"))[1], {"exec:B:admin", "exec:B:user"})
        self.assertEqual(self.resolver(("cuenta", "ana"), ("parche", "CVE-1"))[1], set())

    def test_aislar_el_destino_deja_el_resto(self):
        self.assertEqual(self.resolver(("aislar", "DC"))[1], {"exec:B:admin", "exec:B:user", "dominio"})

    def test_y_si_ya_estuviera_tomado(self):
        tiene, _ = self.resolver(momento=500, supuesto="B")
        self.assertEqual(tiene, {"adversario", "exec:B:admin", "exec:B:user"})


class CasosDelPortal(unittest.TestCase):
    def test_cubre_cada_pareja_de_medidas_en_cada_momento(self):
        doc = escenario()
        medidas, momentos = contencion.medidas(doc), contencion.momentos(doc)
        self.assertEqual(medidas, [("aislar", "A"), ("aislar", "B"), ("aislar", "DC"), ("cuenta", "ana"), ("parche", "CVE-1")])
        self.assertEqual(momentos, [situacion.fecha(T0 + 1000), situacion.fecha(T0 + 9000)])
        lista = list(contencion.casos(doc))
        self.assertEqual(sum(not c["supuesto"] and not c["descartado"] for c in lista), 2 * (1 + 5 + 10))
        self.assertEqual(sum(bool(c["supuesto"]) for c in lista), 2 * 6 * 3)
        self.assertEqual(sum(bool(c["descartado"]) for c in lista), 2 * 6)


if __name__ == "__main__":
    unittest.main()
