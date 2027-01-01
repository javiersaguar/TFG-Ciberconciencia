"""Las reglas de Linux leen cada cosa de donde toca. Las reglas de la prueba son inventadas."""
from pathlib import Path
import tempfile
import unittest

from detection.linux.motor import MotorLinux
from pipeline.normalize import auditd, syslog
from pipeline.normalize.test_linux import ORDEN, T

REGLA = """title: prueba
id: {id}
status: test
level: {nivel}
tags: [attack.t1003.008]
logsource: {{product: {producto}, {fuente}}}
detection:
  s: {s}
  condition: s
"""


def motor(fuente, s, nivel="high", producto="linux"):
    with tempfile.TemporaryDirectory() as d:
        Path(d, "r.yml").write_text(REGLA.format(id="11111111-1111-4111-8111-111111111111", fuente=fuente, s=s, nivel=nivel, producto=producto))
        return MotorLinux([d])


def salta(m, eventos):
    return any(m.detectar(e) for e in eventos)


class Reglas(unittest.TestCase):
    def setUp(self):
        self.orden = list(auditd.normalizar(ORDEN, "web"))

    def test_proceso(self):
        self.assertTrue(salta(motor("category: process_creation", "{Image|endswith: /dash, CommandLine|contains: /etc/shadow}"), self.orden))
        self.assertTrue(salta(motor("category: process_creation", "{Image|endswith: /bin/sh}"), self.orden))   # Como se llamó
        self.assertFalse(salta(motor("category: process_creation", "{ParentImage|endswith: /dash}"), self.orden))

    def test_auditd_mira_linea_a_linea(self):
        self.assertTrue(salta(motor("service: auditd", "{type: execve, a0: sh, a2|contains: shadow}"), self.orden))
        self.assertTrue(salta(motor("service: auditd", "{type: SYSCALL, SYSCALL: execve, euid: 33}"), self.orden))
        self.assertFalse(salta(motor("service: auditd", "{type: EXECVE, euid: 33}"), self.orden))   # Son de líneas distintas

    def test_texto_y_servicio(self):
        linea = list(syslog.normalizar(["Sep 22 09:16:45 web sudo: ana : PWD=/ ; USER=#-1 ; COMMAND=/bin/sh"], 2025))
        self.assertTrue(salta(motor("service: sudo", "{USER: '#-*'}"), linea))
        self.assertTrue(salta(motor("service: auth", "['command=/bin/sh']"), linea))
        self.assertFalse(salta(motor("service: cron", "['command=/bin/sh']"), linea))
        sin = MotorLinux([])
        self.assertEqual(sin.detectar(linea[0]), [])

    def test_red(self):
        e = list(auditd.normalizar([f'type=SYSCALL {T.format(1)} syscall=42 success=yes exit=0 pid=2 ppid=1 uid=0 exe="/usr/bin/nc"',
                                    f"type=SOCKADDR {T.format(1)} saddr=0200216AAC1164500000000000000000"], "web"))
        self.assertTrue(salta(motor("category: network_connection", "{Initiated: 'true', DestinationIp|cidr: 172.17.0.0/16, DestinationPort: 8554}"), e))

    def test_lo_que_no_se_puede_leer_se_retira(self):
        self.assertEqual(motor("category: process_creation", "{Hashes: a}").retiradas[0][2], "campo Hashes")
        self.assertEqual(motor("category: dns_query", "{QueryName: a}").retiradas[0][2], "registro dns_query")
        self.assertEqual(motor("category: process_creation", "{Image: a}", producto="windows").reglas, {})

    def test_las_de_nivel_bajo_son_senales(self):
        self.assertTrue(next(iter(motor("service: auditd", "{type: EXECVE}", "low").reglas.values())).senal)


if __name__ == "__main__":
    unittest.main()
