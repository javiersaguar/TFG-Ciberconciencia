"""Los lectores de Linux: auditd y syslog a OCSF. Las líneas son inventadas, con el formato de las capturas."""
import unittest

from pipeline.normalize import auditd, syslog

T = "msg=audit(1758534000.250:{}):"
ORDEN = [
    f'type=SYSCALL {T.format(7)} arch=c000003e syscall=59 success=yes exit=0 a0=5600 a1=5601 items=2 ppid=10 pid=11 auid=1000 uid=33 '
    'gid=33 euid=33 tty=pts0 ses=3 comm="sh" exe="/usr/bin/dash" subj=unconfined key="x"\x1dARCH=x86_64 SYSCALL=execve AUID="ana" UID="www-data"',
    f'type=EXECVE {T.format(7)} argc=3 a0="sh" a1="-c" a2=636174202F6574632F736861646F77',
    f'type=CWD {T.format(7)} cwd="/tmp"',
    f'type=PATH {T.format(7)} item=0 name="/bin/sh" inode=1 nametype=NORMAL',
    f'type=PROCTITLE {T.format(7)} proctitle=7368002D63']


def uno(*lineas, **mas):
    return list(auditd.normalizar(lineas, "web", "D", **mas))


class Auditd(unittest.TestCase):
    def test_una_orden_sale_de_cinco_lineas(self):
        (e,) = uno(*ORDEN)
        self.assertEqual((e["class_uid"], e["activity_id"], e["type_uid"], e["time"]), (1007, 1, 100701, 1758534000250))
        p = e["process"]
        self.assertEqual((p["cmd_line"], p["file"]["path"], p["name"], p["pid"]), ("sh -c cat /etc/shadow", "/usr/bin/dash", "dash", 11))
        self.assertEqual((p["user"]["name"], p["working_directory"], e["actor"]["user"]["name"]), ("www-data", "/tmp", "ana"))
        self.assertEqual(e["unmapped"]["invoked_path"], "/bin/sh")
        self.assertEqual((e["device"]["hostname"], e["tfg"]["dataset_id"], e["tfg"]["record_number"]), ("web", "D", 7))
        self.assertEqual(len(e["unmapped"]["auditd"]), 5)

    def test_lineas_de_dos_sucesos_mezcladas(self):
        otro = [l.replace(":7)", ":8)").replace("pid=11", "pid=12") for l in ORDEN]
        mezcla = [l for par in zip(ORDEN, otro) for l in par]
        self.assertEqual([(e["tfg"]["record_number"], len(e["unmapped"]["auditd"])) for e in uno(*mezcla)], [(7, 5), (8, 5)])

    def test_el_padre_se_recuerda(self):
        hijo = f'type=SYSCALL {T.format(9)} syscall=59 success=yes ppid=11 pid=20 uid=33 comm="id" exe="/usr/bin/id"'
        padre = uno(*ORDEN, hijo)[1]["process"]["parent_process"]
        self.assertEqual((padre["pid"], padre["file"]["path"], padre["cmd_line"]), (11, "/usr/bin/dash", "sh -c cat /etc/shadow"))
        self.assertIsNone(uno(hijo)[0]["process"]["parent_process"]["file"]["path"])

    def test_la_orden_que_falla_no_es_un_proceso(self):
        self.assertEqual(uno(ORDEN[0].replace("success=yes exit=0", "success=no exit=-2"))[0]["class_uid"], 0)

    def test_argumento_partido_en_trozos(self):
        trozos = f'type=EXECVE {T.format(7)} argc=2 a0="x" a1_len=6 a1[0]="abc" a1[1]="def"'
        self.assertEqual(uno(ORDEN[0], trozos)[0]["process"]["cmd_line"], "x abcdef")

    def test_ficheros(self):
        abre = f'type=SYSCALL {T.format(7)} syscall=257 success=yes exit=3 ppid=1 pid=2 uid=0 comm="sh" exe="/usr/bin/bash"'
        cwd = f'type=CWD {T.format(7)} cwd="/root"'

        def ruta(nombre, tipo):
            return f'type=PATH {T.format(7)} item=1 name="{nombre}" nametype={tipo}'
        crea = uno(abre, cwd, ruta(".ssh/authorized_keys", "CREATE"))[0]
        self.assertEqual((crea["type_uid"], crea["file"]["path"]), (100101, "/root/.ssh/authorized_keys"))
        self.assertEqual(crea["actor"]["process"]["file"]["path"], "/usr/bin/bash")
        self.assertEqual(uno(abre, cwd, ruta("a", "NORMAL"))[0]["type_uid"], 100114)   # Abrir no es crear
        self.assertEqual(uno(abre, cwd, ruta("a", "DELETE"))[0]["activity_id"], 4)
        self.assertEqual(uno(abre, cwd, ruta("a", "DELETE"), ruta("b", "CREATE"))[0]["activity_id"], 5)

    def test_conexion_en_curso(self):
        llama = f'type=SYSCALL {T.format(7)} syscall=42 success=no exit=-115 ppid=1 pid=2 uid=0 comm="nc" exe="/usr/bin/nc"'
        for saddr, ip, puerto in (("0200216AAC1164500000000000000000", "172.17.100.80", 8554),
                                  ("0A0001BB0000000020010DB800000000000000000000000100000000", "2001:db8::1", 443)):
            e = uno(llama, f"type=SOCKADDR {T.format(7)} saddr={saddr}")[0]
            self.assertEqual((e["class_uid"], e["dst_endpoint"]), (4001, {"ip": ip, "port": puerto}))
        self.assertEqual(uno(llama, f"type=SOCKADDR {T.format(7)} saddr=01002F72756E")[0]["class_uid"], 0)
        self.assertEqual(uno(llama.replace("-115", "-111"), f"type=SOCKADDR {T.format(7)} saddr=0200216AAC116450")[0]["class_uid"], 0)

    def test_sesion_y_formato_interpretado(self):
        e = uno(f"""type=USER_LOGIN {T.format(7)} pid=5 uid=0 auid=0 ses=4 msg='op=login acct="root" exe="/usr/sbin/sshd" addr=10.0.0.9 res=failed'""")[0]
        self.assertEqual((e["class_uid"], e["status_id"], e["user"]["name"], e["src_endpoint"]["ip"]), (3002, 2, "root", "10.0.0.9"))
        e = uno("type=SYSCALL msg=audit(04/16/2025 10:15:35.891:100246) : arch=x86_64 syscall=execve success=yes ppid=1 pid=2 uid=root "
                "comm=crontab exe=/usr/bin/crontab key=rootcmd")[0]
        self.assertEqual((e["class_uid"], e["process"]["name"], e["process"]["user"]["name"]), (1007, "crontab", "root"))
        self.assertEqual((e["time"], e["tfg"]["time_source"]), (1744798535891, "audit-sin-zona"))

    def test_lo_ilegible_se_cuenta(self):
        self.assertEqual(uno("no es de auditd"), [None])


class Syslog(unittest.TestCase):
    def leer(self, linea, **mas):
        return syslog.leer_linea(linea, 2025, **mas)

    def test_entrada_por_ssh(self):
        e = self.leer("Sep  2 09:19:41 web sshd[17]: Accepted publickey for root from 10.0.0.9 port 33678 ssh2: RSA SHA256:x")
        self.assertEqual((e["class_uid"], e["status_id"], e["user"]["name"], e["src_endpoint"]), (3002, 1, "root", {"ip": "10.0.0.9", "port": 33678}))
        self.assertEqual(e["time"], 1756804781000)
        self.assertEqual(self.leer("Sep 22 09:19:41 web sshd[17]: Failed password for invalid user ana from 10.0.0.9 port 1 ssh2")["status_id"], 2)

    def test_sudo(self):
        e = self.leer("Sep 22 09:16:45 web sudo: www-data : TTY=pts/0 ; PWD=/tmp ; USER=root ; COMMAND=/usr/bin/dmesg -H")
        self.assertEqual((e["class_uid"], e["actor"]["user"]["name"], e["user"]["name"]), (3003, "www-data", "root"))
        self.assertEqual(e["unmapped"]["COMMAND"], "/usr/bin/dmesg -H")
        self.assertEqual(e["unmapped"]["services"], ["auth", "sudo", "syslog"])
        e = self.leer("Sep 22 09:16:45 web sudo:  ana : user NOT in sudoers ; TTY=pts/0 ; PWD=/ ; USER=root ; COMMAND=/bin/sh")
        self.assertEqual(e["status_id"], 2)

    def test_cambio_de_ano_y_lineas_ilegibles(self):
        es = list(syslog.normalizar(["Dec 31 23:59:59 web cron[1]: a", "Jan  1 00:00:01 web cron[1]: b", "basura"], 2025))
        self.assertEqual(es[1]["time"]-es[0]["time"], 2000)
        self.assertIsNone(es[2])


if __name__ == "__main__":
    unittest.main()
