"""E0.4. Recorre COMISET REAL entero una vez y lo deja partido por fecha en el disco externo.

  - ajuste/        27-06 a 07-07 de 2022: para quitar falsas alarmas y aprender lo normal.
  - comprobacion/  08-07 a 20-07 de 2022: solo para medir. No se ajusta nada con ella.
  - apartado/      el equipo con Atomic Red Team, que no es actividad normal.

Copia todos los registros menos los accesos entre procesos (Sysmon 10) que no apuntan a LSASS: son
casi todo el volumen y se cuentan por celda. No interpreta ni ejecuta nada de los datos: busca con
expresiones regulares sobre bytes y copia las líneas tal cual.

La salida tiene que estar en el disco externo. Si no lo está, no arranca.

  .venv/bin/python -m detection.evaluation.fa_comiset_completo --salida /mnt/d/TFG-datos/external/comiset/real-completo
"""
import argparse
import collections
import hashlib
import json
import re
import subprocess
import sys
import time
import zlib
from multiprocessing import Pool
from pathlib import Path

import numpy as np

ZIP = Path("data/external/comiset/Comiset23_Real_Environment_Dataset.zip")
MIEMBRO = "Comiset23_Real_Environment_Dataset.json"
EXTERNO = Path("/mnt/d")
CORTE = "2022-07-08"
APARTADO = "host-fed53e099f40"
TROZO = 24 << 20
CAMPOS = {k: b'"%s"' % v for k, v in dict(host=b"host_name", canal=b"log_name", tiempo=b"event_original_time",
                                          evento=b"event_id", ident=b"_id", numero=b"record_number").items()}
FECHA = re.compile(rb"\d{4}-\d\d-\d\dT\d\d:")
LSASS = re.compile(rb'"(?:TargetImage|target_process_path)"\s*:\s*"[^"]*lsass\.exe"', re.I)


def campo(linea, clave):
    """Valor de un campo de texto o número, buscando la clave literal (mucho más rápido que una expresión)."""
    i = linea.find(clave)
    if i < 0:
        return b""
    i = linea.find(b":", i + len(clave)) + 1
    trozo = linea[i:i + 260].lstrip()
    if trozo[:1] == b'"':
        return trozo[1:max(trozo.find(b'"', 1), 1)]
    return re.match(rb"[-\w.]*", trozo)[0]


def huella(b):
    return int.from_bytes(hashlib.blake2b(b, digest_size=8).digest(), "little")


def parte(host, dia):
    return "apartado" if host == APARTADO else "ajuste" if dia < CORTE else "comprobacion"


def procesar(trozo):
    """Cuenta un trozo de líneas completas y devuelve lo que se conserva, ya comprimido por celda."""
    cuenta, fallos, copiadas = collections.Counter(), collections.Counter(), collections.Counter()
    ids, contenido, celdas, nombres = [], [], collections.defaultdict(list), {}
    for linea in trozo.splitlines(keepends=True):
        m = {k: campo(linea, v) for k, v in CAMPOS.items()}
        crudo, tiempo = m["host"], m["tiempo"]
        if not (crudo and m["canal"] and m["evento"].isdigit() and FECHA.match(tiempo)):
            fallos["sin_host_canal_tiempo_o_evento"] += 1
            continue
        host = nombres.get(crudo) or nombres.setdefault(crudo, "host-" + hashlib.sha256(crudo).hexdigest()[:12])
        dia, hora, evento = tiempo[:10].decode(), tiempo[11:13].decode(), int(m["evento"])
        sysmon = b"Sysmon" in m["canal"]
        clave = (host, dia, hora)
        cuenta[(*clave, f"sysmon-{evento}" if sysmon else "otros")] += 1
        if m["ident"]:
            ids.append(huella(m["ident"]))
        else:
            fallos["sin_id"] += 1
        if m["numero"]:
            contenido.append(huella(b"|".join((crudo, m["canal"], m["numero"], tiempo))))
        if sysmon and evento == 10 and not (b"sass" in linea.lower() and LSASS.search(linea)):
            continue
        celdas[clave].append(linea if linea.endswith(b"\n") else linea + b"\n")
        copiadas[clave] += 1
    salida = {}
    for clave, lineas in celdas.items():
        z = zlib.compressobj(4, zlib.DEFLATED, 31)      # un miembro gzip; varios seguidos son un gzip válido
        salida[clave] = z.compress(b"".join(lineas)) + z.flush()
    return cuenta, fallos, copiadas, np.array(ids, "u8"), np.array(contenido, "u8"), salida


def trozos(fh, limite):
    resto, leido = b"", 0
    while not limite or leido < limite:
        b = fh.read(TROZO)
        if not b:
            break
        leido += len(b)
        corte = b.rfind(b"\n") + 1
        if not corte:
            resto += b
            continue
        yield resto + b[:corte]
        resto = b[corte:]
    if resto and not limite:
        yield resto


def repetidos(partes):
    a = np.concatenate(partes) if partes else np.array([], "u8")
    return int(a.size), int(a.size - np.unique(a).size)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--salida", type=Path, required=True)
    ap.add_argument("--limite-bytes", type=int, default=0, help="Para pruebas: parar tras leer N bytes")
    ap.add_argument("--procesos", type=int, default=10)
    a = ap.parse_args()
    salida = a.salida.resolve()
    if not EXTERNO.is_mount() or not salida.is_relative_to(EXTERNO):
        sys.exit(f"{salida} no está en el disco externo montado en {EXTERNO}: no se escribe")
    if salida.exists():
        sys.exit(f"{salida} ya existe: no se sobrescribe")
    salida.mkdir(parents=True)
    t0, cuenta, fallos, copiadas = time.time(), *(collections.Counter() for _ in range(3))
    ids, contenido, leidos, aviso = [], [], 0, 0

    lector = subprocess.Popen(["unzip", "-p", str(ZIP), MIEMBRO], stdout=subprocess.PIPE, bufsize=0)
    fuente = open(lector.stdout.fileno(), "rb", buffering=TROZO, closefd=False)
    with Pool(a.procesos) as pool:
        # Ventana corta de trozos en vuelo: el lector no puede llenar la memoria.
        cola, origen = collections.deque(), trozos(fuente, a.limite_bytes)
        agotado = False
        while cola or not agotado:
            while not agotado and len(cola) < a.procesos * 2:
                t = next(origen, None)
                if t is None:
                    agotado = True
                else:
                    leidos += len(t)
                    cola.append(pool.apply_async(procesar, (t,)))
            if not cola:
                break
            c, f, k, i, h, celdas = cola.popleft().get()
            cuenta.update(c), fallos.update(f), copiadas.update(k), ids.append(i), contenido.append(h)
            for (host, dia, hora), datos in celdas.items():
                ruta = salida / parte(host, dia) / host / dia / f"h{hora}.jsonl.gz"
                ruta.parent.mkdir(parents=True, exist_ok=True)
                with ruta.open("ab") as g:
                    g.write(datos)
            if time.time() - aviso > 20:
                aviso = time.time()
                (salida / "PROGRESO.json").write_text(json.dumps(dict(
                    gb=round(leidos / 1e9, 1), registros=sum(cuenta.values()), copiados=sum(copiadas.values()),
                    segundos=round(aviso - t0))))
    if a.limite_bytes:
        lector.kill()
    codigo = lector.wait()
    if codigo and not a.limite_bytes:
        sys.exit(f"unzip terminó con código {codigo}: la salida no está completa")

    celdas = collections.defaultdict(dict)
    for (host, dia, hora, tipo), n in cuenta.items():
        celdas[host, dia, hora][tipo] = n
    n_id, rep_id = repetidos(ids)
    n_con, rep_con = repetidos(contenido)
    resumen = collections.defaultdict(collections.Counter)
    for (host, dia, hora), tipos in celdas.items():
        r = resumen[parte(host, dia)]
        r["celdas"] += 1
        r["registros"] += sum(tipos.values())
        r["copiados"] += copiadas[host, dia, hora]
    (salida / "MANIFEST.json").write_text(json.dumps(dict(
        origen=ZIP.name, completo=not a.limite_bytes, bytes_leidos=leidos, segundos=round(time.time() - t0),
        corte=CORTE, apartado=APARTADO, registros=sum(cuenta.values()), copiados=sum(copiadas.values()),
        fallos=fallos, con_id=n_id, id_repetidos=rep_id, con_numero=n_con, contenido_repetido=rep_con,
        resumen=resumen, celdas=[dict(host=h, dia=d, hora=int(o), parte=parte(h, d), copiados=copiadas[h, d, o],
                                      tipos=dict(sorted(t.items()))) for (h, d, o), t in sorted(celdas.items())]),
        ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(dict(registros=sum(cuenta.values()), copiados=sum(copiadas.values()), fallos=fallos,
                          id_repetidos=rep_id, contenido_repetido=rep_con, resumen=resumen,
                          segundos=round(time.time() - t0)), ensure_ascii=False))


if __name__ == "__main__":
    main()
