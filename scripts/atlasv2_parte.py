"""Saca de ATLASv2 lo que sirve para el motor, sin descomprimir los 172 GB: Sysmon, Security, alertas y etiquetas.

  python -m scripts.atlasv2_parte atlasv2.tar.gz CARPETA

Va en una sola pasada y no guarda los XML: cada uno se convierte según sale. Firefox, DNS y Carbon Black se quedan dentro
del original. Se puede repetir: salta lo que ya está.
"""
import gzip
from itertools import batched
import json
from pathlib import Path
import shutil
import sys
import tarfile

from detection.v4.xml_windows import eventos

DIA = {"attack": "ataque", "benign": "normal"}


def destino(nombre):
    """atlasv2/data/attack/h1/sysmon/x.xml -> registros/ataque/h1/sysmon/x.jsonl.gz. Nada si no hace falta."""
    partes = Path(nombre).parts
    if len(partes) < 6 or partes[2] not in DIA:
        return None
    dia, equipo, tipo, fichero = DIA[partes[2]], *partes[3:5], partes[-1]
    if partes[5] == "groundtruth":
        return Path("etiquetas", dia, equipo, tipo, fichero)
    if tipo.endswith("-alerts"):
        return Path("alertas", dia, equipo, tipo, fichero)
    if tipo in ("sysmon", "msft-security") and fichero.endswith(".xml"):
        if (dia, tipo) == ("normal", "sysmon"):   # Cada fichero repite los días anteriores: van juntos en uno
            fichero = f"sysmon-{equipo}-benign.xml"
        return Path("registros", dia, equipo, tipo.removeprefix("msft-"), Path(fichero).stem+".jsonl.gz")


def guardar(del_reves, final):
    """Los XML van del registro más nuevo al más antiguo y las secuencias necesitan lo contrario. Se comprime por bloques, que
    se escriben del último al primero, para no tener en memoria ficheros de varios gigas."""
    bloques, registros = [], 0
    for bloque in batched(del_reves, 20_000):
        registros += len(bloque)
        bloques.append(gzip.compress("".join(json.dumps(e, ensure_ascii=False)+"\n" for e in reversed(bloque)).encode(), 6, mtime=0))
    parte = final.with_name(final.name+".parte")
    parte.write_bytes(b"".join(reversed(bloques)))
    parte.rename(final)
    print(final, registros, flush=True)


def partir(comprimido, carpeta):
    juntos = {}
    with tarfile.open(comprimido, "r|gz") as original:
        for ficha in original:
            if not ficha.isfile() or not (relativa := destino(ficha.name)) or (final := carpeta/relativa).exists():
                continue
            final.parent.mkdir(parents=True, exist_ok=True)
            entrada = original.extractfile(ficha)
            if relativa.parts[0] != "registros":
                with final.open("wb") as salida:
                    shutil.copyfileobj(entrada, salida)
            elif relativa.parts[1:4:2] == ("normal", "sysmon"):
                juntos.setdefault(final, {}).update((e["RecordNumber"], e) for e in eventos(entrada))
            else:
                guardar(eventos(entrada), final)
    for final, registros in juntos.items():
        guardar((registros[n] for n in sorted(registros, reverse=True)), final)


if __name__ == "__main__":
    partir(Path(sys.argv[1]), Path(sys.argv[2]))
