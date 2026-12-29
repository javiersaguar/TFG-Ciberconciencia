"""Pruebas de la limpieza de órdenes y de cómo la usa el motor."""
from base64 import b64encode

import pytest

from detection.v4.motor import Motor
from detection.v4.normalizar import normalizar
from detection.v4.orden import formas, limpiar
from detection.v4.test_motor import motor, salta, WHOAMI

PROCESO = dict(category="process_creation")
CODIFICADO = b64encode("IEX (New-Object Net.WebClient)".encode("utf-16-le")).decode()


@pytest.mark.parametrize("orden, limpia", [
    ('reg "s"a"v"e H"KL"M\\S"AM" x', "reg save HKLM\\SAM x"),
    ('"reg" "add" HKLM\\X /v ""', "reg add HKLM\\X /v "),
    ('"C:\\Windows\\cmd.exe" /c "net user"', '"C:\\Windows\\cmd.exe" /c "net user"'),   # Estas hacen falta, o las pone Windows
    ('"C:\\a b\\" "D:\\c d\\"', '"C:\\a b\\" "D:\\c d\\"'),
    ('"powershell" & {copy a \\""\\b.exe\\""}', "powershell & {copy a \\b.exe}"),        # Una comilla escapada no deja su barra
    ("net  user\t pepe", "net user pepe"),
    ("powershell -c uno\r\n  dos", "powershell -c uno\r\n dos"),                          # Juntar líneas alargaría la orden
    ("cmd /c n^et us^er", "cmd /c net user"),
    ("powershell I`E`X", "powershell IEX"),
    ("reg eˣport ʀᴇɢ ādd", "reg export reg add"),
    ("reg sa\xadv\u200de\u26bd", "reg save"),
    ("certutil –urlcache −f ⁄x", "certutil -urlcache -f /x"),
    (f"powershell -enc {CODIFICADO}", "powershell -enc IEX (New-Object Net.WebClient)"),
    (f"powershell -\"e\"n^c '{CODIFICADO.rstrip('=')}'", "powershell -enc IEX (New-Object Net.WebClient)"),
    ("programa -e QUJDREVGR0hJSktMTU5PUA==", "programa -e QUJDREVGR0hJSktMTU5PUA=="),     # Base64, pero no de PowerShell
    ("", ""),
])
def test_limpiar(orden, limpia):
    assert limpiar(orden) == limpia == limpiar(limpia)


def test_formas():
    """La orden limpia, y sus opciones con guion y con barra. Nunca la original."""
    assert formas("net user") == ()
    assert formas("taskkill  /f -im a") == ("taskkill /f -im a", "taskkill -f -im a", "taskkill /f /im a")
    assert formas("taskkill /f /im a") == ("taskkill -f -im a",)


def test_el_motor_mira_tambien_la_orden_limpia():
    disfrazada = {**WHOAMI, "CommandLine": 'cmd /c wh""o^ami  /all'}
    regla = {"CommandLine|contains": "whoami /all"}
    assert salta(disfrazada, PROCESO, s=regla)
    (_, casados), = motor(PROCESO, s=regla).detectar(normalizar(dict(disfrazada), "prueba", 1))
    assert casados == {"process.cmd_line": disfrazada["CommandLine"], "_orden_limpia": "cmd /c whoami /all"}   # Se ven las dos
    (_, casados), = motor(PROCESO, s={"CommandLine|contains": "cmd"}).detectar(normalizar(dict(disfrazada), "prueba", 1))
    assert "_orden_limpia" not in casados   # Ya saltaba sin limpiarla
    assert salta({**WHOAMI, "ParentCommandLine": 'n"e"t'}, PROCESO, s={"ParentCommandLine": "net"})
    assert salta({**WHOAMI, "CommandLine": f"powershell -e {CODIFICADO}"}, PROCESO, s=["net.webclient"])   # También las palabras sin campo
    assert not salta({**WHOAMI, "Description": 'a""b'}, PROCESO, s={"Description": "ab"})   # Solo las órdenes


@pytest.mark.parametrize("orden", ["svchost.exe -k netsvcs", "svchost.exe /k netsvcs", 'svchost.exe "-k" netsvcs'])
def test_un_filtro_calla_con_cualquiera_de_las_formas(orden):
    """La regla avisa si falta « -k». Que en otra forma ponga /k no quiere decir que falte."""
    m = [motor(PROCESO, original=o, s={"Image|endswith": "cmd.exe"}, condicion="s and not f", f={"CommandLine|contains": " -k"}) for o in (False, True)]
    evento = {**WHOAMI, "CommandLine": orden}
    salen = m[0].detectar(normalizar(dict(evento), "prueba", 1))
    assert len(salen) == len(m[1].detectar_original(dict(evento)))
    assert not any("_orden_limpia" in casados for _, casados in salen) and bool(salen) is (" -k" not in orden)


@pytest.mark.parametrize("orden", ["w^hoami", "whoami"])
def test_solo_anade(orden):
    """Lo que salta con la orden original salta igual, aunque la limpia caiga en un filtro."""
    regla = dict(s={"CommandLine|contains": "^"}, condicion="s and not f", f={"CommandLine": "whoami"})
    assert salta({**WHOAMI, "CommandLine": orden}, PROCESO, **regla) is ("^" in orden)


def test_una_secuencia_no_mira_la_limpia(tmp_path):
    """Volver a ver un paso la haría empezar de nuevo, y podría perderse una alerta que sí salía."""
    paso = "title: {0}\nname: {0}\nlogsource: {{category: process_creation, product: windows}}\ndetection:\n  s: {{CommandLine: {0}}}\n  condition: s\n---\n"
    (tmp_path/"secuencia.yml").write_text(paso.format("uno")+paso.format("dos")+"""title: Prueba
id: 00000000-0000-4000-8000-000000000001
level: low
correlation:
  type: temporal_ordered
  rules: [uno, dos]
  group-by: [programa]
  timespan: 1h
  aliases: {programa: {uno: Image, dos: Image}}
""", encoding="utf-8")
    m = Motor([tmp_path])
    assert [bool(m.detectar(normalizar({**WHOAMI, "CommandLine": orden}, "prueba", 1))) for orden in ("uno", "dos", "d^os")] == [True, True, False]
