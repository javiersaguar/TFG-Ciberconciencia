"""Lo que publica el servicio de Linux por cada suceso: agrupado, conteo de intentos y memoria. Sin Redpanda."""
import json

import pytest

from detection.linux.motor import PROPIAS, MotorLinux
from detection.linux.repetidas import DE_TODO, Repetidas, prueba
from detection.linux.servicio import Memoria, procesar
from detection.v4.guardar import NUMERO, fila_de_evento
from detection.v4.servicio import ALERTAS, EVENTOS, EVIDENCIAS, SENALES

MOTOR = MotorLinux([PROPIAS])
SU, SSH = "Muchos intentos fallidos de cambiar de usuario", "Muchos intentos fallidos de entrar por SSH"


def orden(segundo, *args, pid=5, uid=0):
    m = f"audit({1758532800+segundo:.3f}:{int(segundo*1000)+1})"
    return (f'type=SYSCALL msg={m}: arch=c000003e syscall=59 success=yes exit=0 ppid=1 pid={pid} uid={uid} euid={uid} suid={uid} comm="x" exe="/usr/bin/{args[0]}"\n'
            f"type=EXECVE msg={m}: argc={len(args)} "+" ".join(f'a{i}="{a}"' for i, a in enumerate(args))).encode()


def fallo(segundo, programa="su", tipo="USER_AUTH", resultado="failed", ip="?", cuenta="ana"):
    return (f"type={tipo} msg=audit({1758532800+segundo:.3f}:{int(segundo*1000)+1}): pid=9 uid=1000 auid=1000 ses=3 "
            f"msg='op=login acct=\"{cuenta}\" exe=\"/usr/bin/{programa}\" hostname=? addr={ip} terminal=pts/0 res={resultado}'").encode()


def pasar(sucesos, memoria=None, equipo="a"):
    memoria = memoria or Memoria()
    return [(t, json.loads(v)) for s in sucesos for t, _, v in procesar(MOTOR, memoria, s, equipo, "d", "auditd")]


def titulos(salen, tema=ALERTAS):
    return [v["rule_title"] for t, v in salen if t == tema]


def test_mil_avisos_iguales_salen_una_vez_por_minuto():
    salen = pasar(orden(s/10, "cat", "/etc/shadow") for s in range(0, 1000))
    assert sum(t == EVENTOS for t, _ in salen) == 1000   # Los sucesos no se pierden
    assert titulos(salen) == titulos(salen, EVIDENCIAS) == ["Lectura de las contraseñas cifradas de Linux"]*2


def test_otros_datos_avisan_pero_no_son_otra_prueba():
    salen = pasar(orden(s, "cat", f"/home/u{s}/.ssh/id_rsa") for s in range(5))
    assert len(titulos(salen)) == 5 and len(titulos(salen, EVIDENCIAS)) == 1


def test_una_senal_acompana_pero_no_abre_campana():
    salen = pasar([orden(0, "sudo", "-i"), orden(1, "id")])
    assert "Sesión con otra cuenta" in titulos(salen, SENALES) and "Sesión con otra cuenta" not in titulos(salen, EVIDENCIAS)
    assert "Consulta de la cuenta y de sus grupos" in titulos(salen, EVIDENCIAS)
    assert not prueba(dict(rule_id=DE_TODO, attack=dict(technique_ids=["T1505.003"])), False)


@pytest.mark.parametrize("sucesos,avisos", [
    ([fallo(s) for s in range(10)], 1),
    ([fallo(s) for s in range(9)], 0),
    ([fallo(s*7) for s in range(20)], 0),                                    # Nunca diez en el mismo minuto
    ([fallo(s, resultado="success") for s in range(20)], 0),
    ([fallo(s) for s in (*range(5000, 5009), *range(9))], 0),                 # El reloj vuelve atrás
    ([fallo(s/100) for s in range(1300)], 1),                                  # El ritmo que se vio en CasinoLimit
])
def test_fuerza_bruta_con_su(sucesos, avisos):
    assert titulos(pasar(sucesos)).count(SU) == avisos


def test_fuerza_bruta_por_ssh():
    def entra(n, **mas):
        return [fallo(s/10, "sshd", "USER_LOGIN", **{"ip": "10.0.0.9", **mas}) for s in range(n)]
    salen = pasar(entra(60))
    assert titulos(salen) == [SSH]
    (aviso,) = [v for t, v in salen if t == ALERTAS]
    assert aviso["matched_fields"] == {"intentos": "60", "SourceIp": "10.0.0.9", "User": "ana", "EventID": "USER_LOGIN"}
    assert not titulos(pasar(entra(59)))
    varias = [fallo(s/10, "sshd", "USER_LOGIN", ip=f"10.0.0.{s % 2}") for s in range(100)]
    assert not titulos(pasar(varias))   # Cada dirección se cuenta aparte


def test_fuerza_bruta_por_ssh_en_syslog():
    memoria = Memoria()
    salen = [x for s in range(60) for x in procesar(
        MOTOR, memoria, f"Jan 24 03:37:{s//3:02} mail sshd[12]: Failed password for root from 10.0.0.9 port 22 ssh2".encode(), "mail", "d", "syslog", 0, s)]
    assert [json.loads(v)["rule_title"] for t, _, v in salen if t == ALERTAS] == [SSH]


def test_cada_equipo_cuenta_lo_suyo():
    memoria = Memoria()
    salen = [x for s in range(9) for e in "ab" for x in pasar([fallo(s)], memoria, e)]
    assert not titulos(salen)


def test_otro_proceso_rehace_la_memoria_leyendo_otra_vez():
    sucesos = [orden(0, "bash", pid=7), *(fallo(s) for s in range(1, 7)), orden(7, "cat", "/etc/shadow"), *(fallo(s) for s in range(8, 14)),
               orden(15, "cat", "/etc/shadow")]
    seguido, heredera = Memoria(), Memoria()
    pasar(sucesos[:9], seguido)
    pasar(sucesos[:9], heredera)   # El repaso: lo mismo, sin publicar
    sin = [(t, {k: x for k, x in v.items() if k != "detected_at"}) for t, v in pasar(sucesos[9:], seguido)]
    con = [(t, {k: x for k, x in v.items() if k != "detected_at"}) for t, v in pasar(sucesos[9:], heredera)]
    assert sin == con and SU in titulos(con) and "Lectura de las contraseñas cifradas de Linux" not in titulos(con)
    assert SU not in titulos(pasar(sucesos[9:]))   # Sin repaso se perdería


def test_syslog_toma_el_ano_del_mensaje():
    linea = b"Jan 24 03:37:40 mail sshd[12]: Failed password for root from 10.0.0.9 port 22 ssh2"
    (_, _, valor), *_ = procesar(MOTOR, Memoria(), linea, "mail", "d", "syslog", 1642995460000)
    assert json.loads(valor)["time"] == 1642995460000


@pytest.mark.parametrize("valor,origen", [(b"nada", "auditd"), (b"nada", "syslog"), (fallo(0), None), (fallo(0)+b"\n"+fallo(1), "auditd")])
def test_lo_que_no_se_puede_leer_lanza_su_motivo(valor, origen):
    with pytest.raises(ValueError):
        procesar(MOTOR, Memoria(), valor, "a", "d", origen)


def test_un_aviso_sin_campos_tambien_deja_prueba():
    aviso = dict(rule_id="r", time=0, matched_fields={}, device=dict(hostname="a"), tfg=dict(dataset_id="d"))
    repetidas = Repetidas()
    assert [repetidas(aviso), repetidas(aviso)] == [(True, True), (False, False)]


def test_un_aviso_repetido_no_retrasa_la_prueba_de_su_regla():
    repetidas = Repetidas()
    salen = [repetidas(dict(rule_id="r", time=s*1000, matched_fields={"x": x}, device=dict(hostname="a"), tfg=dict(dataset_id="d")))
             for s, x in ((0, "a"), (30, "b"), (70, "b"))]
    assert salen == [(True, True), (True, False), (True, True)]


def test_dos_lineas_de_syslog_iguales_son_dos_sucesos():
    linea = b"Jan 24 03:37:40 mail sshd[12]: Failed password for root from 10.0.0.9 port 22 ssh2"
    uno, otro = (json.loads(procesar(MOTOR, Memoria(), linea, "mail", "d", "syslog", 0, n)[0][2]) for n in (7, 8))
    assert (uno["tfg"]["record_number"], otro["tfg"]["record_number"]) == (7, 8)


def test_clickhouse_admite_el_tipo_de_suceso_de_linux():
    (_, _, valor), *_ = procesar(MOTOR, Memoria(), orden(0, "id"), "a", "d", "auditd")
    ocsf = json.loads(valor)
    assert ocsf["tfg"]["source_event_id"] == "SYSCALL" and fila_de_evento(ocsf)[NUMERO] == 0


def test_la_memoria_no_crece_sin_fin(monkeypatch):
    monkeypatch.setattr("detection.linux.repetidas.RECUERDA", 3)
    repetidas = Repetidas()
    for n in range(10):
        repetidas.nueva(n, 0)
    assert list(repetidas.ultima) == [7, 8, 9]
