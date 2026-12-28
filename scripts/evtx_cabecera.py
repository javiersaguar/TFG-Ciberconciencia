"""Pone al día la cabecera de un .evtx copiado con el registro de Windows en marcha.

En algunos la cabecera se quedó atrás y Windows ve menos registros de los que hay, a veces ninguno. Se rehace en una copia
a partir de los trozos que hay de verdad, sin tocar los registros. Solo hace falta en los que salen cortos.

  python scripts/evtx_cabecera.py ORIGEN.evtx COPIA.evtx
  wevtutil qe COPIA.evtx /lf:true /f:xml /e:Events /uni:true > COPIA.xml      (en cmd; lo lee detection/v4/xml_windows.py)
"""
from pathlib import Path
import struct
import sys
import zlib

CABECERA, TROZO = 4096, 65536
origen, copia = map(Path, sys.argv[1:])

with origen.open("rb") as entrada:
    cabecera = bytearray(entrada.read(CABECERA))
    sitios, siguiente = [], None
    while trozo := entrada.read(TROZO):
        if trozo[:8] != b"ElfChnk\0":
            continue
        primero, ultimo = struct.unpack_from("<QQ", trozo, 24)   # Números de registro
        if siguiente not in (None, primero):
            sys.exit("Los trozos no van seguidos: el registro ha dado la vuelta y su cabecera manda.")
        sitios.append(entrada.tell()-len(trozo))
        siguiente = ultimo+1
    struct.pack_into("<QQQ", cabecera, 8, 0, len(sitios)-1, siguiente)
    struct.pack_into("<H", cabecera, 42, len(sitios))
    struct.pack_into("<I", cabecera, 120, 0)   # Ya no está a medio escribir
    struct.pack_into("<I", cabecera, 124, zlib.crc32(cabecera[:120]))
    with copia.open("wb") as salida:
        salida.write(cabecera)
        for sitio in sitios:
            entrada.seek(sitio)
            salida.write(entrada.read(TROZO))
print(len(sitios), "trozos")
