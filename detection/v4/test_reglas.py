"""Las dos condiciones de la traducción, sobre todas las reglas que se cargan: toda regla puede saltar,
y la traducida da lo mismo que la original. Necesitan data/sigma, que no se versiona.
"""
import json
from pathlib import Path

import pytest
import yaml

from detection.v4.lote import CARPETAS, PROPIAS, SIGMA
from detection.v4.motor import Motor, RETIRADAS
from detection.v4.normalizar import normalizar
from detection.v4.testigos import fabricar, vocabulario

REGRESION = Path("data/sigma/regression_data")
pytestmark = pytest.mark.skipif(not SIGMA.exists(), reason="data/sigma no se versiona")


@pytest.fixture(scope="module")
def motores():
    return Motor(CARPETAS), Motor(CARPETAS, original=True)


@pytest.fixture(scope="module")
def testigos(motores):
    oficial = vocabulario()

    def busca(regla):
        origen = regla.sigma.logsource
        return fabricar(regla, oficial.get(origen.category or origen.service, []))
    return {uid: [e for r in reglas if (e := busca(r)) is not None] for uid, reglas in motores[1].reglas.items()}


def test_se_cargan_todas_menos_las_listadas(motores):
    for motor in motores:
        assert {uid for uid, _, _ in motor.retiradas} == set(RETIRADAS)
        assert len(motor.reglas) == 2086+len(list(PROPIAS.glob("*.yml")))


def test_toda_regla_cargada_puede_saltar(motores, testigos):
    traducidas, _ = motores
    mudas = [uid for uid, eventos in testigos.items() if not eventos or not all(
        uid in {r.id for r, _ in traducidas.detectar(normalizar(dict(e), "prueba", 1))} for e in eventos)]
    assert mudas == []


def test_las_retiradas_no_pueden_saltar(monkeypatch):
    monkeypatch.setattr("detection.v4.motor.RETIRADAS", {})
    oficial = vocabulario()
    for uid, reglas in Motor(CARPETAS, original=True).reglas.items():
        if uid in RETIRADAS:
            origen = reglas[0].sigma.logsource
            assert all(fabricar(r, oficial[origen.category or origen.service]) is None for r in reglas), uid


def test_traducida_igual_que_original(motores, testigos):
    """Cada testigo pasa por todas las reglas, no solo por la suya."""
    traducidas, originales = motores
    for eventos in testigos.values():
        for evento in eventos:
            a = {r.id for r, _ in originales.detectar_original(dict(evento))}
            assert a == {r.id for r, _ in traducidas.detectar(normalizar(dict(evento), "prueba", 1))}


def aplanar(evento):
    """De la forma XML de Windows, que usan las pruebas de SigmaHQ, a un registro plano."""
    sistema = evento["System"]
    numero = sistema["EventID"]
    plano = dict(EventID=numero["#text"] if isinstance(numero, dict) else numero, Channel=sistema["Channel"],
                 Hostname=sistema["Computer"], TimeCreated=sistema["TimeCreated"]["#attributes"]["SystemTime"],
                 SourceName=sistema["Provider"]["#attributes"]["Name"], Level=sistema.get("Level"),
                 Keywords=sistema.get("Keywords"))
    partes = [evento.get("EventData") or {}, *(evento.get("UserData") or {}).values()]
    for campo, valor in (par for p in partes if isinstance(p, dict) for par in p.items() if par[0] != "#attributes"):
        plano[campo] = valor.get("#text") if isinstance(valor, dict) else valor
    return plano


def leer(fichero):
    texto, i, lector = fichero.read_text(encoding="utf-8"), 0, json.JSONDecoder()
    while (i := next((j for j in range(i, len(texto)) if texto[j] not in " \r\n\t,[]"), None)) is not None:
        evento, i = lector.raw_decode(texto, i)
        yield aplanar(evento["Event"])


def test_regresion_de_sigmahq(motores):
    """Capturas reales publicadas con las reglas: cada una tiene que disparar la suya."""
    traducidas, _ = motores
    vistas, fallos = 0, []
    for ficha in sorted(REGRESION.rglob("info.yml")):
        datos = yaml.safe_load(ficha.read_text(encoding="utf-8"))
        for uid in {r["id"] for r in datos["rule_metadata"]} & set(traducidas.reglas):
            if (fichero := ficha.parent/f"{uid}.json").exists():
                n = sum(uid in {r.id for r, _ in traducidas.detectar(normalizar(e, "prueba", i))}
                        for i, e in enumerate(leer(fichero), 1))
                pedidas = min((p.get("match_count") or 1 for p in datos.get("regression_tests_info") or []), default=1)
                vistas += 1
                if n < pedidas:
                    fallos.append((ficha.parent.name, n, pedidas))
    assert not fallos and vistas == 186
