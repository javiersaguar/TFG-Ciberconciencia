"""Cada regla propia de Linux con una orden que debe ver y otra parecida que no."""
from pathlib import Path

import pytest

from detection.linux.motor import MotorLinux

MOTOR = MotorLinux([Path("detection/rules/linux")])


def titulos(orden, exe=None, padre="/usr/bin/bash", **mas):
    exe = exe or "/usr/bin/"+orden.split()[0].rsplit("/", 1)[-1]
    e = dict(class_uid=1007, activity_id=1, unmapped=mas, process=dict(
        cmd_line=orden, file={"path": exe}, working_directory="/home/a", user={"name": "a"}, pid=2, session={"uid": "1"},
        parent_process=dict(file={"path": padre}, cmd_line="-bash")))
    return {r.sigma.title for r, _ in MOTOR.detectar(e)}


CASOS = [
    ("Túnel o reenvío de puertos", ["ssh -L 5000:db:5000 a@b", "ssh -N -D 9999 a@b", "./chisel_linux client -v 10.0.0.1:80"], ["ssh a@b", "ssh -i LLAVE a@b"]),
    ("Contenedor con acceso al equipo anfitrión", ["docker run -it -v /:/host ubuntu chroot /host bash", "nsenter -t 1 -m sh"], ["docker run -it ubuntu bash", "docker ps"]),
    ("Montaje overlay dentro de un espacio de nombres propio", ["unshare -rm sh -c mount -t overlay overlay -o lowerdir=l m"], ["unshare -n id"]),
    ("Cuenta añadida a un grupo de administradores", ["usermod -aG docker ana", "useradd -u 0 -o ana"], ["usermod -s /bin/sh ana", "useradd -m ana"]),
    ("Programa normal que abre una consola con sudo", ["sudo find . -exec /bin/sh ; -quit", "sudo awk BEGIN {system(\"/bin/sh\")}"], ["sudo apt install zsh", "find . -exec /bin/sh ;"]),
    ("Destrucción de ficheros del sistema", ["rm -rf --no-preserve-root /", "shred -n 1 -z /boot", "dd if=/dev/zero of=x"], ["rm -rf /tmp/x", "dd if=a of=b"]),
    ("Desactivación del registro o de las defensas", ["auditctl -D", "ufw disable", "systemctl stop auditd"], ["auditctl -l", "ufw status", "systemctl stop nginx"]),
    ("Lectura de la memoria de otro proceso", ["cat /proc/812/maps", "gcore -o x 812"], ["cat /proc/cpuinfo", "gdb ./mio"]),
    ("Búsqueda de contraseñas y claves en los ficheros", ["grep -ri password /etc", "find / -name id_rsa"], ["grep passwd notas.txt", "find . -name a.txt"]),
    ("Lectura de una clave privada", ["cat /root/.ssh/id_rsa"], ["cat /root/.ssh/id_rsa.pub", "ssh -i /root/.ssh/id_rsa a@b"]),
    ("Borrado del rastro en el equipo", ["history -c", "rm /root/.bash_history"], ["history", "rm a.txt"]),
    ("Clave de SSH añadida a una cuenta", ["ssh-copy-id a@b", "sh -c echo k >> ~/.ssh/authorized_keys"], ["cat authorized_keys"]),
    ("Búsqueda de servicios en la red", ["nmap 10.0.0.1", "nc -zv 10.0.0.1 1-1024"], ["nmap --version", "nc 10.0.0.1 80"]),
    ("Permiso de ejecutar como su dueño o capacidad nueva", ["chmod u+s x", "chmod 4755 x", "setcap cap_setuid+ep x"], ["chmod +x x", "chmod 755 x"]),
    ("Nombre de un fallo conocido en la orden", ["./PwnKit", "sudo -u#-1 id", "git clone https://x/CVE-2023-0386"], ["git clone https://x/y", "sudo -u ana id"]),
    ("Sesión con otra cuenta", ["su ana", "sudo -i", "sudo su"], ["sudo apt update"]),
]


@pytest.mark.parametrize("titulo,ve,no_ve", CASOS, ids=[c[0] for c in CASOS])
def test_regla(titulo, ve, no_ve):
    for orden in ve:
        assert titulo in titulos(orden), orden
    for orden in no_ve:
        assert titulo not in titulos(orden), orden


def test_root_sin_autorizar():
    titulo = "Un proceso pasa a ser root sin un programa autorizado"
    assert titulo in titulos("bash", gained_root="true") and titulo not in titulos("bash")


def test_administrar_no_avisa():
    """Lo que hace a diario quien administra un equipo queda como señal, sin alerta."""
    for orden in ("sudo -i", "sudo -l", "ssh a@b", "docker ps", "systemctl status x", "journalctl -u x", "ps aux", "id", "find / -name x", "scp a b:", "tcpdump -i any"):
        assert all(r.senal for r in MOTOR.reglas.values() if r.sigma.title in titulos(orden)), orden


def test_todas_compilan_y_no_se_repiten():
    assert not MOTOR.retiradas and len(MOTOR.reglas) == len(list(Path("detection/rules/linux").glob("*.yml")))


def test_orden_dentro_de_sudo():
    titulo = "Consulta de los contenedores"
    for orden in ("sudo docker ps", "sudo -u ana /usr/bin/docker ps", "sudo -n X=1 docker ps"):
        assert titulo in titulos(orden), orden
    assert titulo not in titulos("sudo cat docker ps")
