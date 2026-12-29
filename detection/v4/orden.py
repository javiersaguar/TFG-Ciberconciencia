"""La misma orden, sin disfraces.

Windows y sus programas entienden una orden escrita de muchas formas, y las reglas de Sigma buscan la de siempre. Aquí se
deshacen los trucos que no cambian lo que hace: comillas y espacios de más, ^ y `, letras parecidas o invisibles, - por / y
el Base64 de PowerShell. Qué acepta cada programa lo recoge ArgFuscator (Wietze Beukema, 2025). Detalle en docs/v4-ordenes.md.

No se deshacen las variables (%comspec%), los textos cortados y vueltos a unir ni las opciones abreviadas.
"""
from base64 import b64decode
from functools import lru_cache
import re
import unicodedata

PARECIDOS = {**dict.fromkeys("‐‒–—―−", "-"), **dict.fromkeys("⁄∕", "/"), **dict.fromkeys("“”„", '"'),
             **dict.fromkeys("αΑ", "a"), **dict.fromkeys("σςΣ", "s"), **dict.fromkeys("℮Ɛ", "e"), "ĸ": "k", "γ": "y"}
LATINA = re.compile("LATIN (?:(?:SMALL|CAPITAL) LETTER|LETTER SMALL CAPITAL) ([A-Z])(?: WITH .+)?")   # Con tilde, tachada o versalita
CODIFICADA = re.compile(r"([-/]e(?:c|n[a-z]*)?\s+)[\"']?([A-Za-z0-9+/]{16,}={0,2})[\"']?", re.I)
RUTA = re.compile(r'\s*"[^"]*[\\/][^"]*"(?=\s|$)')   # Las comillas de la ruta del programa las pone Windows
ESCAPADAS = re.compile(r'\\("+)([^"]*)\\\1')   # \"así\", dentro de otras comillas
SOBRAN = re.compile(r'"([^"\s]*)"')
HUECO = re.compile(r"[^\S\r\n]+")
OPCION = re.compile(r"(?<=\s)[-/](?=[a-z?])", re.I)


def llana(c):
    """La letra corriente a la que se parece, o nada: muchos programas se saltan los caracteres que no conocen."""
    if c.isascii():
        return c
    return PARECIDOS.get(c) or (m[1].lower() if (m := LATINA.fullmatch(unicodedata.name(c, ""))) else "")


def descodificar(m):
    try:
        texto = b64decode(m[2]+"="*(-len(m[2]) % 4)).decode("utf-16-le")
    except ValueError:
        return m[0]
    legibles = sum(c.isascii() and (c.isprintable() or c.isspace()) for c in texto)
    return m[1]+texto if legibles > .9*len(texto) else m[0]


def sin_adornos(orden):
    if not orden.isascii():
        orden = "".join(map(llana, unicodedata.normalize("NFKD", orden)))
    programa = m.end() if (m := RUTA.match(orden)) else 0
    orden = orden[:programa]+SOBRAN.sub(r"\1", ESCAPADAS.sub(r'"\2"', orden[programa:]))
    return HUECO.sub(" ", orden.replace("^", "").replace("`", ""))


def limpiar(orden):
    limpia = sin_adornos(orden)
    abierta = CODIFICADA.sub(descodificar, limpia)   # Lo que lleva dentro puede ir también disfrazado
    return limpia if abierta == limpia else sin_adornos(abierta)


@lru_cache(10_000)
def formas(orden):
    """Las demás formas de escribirla: limpia, con todas sus opciones con guion y con todas con barra."""
    limpia = limpiar(orden)
    return tuple(f for f in dict.fromkeys((limpia, OPCION.sub("-", limpia), OPCION.sub("/", limpia))) if f != orden)
