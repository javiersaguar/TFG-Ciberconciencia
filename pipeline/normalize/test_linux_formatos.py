"""Lo que falló al integrar conjuntos nuevos de Linux. Cada caso es un formato o un desorden que se vio en unos datos reales."""
import json

from pipeline.normalize import auditd, sysmon_linux
from pipeline.normalize.tracee import Tracee


def linea(tipo, serie, resto, hora="1758532815.000"):
    return f"type={tipo} msg=audit({hora}:{serie}): {resto}\n"


def llamada(serie, n, exe, pid=2, ppid=1, resto="uid=1000 euid=1000 suid=1000"):
    return linea("SYSCALL", serie, f'arch=c000003e syscall={n} success=yes exit=0 ppid={ppid} pid={pid} {resto} comm="x" exe="{exe}"')


def leer(*lineas):
    return [e for e in auditd.normalizar(lineas, "equipo") if e]


def test_no_parte_un_suceso_muy_entrelazado():
    """300 sucesos abiertos a la vez: los argumentos de cada orden llegan mucho después que su llamada."""
    salen = leer(*(llamada(n, 59, "/usr/bin/cat", pid=n) for n in range(300)),
                 *(linea("EXECVE", n, f'argc=2 a0="cat" a1="f{n}"') for n in range(300)))
    assert [e["process"]["cmd_line"] for e in salen] == [f"cat f{n}" for n in range(300)]


def test_programa_sin_arranque_registrado():
    dos = leer(llamada(1, 41, "/usr/bin/host"), llamada(2, 41, "/usr/bin/host"))
    assert [e["unmapped"].get("first_seen") for e in dos] == ["true", None]
    con = leer(llamada(1, 59, "/usr/bin/host"), linea("EXECVE", 1, 'argc=1 a0="host"'), llamada(2, 41, "/usr/bin/host"))
    assert "first_seen" not in con[1]["unmapped"]


def test_registro_filtrado_sin_la_llamada():
    (e,) = leer(linea("EXECVE", 1, 'argc=2 a0="shred" a1="x"'))
    assert (e["class_uid"], e["process"]["cmd_line"], e["process"]["file"]["path"]) == (1007, "shred x", "shred")
    (e,) = leer(linea("PROCTITLE", 1, 'proctitle="useradd"'))
    assert e["process"]["cmd_line"] == "useradd"


def test_ano_de_dos_cifras():
    corto, largo = (leer(linea("PROCTITLE", 1, 'proctitle="id"', f"11/02/{a} 10:26:19.940"))[0]["time"] for a in ("26", "2026"))
    assert corto == largo


def ruta(serie, item, nombre, modo):
    return linea("PATH", serie, f'item={item} name="{nombre}" mode={modo} nametype=NORMAL')


def test_root_sin_programa_autorizado():
    root = "uid=0 euid=0 suid=0"
    normal = llamada(1, 41, "/tmp/exp", pid=5)
    consola = llamada(2, 59, "/usr/bin/bash", pid=6, ppid=5, resto=root)
    assert leer(normal, consola, ruta(2, 0, "/bin/bash", "0100755"))[1]["unmapped"]["gained_root"] == "true"
    # sudo lleva el permiso en el fichero. Las líneas PATH no siempre llegan en orden.
    sudo = llamada(2, 59, "/usr/bin/sudo", pid=6, ppid=5, resto="uid=1000 euid=0 suid=0")
    assert "gained_root" not in leer(normal, sudo, ruta(2, 1, "/lib64/ld.so", "0100755"), ruta(2, 0, "/usr/bin/sudo", "0104755"))[1]["unmapped"]
    assert "gained_root" not in leer(normal, sudo)[1]["unmapped"]   # Sin la línea del programa no se acusa


def test_abrir_para_escribir_segun_el_formato():
    for opciones, actividad in (("0", 14), ("241", 3), ("O_RDONLY|O_CLOEXEC", 14), ("O_WRONLY|O_CREAT", 3)):
        e = leer(llamada(1, 257, "/usr/bin/x", resto=f"uid=0 a2={opciones}"), ruta(1, 0, "/etc/x", "0100644"))[0]
        assert (e["class_uid"], e["activity_id"], e["file"]["path"]) == (1001, actividad, "/etc/x")


SYSMON = """<Event{x}><System><Provider Name="Linux-Sysmon"/><EventID>1</EventID><EventRecordID>7</EventRecordID><Channel>c</Channel>
<Computer>a</Computer></System><EventData><Data Name="UtcTime">2024-09-17 16:44:18.502</Data><Data Name="ProcessId">4</Data>
<Data Name="Image">/usr/sbin/usermod</Data><Data Name="CommandLine">usermod -u 0 x</Data><Data Name="ParentProcessId">3</Data></EventData></Event>"""


def test_sysmon_con_y_sin_espacio_de_nombres():
    for x in ("", ' xmlns="http://schemas.microsoft.com/win/2004/08/events/event"'):
        (e,) = sysmon_linux.normalizar(SYSMON.replace("{x}", x))
        assert (e["class_uid"], e["process"]["cmd_line"], e["tfg"]["record_number"]) == (1007, "usermod -u 0 x", 7)


def test_tracee_no_repite_los_intentos():
    def intento(carpeta, vuelve=0):
        dentro = dict(timestamp=1793808706048498177, hostName="a", hostProcessId=9, hostParentProcessId=1, userId=0, eventName="execve", returnValue=vuelve,
                      args=[dict(name="pathname", value=f"{carpeta}/id"), dict(name="argv", value=["id", "-u"])])
        return json.dumps({"event": json.dumps(dentro, separators=(",", ":"))}).encode()
    lector = Tracee("x")
    salen = [lector(intento(*c)) for c in (("/usr/local/bin",), ("/usr/local/bin", -2), ("/usr/bin",))]
    assert salen[0]["process"]["cmd_line"] == "id -u" and salen[1] is salen[2] is None


def test_lectura_denegada():
    negada = linea("SYSCALL", 1, 'syscall=257 success=no exit=-13 a2=0 ppid=1 pid=2 uid=1000 euid=1000 suid=1000 exe="/usr/bin/cat"')
    (e,) = leer(negada, ruta(1, 0, "/etc/shadow", "0100640"))
    assert (e["type_uid"], e["status_id"], e["file"]["path"]) == (100114, 2, "/etc/shadow")
    no_existe = negada.replace("exit=-13", "exit=-2")
    assert leer(no_existe, ruta(1, 0, "/etc/shadow", "0100640"))[0]["class_uid"] == 0
