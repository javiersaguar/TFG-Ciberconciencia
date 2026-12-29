"""Cuántas alertas aguantan si la orden del ataque se escribe de otra forma, sin la limpieza de detection/v4/orden.py y con ella.

  python -m eval.v4.disfraces [PROCESOS]   deja eval/resultados/v4/disfraces.json (menos de un minuto)

Se disfrazan las órdenes de las capturas de ataque en las que avisa alguna regla de creación de proceso, y se mira si sigue
avisando. Un truco solo se prueba con los programas que lo aceptan: lo que Windows no entiende no es un ataque.
"""
from base64 import b64encode
from collections import Counter, defaultdict
import json
import multiprocessing as mp
from pathlib import Path
import random
import re
import sys

from detection.v4.lote import abrir, CARPETAS
from detection.v4.motor import Motor, ORDENES, Vista
from detection.v4.orden import formas
from detection.v4.registro import campos, clave, plano
from eval.v4 import medir
from eval.v4.marcador import de_ataque, escribir, NACE, REF

INTENTOS = 5   # Formas al azar de aplicar cada truco a una orden
# Qué acepta cada programa, según ArgFuscator (Wietze Beukema, 2025; los perfiles son de Windows 11). No están rundll32 ni vssadmin.
COMILLAS = set("""adfind arp auditpol bcdedit bitsadmin certutil cscript findstr forfiles fsutil ftp icacls ipconfig makecab net
    net1 netsh netstat nltest ping powershell pwsh query reg regsvr32 robocopy route sc schtasks taskkill tasklist wevtutil whoami
    wscript xcopy""".split())
OPCIONES = set("""adfind arp auditpol bcdedit certutil cmdkey csc expand findstr forfiles ftp ipconfig makecab msiexec netstat ping
    powershell pwsh query reg regsvr32 robocopy route schtasks taskkill tasklist wevtutil whoami wmic""".split())
PARECIDAS, LETRAS = set("certutil msiexec reg robocopy wmic".split()), {"a": "ᵃ", "e": "ᵉ", "s": "ˢ"}
INVISIBLES = {"certutil": "\u200d\u26bd", "expand": "\xad\u034f", "ipconfig": "\u200d\u034f\u26bd", "nslookup": "\xad\u034f",
              "ping": "\xad\u034f", "reg": "\xad\u200d\u034f\u26bd", "regsvr32": "\xad\u200d\u034f\u26bd"}
POWERSHELL = {"powershell", "pwsh"}
# Opciones de PowerShell y las letras que hacen falta para que no se confundan
ENTERAS = {"noprofile": 3, "noninteractive": 4, "nologo": 3, "noexit": 3, "windowstyle": 1, "executionpolicy": 2, "encodedcommand": 2}
SUS_OPCIONES = re.compile(r"(?:\s+[-/](?:[wvioe]\w*\s+\S+|(?:no|st|mt|s)\w*))*", re.I)   # Con valor o sin él
SU_CODIGO = re.compile(r"\s+(?:[-/]c(?:ommand)?\s+)?(?![-/])(.+)", re.I | re.S)
TRAS_CMD = re.compile(r'(.*?\s/[ck]\s*)("?)(.*?)("?\s*)', re.I | re.S)


def partir(orden, programa):
    """El programa, sus opciones y lo que ejecuta PowerShell, que no se toca: ahí un cambio puede hacer otra cosa."""
    m = re.match(r'\s*(?:"[^"]*"|\S+)', orden)
    if not m:
        return orden, "", ""
    args = orden[m.end():]
    corte = SUS_OPCIONES.match(args).end() if programa in POWERSHELL else len(args)
    return orden[:m.end()], args[:corte], args[corte:]


def por_palabras(cambia, valores=True):
    """Aplica el truco a las palabras que quedan fuera de las comillas y no son rutas. Sin `valores`, solo a las opciones y a la
    primera, que suele ser lo que se pide: lo demás son nombres y cifras, y dejarían de ser los mismos."""
    def truco(args, azar, programa):
        def una(m):
            primera = not args[:m.start()].strip()
            quieta = m[0][0] == '"' or re.search(r"[\\:.$]", m[0]) or not (valores or primera or m[0][0] in "-/")
            return m[0] if quieta else cambia(m[0], azar, programa)
        return re.sub(r'"[^"]*"|[^\s"]+', una, args)
    return truco


def comillas(palabra, azar, _):
    if len(palabra) < 3:
        return palabra
    i = azar.randrange(1, len(palabra)-1)
    return azar.choice((f'{palabra[:i]}""{palabra[i:]}', f'{palabra[:i]}"{palabra[i]}"{palabra[i+1:]}', f'"{palabra}"'))


def opciones(palabra, *_):
    return {"-": "/", "/": "-"}.get(palabra[0], palabra[0])+palabra[1:]


def parecidas(palabra, azar, _):
    return "".join(LETRAS.get(c.lower(), c) if azar.random() < .7 else c for c in palabra)


def invisibles(palabra, azar, programa):
    i = azar.randrange(1, max(2, len(palabra)))
    return palabra[:i]+azar.choice(INVISIBLES[programa])+palabra[i:]


def espacios(args, azar, _):
    return re.sub(r'"[^"]*"|\s+', lambda m: m[0] if m[0][0] == '"' else azar.choice(("  ", "   ", "\t")), args)


def circunflejos(args, azar, _):
    """cmd quita las comillas de los extremos. En lo que queda, un ^ solo desaparece si no está entre otras comillas."""
    m = TRAS_CMD.fullmatch(args)
    if not m or bool(m[2]) != ('"' in m[4]):
        return args
    corta = lambda p: p[0][:(i := azar.randrange(1, len(p[0])))]+"^"+p[0][i:]
    return m[1]+m[2]+re.sub(r'"[^"]*"?|[^"]+', lambda t: t[0] if t[0][0] == '"' else re.sub(r"\w{3,}", corta, t[0]), m[3])+m[4]


def base64(codigo):
    """El código, como lo recibe PowerShell y en Base64."""
    m = SU_CODIGO.fullmatch(codigo)
    if not m:
        return codigo
    limpio = m[1].strip()
    if limpio[0] == limpio[-1] == '"':
        limpio = limpio[1:-1]
    return " -enc "+b64encode(limpio.replace('\\""', '"').replace('\\"', '"').encode("utf-16-le")).decode()


def abreviadas(args, azar, _):
    """PowerShell admite el principio de una opción mientras no se confunda con otra."""
    def corta(m):
        entera = next((e for e, n in ENTERAS.items() if len(m[2]) >= n and e.startswith(m[2].lower())), None)
        return m[1]+(entera[:azar.randrange(ENTERAS[entera], len(entera)+1)] if entera else m[2])
    return re.sub(r"(?<=\s)([-/])([a-z]+)", corta, args, flags=re.I)


CODIFICAR = "Base64 en PowerShell"
TRUCOS = {"Comillas de más": (COMILLAS, por_palabras(comillas)),
          "- por / y al revés": (OPCIONES, por_palabras(opciones)),
          "Letras parecidas": (PARECIDAS, por_palabras(parecidas, valores=False)),
          "Caracteres invisibles": (INVISIBLES, por_palabras(invisibles, valores=False)),
          "Espacios de más": (None, espacios),   # Los admiten todos: es Windows quien separa los argumentos
          "Circunflejos en cmd": ({"cmd"}, circunflejos),
          CODIFICAR: (POWERSHELL, None),
          "Opciones abreviadas": (POWERSHELL, abreviadas)}
VARIOS = "Varios a la vez"


def disfrazar(orden, programa, truco, azar):
    """La orden disfrazada, o None si el programa no lo acepta o no hay nada que cambiar."""
    if truco == VARIOS:   # Tres de los que admite el programa. El Base64, primero: esconde el código tal como estaba
        valen = [t for t, (cuales, _) in TRUCOS.items() if (cuales is None or programa in cuales) and t != "Opciones abreviadas"]
        nueva, elegidos = orden, azar.sample(valen, min(3, len(valen)))
        for uno in sorted(elegidos, key=lambda t: t != CODIFICAR):
            nueva = disfrazar(nueva, programa, uno, azar) or nueva
        return nueva if nueva != orden else None
    cuales, cambia = TRUCOS[truco]
    if cuales is not None and programa not in cuales:
        return None
    delante, args, codigo = partir(orden, programa)
    nueva = delante+(args+base64(codigo) if truco == CODIFICAR else cambia(args, azar, programa)+codigo)
    return nueva if nueva != orden else None


def buscar(entrada):
    """Registros de proceso de una captura en los que avisa alguna regla."""
    captura, ficheros, lineas = entrada
    salen, n = [], 0
    for fichero in ficheros:
        for linea in abrir(Path(fichero)):
            n += 1
            if n in lineas and (tipo := clave(crudo := plano(json.loads(linea.decode("utf-8", "replace"))))) in NACE:
                salen.append((captura, tipo, {k: v for k, v in campos(crudo).items() if k != "Message"}))
    return salen


def iniciar():
    global motor
    motor = Motor(CARPETAS, original=True)


def probar(registro):
    """[(truco, orden disfrazada, regla, aguanta sin limpieza, aguanta con ella)] de un registro."""
    captura, tipo, datos = registro
    orden, programa = datos.get("CommandLine"), re.split(r"[\\/]", str(datos.get("Image") or datos.get("NewProcessName")))[-1].lower().removesuffix(".exe")
    if not orden:
        return []
    reglas = [r for r in motor.por_fuente[tipo] if not r.senal and r.paso is None and r.evaluar(Vista(datos, datos.values)) is not None]
    salen, vistas = [], set()
    for truco in (*TRUCOS, VARIOS):
        for intento in range(INTENTOS):
            nueva = disfrazar(orden, programa, truco, random.Random(f"{captura} {orden} {intento}"))
            if nueva is None or nueva in vistas:
                continue
            vistas.add(nueva)
            vista = Vista(d := {**datos, "CommandLine": nueva}, d.values)
            limpia = vista.con({(c,): fs for c in ORDENES if (fs := formas(str(d.get(c) or "")))})
            salen += [(truco, (captura, tipo, nueva), r.id, r.evaluar(vista) is not None, r.evaluar(limpia) is not None) for r in reglas]
    return salen


def contar(pruebas, titulos):
    """Alertas que aguantan, reglas que algún disfraz deja mudas y órdenes que se quedan sin ninguna alerta."""
    reglas, ordenes = defaultdict(Counter), defaultdict(Counter)
    for _, orden, uid, sin, con in pruebas:
        for cuenta in reglas[uid], ordenes[orden]:
            cuenta.update(pruebas=1, sin=sin, con=con)
    total = sum(reglas.values(), Counter())
    return dict(ordenes=len(ordenes), invisibles_sin=sum(not c["sin"] for c in ordenes.values()), invisibles_con=sum(not c["con"] for c in ordenes.values()),
                alertas=total["pruebas"], aguantan_sin=total["sin"], aguantan_con=total["con"],
                reglas=len(reglas), fallan_sin=sorted(titulos[u] for u, c in reglas.items() if c["sin"] < c["pruebas"]),
                fallan_con=sorted(titulos[u] for u, c in reglas.items() if c["con"] < c["pruebas"]))


def main(cuantos=20):
    iniciar()   # Los procesos heredan las reglas ya compiladas
    lineas = defaultdict(set)
    for o in medir.leer(REF/"origen.jsonl"):
        lineas[o["dataset"]].add(o["linea"])
    entradas = [(c, ficheros, lineas[c]) for c, ficheros in de_ataque().items() if c in lineas]
    entradas.sort(key=lambda e: -sum(Path(f).stat().st_size for f in e[1]))
    with mp.get_context("fork").Pool(cuantos) as grupo:
        registros = [r for salen in grupo.imap(buscar, entradas) for r in salen]
        registros = list({(c, tipo, d.get("CommandLine"), d.get("Image") or d.get("NewProcessName")): (c, tipo, d) for c, tipo, d in registros}.values())
        pruebas = [p for salen in grupo.map(probar, registros, chunksize=8) for p in salen]
    titulos = {u: rs[0].summary["rule_title"] for u, rs in motor.reglas.items()}
    datos = {truco: contar([p for p in pruebas if p[0] == truco], titulos) for truco in (*TRUCOS, VARIOS)}
    escribir(medir.SALIDA/"disfraces.json", datos)
    for truco, d in datos.items():
        print(f"{truco:24} {d['ordenes']:5} órdenes, sin ninguna alerta {d['invisibles_sin']:4} -> {d['invisibles_con']:3} | {d['alertas']:5} alertas, aguantan "
              f"{d['aguantan_sin']/d['alertas']:.1%} -> {d['aguantan_con']/d['alertas']:.1%} | {d['reglas']:3} reglas, fallan {len(d['fallan_sin']):2} -> {len(d['fallan_con'])}")


if __name__ == "__main__":
    main(*map(int, sys.argv[1:]))
