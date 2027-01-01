import pytest

from detection.linux.motor import MotorLinux, posible
from eval.linux import casino
from eval.linux.medir import PROPIAS
from pipeline.normalize import auditd


@pytest.fixture(scope="module")
def propias():
    return MotorLinux([PROPIAS])


def orden(*args, exe="/usr/bin/cat"):
    partes = " ".join(f'a{i}="{a}"' if " " not in a and "|" not in a else f"a{i}={a.encode().hex().upper()}" for i, a in enumerate(args))
    m = "audit(1758532815.000:77)"
    return next(auditd.normalizar([f'type=SYSCALL msg={m}: arch=c000003e syscall=59 success=yes exit=0 ppid=1 pid=2 uid=0 comm="x" exe="{exe}"\n',
                                   f"type=EXECVE msg={m}: argc={len(args)} {partes}\n"], "victima"))


@pytest.mark.parametrize("args,exe,salta", [
    (("cat", "/etc/shadow"), "/usr/bin/cat", True),
    (("cp", "/etc/gshadow", "/tmp/x"), "/usr/bin/cp", True),
    (("unshadow", "p", "s"), "/usr/sbin/unshadow", True),
    (("cat", "/etc/passwd"), "/usr/bin/cat", False),
    (("grep", "-qE", "/etc/passwd|/etc/shadow|/etc/sudoers"), "/usr/bin/grep", False),   # Un patrón: así busca linpeas
    (("chmod", "640", "/etc/shadow"), "/usr/bin/chmod", False),
])
def test_lectura_de_shadow(propias, args, exe, salta):
    assert bool(propias.detectar(orden(*args, exe=exe))) is salta


def test_solo_abre_las_partidas_de_ajuste():
    ajuste, evaluacion = set(casino.partidas()), set(casino.partidas("evaluación"))
    assert len(ajuste) == 75 and len(evaluacion) == 65 and not ajuste & evaluacion


def test_resumir_separa_las_reglas_propias_y_el_sitio(propias):
    (i, regla), = propias.reglas.items()
    k, otro = ("start", 77), ("start", 90)
    marcas = [dict(tecnica="T1003: OS Credential Dumping", persona=True, dudosa=False, sucesos={k}),
              dict(tecnica="T1033: System Owner/User Discovery", persona=False, dudosa=False, sucesos={("start", 80)})]
    avisos = [(k, 1000, i, "cat /etc/shadow"), (otro, 1500, i, "cat /etc/shadow"), (otro, 99_000, i, "cat /etc/shadow")]
    r = casino.resumir(marcas, avisos, {k: 1000, ("start", 80): 2000}, {k: "cat /etc/shadow"}, {i: regla}, {})
    primera, segunda = r["etiquetas"]
    assert primera["propia"] and not primera["alerta"] and not segunda["propia"]
    assert {c: r["reglas"][i][c] for c in ("su técnica", "sin etiquetar", "fuera de la partida")} == {"su técnica": 1, "sin etiquetar": 1, "fuera de la partida": 1}


def test_posible_no_descarta_lo_que_puede_casar():
    """El filtro rápido solo puede equivocarse por exceso."""
    from sigma.rule import SigmaRule
    regla = SigmaRule.from_yaml("""
title: x
logsource: {product: linux}
detection:
  a: ['uno*dos', 'tres']
  b: ['cuatro']
  condition: a and not b
""")
    puede = posible(regla.detection.parsed_condition[0].parsed)
    assert puede("xx uno yy dos") and puede("tres cuatro") and not puede("uno") and not puede("cuatro")


def prueba(segundo, tecnica, equipo="a", n=0):
    return dict(alert_id=f"{segundo}{tecnica}{equipo}{n}", time=segundo*1000, attack=dict(technique_ids=[tecnica]),
                device=dict(hostname=equipo), tfg=dict(dataset_id="x"))


@pytest.mark.parametrize("pruebas,salen", [
    ([(0, "T1003.008"), (60, "T1070.004")], {("P1", "x", "a", 0, 60_000)}),
    ([(0, "T1003.008"), (601, "T1070.004")], set()),                            # Más de diez minutos
    ([(0, "T1070.004"), (60, "T1070.004")], set()),                             # Sin credenciales
    ([(0, "T1068"), (60, "T1033")], {("P3", "x", "a", 0, 60_000)}),
    ([(0, "T1068"), (60, "T1548")], set()),                                     # Dos escaladas y nada más
    ([(0, "T1033"), (60, "T1053")], set()),                                     # Sin escalada
])
def test_campanas_esperadas(pruebas, salen):
    from eval.linux.patrones import esperadas
    assert esperadas([prueba(*p) for p in pruebas]) == salen
