"""Las dos condiciones de la traducción, sobre todas las reglas que se cargan: toda regla puede saltar,
y la traducida da lo mismo que la original. Necesitan data/sigma-7e5653f, que no se versiona.
"""
from collections import Counter
import hashlib
import json
import multiprocessing as mp
from pathlib import Path

import pytest
import yaml

from detection.v4.lote import CARPETAS, DE_SIGMA, PROPIAS, SIGMA
from detection.v4.motor import Motor, RETIRADAS, SENALES
from detection.v4.normalizar import normalizar
from detection.v4.tabla import TABLA
from detection.v4.testigos import fabricar, vocabulario
from pipeline.normalize.registry import UnmappedEvent

REGRESION = SIGMA/"regression_data"
HUELLA = "2a1c60c08e6e67c5ea7d1dcad2faf0f14d7cac7c0c9dc0178a7797fcbd498277"
pytestmark = pytest.mark.skipif(not SIGMA.exists(), reason=f"{SIGMA} no se versiona")


@pytest.fixture(scope="module")
def motores():
    return Motor(CARPETAS), Motor(CARPETAS, original=True)


def probar(uid):
    """Qué reglas saltan, traducidas y originales, con cada testigo de una regla."""
    traducidas, originales, oficial = EN_PRUEBA
    salen = []
    for regla in originales.reglas[uid]:
        origen = regla.sigma.logsource
        if (evento := fabricar(regla, oficial.get(origen.category or origen.service, []))) is not None:
            salen.append(({r.id for r, _ in traducidas.detectar(normalizar(dict(evento), "prueba", 1))},
                          {r.id for r, _ in originales.detectar_original(dict(evento))}))
    return uid, salen


@pytest.fixture(scope="module")
def testigos(motores):
    global EN_PRUEBA
    EN_PRUEBA = *motores, vocabulario()   # Los procesos lo heredan
    with mp.get_context("fork").Pool(8) as grupo:
        return dict(grupo.map(probar, motores[1].reglas, chunksize=8))


def test_es_la_copia_fijada():
    """El nombre de la carpeta lleva el commit, pero no hay repositorio que lo confirme."""
    suma = hashlib.sha256()
    for fichero in sorted((f for c in DE_SIGMA for f in c.rglob("*.yml")), key=lambda f: f.as_posix()):
        suma.update(fichero.relative_to(SIGMA).as_posix().encode()+b"\0"+fichero.read_bytes())
    assert suma.hexdigest() == HUELLA


def test_se_cargan_todas_menos_las_listadas(motores):
    sin_registro = set(TABLA["sin_registro"].values())
    for motor in motores:
        esperan = Counter(motivo for _, _, motivo in motor.retiradas if motivo in sin_registro)
        assert esperan.keys() == sin_registro and esperan.total() == 74
        assert {uid for uid, _, motivo in motor.retiradas if motivo not in sin_registro} == set(RETIRADAS)
        assert len(motor.reglas) == 2796+len(list(PROPIAS.glob("*.yml")))


def test_senales(motores):
    """Ninguna regla que ya avisaba deja de hacerlo, y una nueva de nivel bajo nunca avisa."""
    for motor in motores:
        for uid, (regla, *_) in motor.reglas.items():
            if uid in SENALES["reglas"]:
                assert regla.senal
            elif regla.senal:
                assert regla.summary["rule_level"] in ("low", "informational")
        assert SENALES["reglas"].keys() <= motor.reglas.keys()


def test_toda_regla_cargada_puede_saltar(testigos):
    assert [uid for uid, salen in testigos.items() if not salen or not all(uid in traducida for traducida, _ in salen)] == []


def test_las_retiradas_no_pueden_saltar(monkeypatch):
    monkeypatch.setattr("detection.v4.motor.RETIRADAS", {})
    oficial = vocabulario()
    for uid, reglas in Motor(CARPETAS, original=True).reglas.items():
        if uid in RETIRADAS:   # Las que necesitan un dato del despliegue ni siquiera compilan
            origen = reglas[0].sigma.logsource
            assert all(fabricar(r, oficial[origen.category or origen.service]) is None for r in reglas), uid


def test_traducida_igual_que_original(testigos):
    """Cada testigo pasa por todas las reglas, no solo por la suya."""
    assert [uid for uid, salen in testigos.items() if any(traducida != original for traducida, original in salen)] == []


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
    vistas, fallos, sin_mapeador = 0, [], set()
    for ficha in sorted(REGRESION.rglob("info.yml")):
        datos = yaml.safe_load(ficha.read_text(encoding="utf-8"))
        for uid in {r["id"] for r in datos["rule_metadata"]} & set(traducidas.reglas):
            if (fichero := ficha.parent/f"{uid}.json").exists():
                try:
                    n = sum(uid in {r.id for r, _ in traducidas.detectar(normalizar(e, "prueba", i))}
                            for i, e in enumerate(leer(fichero), 1))
                except UnmappedEvent as motivo:
                    sin_mapeador.add(str(motivo))
                    continue
                pedidas = min((p.get("match_count") or 1 for p in datos.get("regression_tests_info") or []), default=1)
                vistas += 1
                if n < pedidas:
                    fallos.append((ficha.parent.name, n, pedidas))
    assert not fallos and vistas == 466
    assert sin_mapeador == {"sin mapeador para (microsoft-windows-sysmon/operational, 17)"}
