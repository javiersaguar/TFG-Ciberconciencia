"""El marcador no vuelve a medir lo que no cambia. Aquí se comprueba que da lo mismo que medirlo todo."""
import copy
import json

import pytest

from detection.v4.lote import lote, PROPIAS
from detection.v4.motor import Motor
from detection.v4.test_propias import CASOS, COMUN, REGLAS
from eval.v4 import marcador

APAGADA, OTRA = (REGLAS[n]["id"] for n in ("proc_creation_carpeta_escribible_abre_consola", "secuencia_herramienta_escrita_ejecutada_y_borrada"))


@pytest.fixture(scope="module")
def capturas(tmp_path_factory):
    """Dos capturas con el ataque de cada regla propia. En la segunda falta el de una regla."""
    carpeta, salen = tmp_path_factory.mktemp("capturas"), []
    for captura, sin in (("UNA", None), ("OTRA", "proc_creation_carpeta_escribible_abre_consola")):
        fichero, minuto = carpeta/f"{captura}.jsonl", 0
        with fichero.open("w", encoding="utf-8") as f:
            for nombre, caso in CASOS.items():
                if nombre != sin:
                    for registro in caso["ataque"] if isinstance(caso["ataque"], list) else [caso["ataque"]]:
                        minuto += 1
                        print(json.dumps({**COMUN, "TimeCreated": f"2026-01-01T00:00:{minuto:02}.000Z", **registro}), file=f)
        salen.append((fichero, captura))
    return salen


@pytest.fixture(scope="module")
def ficheros():
    return {u: {r.fichero for r in rs} for u, rs in Motor([PROPIAS]).reglas.items()}


def lineas(carpeta):
    return {n: sorted((carpeta/n).read_text(encoding="utf-8").splitlines()) for n in marcador.AVISOS}


def medir(capturas, carpeta, ficheros, sin=()):
    lote(capturas, carpeta, sorted(set().union(*(f for u, f in ficheros.items() if u not in sin))), 2)
    return carpeta


@pytest.mark.parametrize("quitar, poner", [({APAGADA}, set()), ({OTRA}, set()), (set(), {APAGADA}), ({OTRA}, {APAGADA})])
def test_juntar(monkeypatch, tmp_path, capturas, ficheros, quitar, poner):
    """Quitar o añadir líneas de lo ya medido es lo mismo que medir sin la regla o con ella."""
    monkeypatch.setattr(marcador, "REF", medir(capturas, tmp_path/"ref", ficheros, poner))
    nuevas = medir(capturas, tmp_path/"nuevas", ficheros, ficheros.keys()-poner) if poner else tmp_path/"nada"
    (tmp_path/"junta").mkdir()
    cambian = marcador.juntar(tmp_path/"junta", nuevas, quitar, poner)
    assert lineas(tmp_path/"junta") == lineas(medir(capturas, tmp_path/"entera", ficheros, quitar))
    assert cambian == ({"UNA"} if APAGADA in quitar | poner and OTRA not in quitar else {"UNA", "OTRA"})


def test_huellas():
    """La huella no cambia de un arranque a otro, y sí con cualquier cosa que altere lo que hace la regla."""
    motor = Motor([PROPIAS])
    antes = marcador.huellas(motor)
    assert antes == marcador.huellas(Motor([PROPIAS])) and antes.keys() == motor.reglas.keys()
    for dato, valor in (("senal", True), ("evidencia", False), ("agrupar", ("otro",))):
        otro = copy.copy(motor)
        otro.por_fuente = {k: [copy.copy(r) for r in rs] for k, rs in motor.por_fuente.items()}
        for r in (r for rs in otro.por_fuente.values() for r in rs if r.id == APAGADA):
            setattr(r, dato, valor)
        assert {u for u, h in marcador.huellas(otro).items() if h != antes[u]} == {APAGADA}


def test_cambios():
    antes, ahora = dict(a="1", b="1", c="1"), dict(a="1", b="2", d="1")
    assert marcador.cambios(antes, ahora, set(), True) == ({"b", "c"}, {"b", "d"})
    assert marcador.cambios(antes, ahora, {"a", "d"}, True) == ({"a", "b", "c"}, {"b"})
    assert marcador.cambios(antes, ahora, {"a"}, False) == ({"a", "b", "c"}, {"b", "d"})


def test_por_nombre():
    titulos = dict(u1="Una", u2="Repetida", u3="Repetida")
    assert marcador.por_nombre(["u1", "Repetida"], titulos) == {"u1", "u2", "u3"}
    with pytest.raises(SystemExit, match="Ninguna"):
        marcador.por_nombre(["Una", "Ninguna"], titulos)


def test_procesos(tmp_path):
    """Sysmon y Security cuentan el mismo arranque. Otro arranque con el mismo número es otro proceso, y el GUID de Sysmon manda."""
    sysmon = dict(COMUN, EventID=1, ProcessId="4660")
    seguridad = dict(COMUN, Channel="Security", EventID=4688, NewProcessId="0x1234", ProcessId="0x4")
    red = dict(COMUN, EventID=3, ProcessId=4660)
    powershell = dict(COMUN, Channel="Microsoft-Windows-PowerShell/Operational", EventID=4104, ExecutionProcessID=4660)
    registros = [red, seguridad, sysmon, red, powershell, dict(red, Hostname="otro"), sysmon, red, dict(COMUN, EventID=255)]
    (tmp_path/"c.jsonl").write_text("".join(json.dumps(r)+"\n" for r in registros)+"ilegible\n", encoding="utf-8")
    assert marcador.procesos([tmp_path/"c.jsonl"]) == [0, 1, 2, 2, 2, 2, 3, 4, 4, 0, 0]
    uno, dos = dict(ProcessGuid="{A-1}"), dict(ProcessGuid="{A-2}")
    sin_numero = dict(COMUN, EventID=7, Message="Image loaded:\nProcessId: 4660\nImage: C:\\a.exe")
    registros = [red | uno, seguridad, sysmon | dos, red | uno, red | dos, sin_numero, dict(COMUN, EventID=11) | uno,
                 dict(COMUN, EventID=10, SourceProcessGUID="{a-1}", SourceProcessId="4660"), dict(COMUN, EventID=255, ProcessGuid="{0-0}")]
    (tmp_path/"g.jsonl").write_text("".join(json.dumps(r)+"\n" for r in registros), encoding="utf-8")
    assert marcador.procesos([tmp_path/"g.jsonl"]) == [0, 1, 2, 2, 1, 2, 2, 1, 1, 0]


def alerta(uid, captura, **campos):
    return dict(rule_id=uid, rule_title=f"Regla {uid}", matched_fields=campos, tfg=dict(dataset_id=captura),
                source_event=dict(channel="sysmon", event_id=1))


# r avisa en las tres capturas. En A, s avisa en el mismo registro; en B, en otro del mismo proceso; en C, no hay nada más.
REGLAS_EN = {("A", 1): {"r", "s"}, ("B", 1): {"r"}, ("B", 2): {"s"}, ("C", 1): {"r"}, ("A", 3): {"otra"}}
DE_QUIEN = dict(A=[0, 1, 1, 2], B=[0, 1, 1, 2], C=[0, 1, 1, 2])


def test_queda():
    """Lo que el motor sigue viendo de cada ataque con el hueco abierto."""
    alertas = [alerta("r", c, orden=c) for c in "ABCD"]
    reglas_en = {(c, 1): {"r"} for c in "ABCD"} | {("A", 2): {"z"}, ("B", 3): {"z"}, ("D", 3): {"z"}}
    assert marcador.buscar_huecos(alertas, reglas_en, DE_QUIEN | dict(D=[0, 0, 0, 1]), set())[0]["capturas"] == {
        "A": "mismo proceso", "B": "otro proceso", "C": "nada", "D": "sin proceso"}


@pytest.fixture
def huecos():
    alertas = [alerta("r", c, orden=c) for c in "ABC"] + [alerta("s", c, orden="igual") for c in "AB"] + [alerta("otra", "A", orden="x")]
    return marcador.buscar_huecos(alertas, REGLAS_EN, DE_QUIEN, {"r"})


def test_huecos(huecos):
    """Solo queda r: s se cubre copiando sus campos y la otra salta en una sola captura. Con r se apaga s, que avisa donde ella."""
    assert [(h["hueco"], h["reglas"], h["ademas"], h["propias"]) for h in huecos] == [(1, {"r": "Regla r"}, ["s"], "todas")]
    assert huecos[0]["capturas"] == dict(A="otro proceso", B="nada", C="nada")


def test_examen(huecos):
    """Cuenta el registro del ataque u otro de su proceso, y no lo que avisa una regla apagada."""
    def vistos(avisos):
        return marcador.examen(huecos, avisos, REGLAS_EN, DE_QUIEN)[0]["vistos"]
    assert vistos({("A", 1): {"nueva"}, ("B", 2): {"nueva"}, ("C", 3): {"nueva"}}) == ["A", "B"]
    assert vistos({("A", 1): {"r"}, ("B", 2): {"s"}}) == []


def test_pegas():
    def medida(nuevas, perdidas=(), campanas=(), pasan=(), normales=0, **mas):
        ruido = dict(pasan=list(pasan))
        return dict(acciones=dict(nuevas=dict.fromkeys(nuevas), perdidas=list(perdidas)),
                    campanas=dict(perdidas=list(campanas), en_lo_normal=normales), ruido=dict(ruido=ruido, dedale=dict(pasan=[])), **mas)
    v4 = medida(["1.A", "2.B"], pasan=["De siempre"])
    assert marcador.pegas(v4, medida(["1.A", "2.B", "3.C"], pasan=["De siempre"], velocidad=dict(veces=.95))) == []
    assert marcador.pegas(v4, medida(["1.A", "3.C"], ["4.D"], ["c1"], ["Ruidosa"], 1, velocidad=dict(veces=.5))) == [
        "Acciones de APT29 que dejan de alertar: 2.B, 4.D", "Campañas correctas que se pierden: 1", "Abre campañas en actividad normal",
        "Hace ruido en COMISET: Ruidosa", "Va 2,0 veces más despacio"]
