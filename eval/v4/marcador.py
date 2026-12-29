"""Compara un cambio con la v4 fijada: ataques, campañas, ruido y velocidad, en una sola orden.

  python -m eval.v4.marcador medir NOMBRE       mide el árbol de trabajo tal como está y lo deja en data/marcador/NOMBRE
      --apaga REGLA…      sin esas reglas, por su identificador o por su título
      --reglas RUTA…      con estas otras, ficheros o carpetas de Sigma
      --hueco N           sin las reglas que ven el ataque de prueba N
      --procesos N        20 si no se dice otra cosa
  python -m eval.v4.marcador fijar CARPETA      guarda como referencia lo que eval.v4.medir ha dejado en CARPETA
  python -m eval.v4.marcador huecos             busca los ataques de prueba: eval/resultados/v4/huecos.json

Solo se mide lo que cambia. Una regla no depende de las demás: la que se apaga se quita de lo ya medido, y la nueva o la
cambiada se pasa ella sola por las capturas y por la actividad normal. Las campañas se rehacen en las capturas donde cambia
alguna evidencia. Si cambia el motor, se mide todo otra vez.
"""
import argparse
from collections import Counter, defaultdict
from contextlib import contextmanager
import gzip
import hashlib
from itertools import islice
import json
import multiprocessing as mp
import os
from pathlib import Path
import re
import shutil
import statistics
import subprocess as sp
import sys
import tempfile
import time

import numpy as np

from detection.v3.lab import broker, read, send, sql as lanzar
from detection.v4.correlacion import PASOS, sql
from detection.v4.lote import abrir, CARPETAS, lote, para_correlacion
from detection.v4.motor import Motor
from detection.v4.normalizar import normalizar
from detection.v4.registro import clave, de_sysmon, plano
from eval.v4 import medir
from eval.v4.medir import leer
from pipeline.normalize.registry import UnmappedEvent

ETIQUETA = "v4.0"
CASA = Path("data/marcador")
REF, FICHA = CASA/ETIQUETA, medir.SALIDA/"referencia.json"
HUECOS = medir.SALIDA/"huecos.json"
AVISOS = ("alerts.jsonl", "senales.jsonl", "evidencias.jsonl", "origen.jsonl")
RUIDOS = ("ruido", "dedale")
# De esto depende lo que ven las reglas y los patrones. El resto de la v4 es el servicio, o ya va en la huella de cada regla.
CODIGO = ("detection/evaluator.py", "detection/loader.py", *(f"detection/v4/{f}" for f in (
              "campos.yml", "correlacion.py", "lote.py", "motor.py", "normalizar.py", "orden.py", "registro.py", "tabla.py", "winlogbeat.py")),
          "eval/v4/medir.py", "infra/flink/jobs/v2/*.sql", "pipeline/jobs/detect_job.py", "pipeline/normalize/*.py")
SOBRA = "unmapped", "message"   # Los patrones no lo leen y es casi todo lo que ocupa un evento
SYSMON, SEGURIDAD = "microsoft-windows-sysmon/operational", "security"
NACE = {(SYSMON, 1): "ProcessId", (SEGURIDAD, 4688): "NewProcessId"}
DE_POWERSHELL = "microsoft-windows-powershell/operational", "powershellcore/operational"
# Saltan porque se prepara o se limpia el laboratorio, no por el ataque de la captura.
DE_LIMPIEZA = re.compile(r"Eventlog Cleared|Event ?log Clearing|Shredding|Password Policy Enumerated", re.I)
PREFIJO = re.compile(r"_filt_[a-z]+_")   # Al aplicar un filtro, la biblioteca de Sigma le pone un nombre al azar
MUESTRA = 10_000


def escribir(fichero, datos):
    fichero.write_text(json.dumps(datos, ensure_ascii=False, indent=1)+"\n", encoding="utf-8")


def cargar(fichero):
    return json.loads(fichero.read_text(encoding="utf-8"))


def sha(fichero):
    with open(fichero, "rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


# Qué cambia ----------------------------------------------------------------------------------------------------

def codigo():
    return {f.as_posix(): sha(f) for patron in CODIGO for f in sorted(Path().glob(patron)) if "test_" not in f.name}


def huellas(motor):
    """Todo lo que hace que una regla salte y se clasifique como lo hace, con sus filtros y los pasos de su secuencia."""
    partes = defaultdict(list)
    for reglas in motor.por_fuente.values():
        for r in reglas:
            partes[r.id].append(PREFIJO.sub("_filt_", json.dumps(
                [r.fuente, r.sigma.detection.to_dict(), r.paso, r.comun, r.agrupar, r.senal, r.evidencia, r.summary], sort_keys=True, default=str)))
    return {uid: hashlib.sha1("\n".join(sorted(p)).encode()).hexdigest() for uid, p in partes.items()}


def cambios(antes, ahora, apagadas, mismo_motor):
    """(reglas que se quitan de lo medido, reglas que hay que medir)."""
    if not mismo_motor:
        return set(antes), ahora.keys() - apagadas
    return ({u for u, h in antes.items() if ahora.get(u) != h} | apagadas & antes.keys(),
            {u for u, h in ahora.items() if antes.get(u) != h} - apagadas)


def por_nombre(pedidas, titulos):
    """Identificadores de unas reglas que se piden por identificador o por título."""
    ids = defaultdict(set)
    for uid, titulo in titulos.items():
        ids[uid].add(uid)
        ids[titulo].add(uid)
    if faltan := [p for p in pedidas if p not in ids]:
        raise SystemExit(f"No están en la v4: {', '.join(faltan)}")
    return set().union(*(ids[p] for p in pedidas))


# Campañas ------------------------------------------------------------------------------------------------------

def eventos_de(carpeta, captura):
    fichero = carpeta/f"{captura}.jsonl.gz"
    return gzip.decompress(fichero.read_bytes()) if fichero.exists() else b""


def guardar_eventos(origen, carpeta):
    """Lo que leen P2 y P3, en un fichero por captura."""
    carpeta.mkdir()
    abiertos = {}
    with origen.open("rb") as f:
        for linea in f:
            evento = json.loads(linea)
            captura = evento["tfg"]["dataset_id"]
            if captura not in abiertos:
                abiertos[captura] = gzip.GzipFile(carpeta/f"{captura}.jsonl.gz", "wb", 5, mtime=0)
            abiertos[captura].write(json.dumps({k: v for k, v in evento.items() if k not in SOBRA}, ensure_ascii=False).encode()+b"\n")
    for f in abiertos.values():
        f.close()


def correlacionar(carpeta, capturas, eventos, puerto=49251):
    """P1, P2 y P3 como en el servicio de la v4, en un Flink efímero y solo con esas capturas."""
    trabajo = carpeta/"correlacion"
    trabajo.mkdir()
    cuenta, evidencias = {}, 0
    with (trabajo/"eventos.jsonl").open("wb") as f:
        for c in sorted(capturas):
            f.write(datos := eventos_de(eventos, c))
            cuenta[c] = datos.count(b"\n")
    with (trabajo/"alerts.jsonl").open("w", encoding="utf-8") as f:
        for a in leer(carpeta/"evidencias.jsonl"):
            if a["tfg"]["dataset_id"] in capturas:
                f.write(json.dumps(a, ensure_ascii=False)+"\n")
                evidencias += 1
    with broker(trabajo/"flink", puerto) as (dc, equipo):
        send(equipo, [trabajo/"eventos.jsonl"], trabajo, dict(counts=cuenta, alerts=evidencias))
        for paso in PASOS:
            lanzar(dc, trabajo/"flink", paso, *sql(paso, temas=False))
        docs = read(equipo, "v4")[1]
    (trabajo/"eventos.jsonl").unlink()
    alertas = {a["alert_id"] for a in leer(carpeta/"alerts.jsonl")}
    return [d for d in docs if any(e["uid"] in alertas for e in d["finding_info"]["related_events"])]   # Una hecha solo de señales no se abre


# Procesos ------------------------------------------------------------------------------------------------------

def numero(valor):
    try:
        return int(str(valor), 0) or None
    except ValueError:
        return None


def quien(crudo, tipo):
    """(número, GUID) del proceso que cuenta el registro. El GUID es de Sysmon y no se reutiliza; el número, sí."""
    guid = str(crudo.get("ProcessGuid") or crudo.get("SourceProcessGUID") or crudo.get("SourceProcessGuid") or "").lower()
    pid = numero(crudo.get(NACE.get(tipo, "ProcessId")) or crudo.get("SourceProcessId")
                 or (crudo.get("ExecutionProcessID") if tipo[0] in DE_POWERSHELL else None))
    if pid is None and tipo[0] == SYSMON:   # Alguna captura solo lo deja en el mensaje
        pid = numero(de_sysmon(crudo.get("Message")).get("ProcessId"))
    return pid, guid if guid.strip("{}0-") else ""


def procesos(ficheros):
    """El proceso de cada registro de una captura, numerados desde el 1. Un 0 es que el registro no lo dice.

    Windows reutiliza los números: cada arranque es otro proceso, salvo que Sysmon y Security cuenten el mismo."""
    salen, vivos, total = [0], {}, 0
    for fichero in ficheros:
        for linea in abrir(Path(fichero)):
            try:
                crudo = plano(json.loads(linea.decode("utf-8", "replace")))
            except json.JSONDecodeError:
                salen.append(0)
                continue
            tipo, equipo = clave(crudo) or ("", 0), str(crudo.get("Hostname") or "").lower()
            pid, guid = quien(crudo, tipo)
            if pid is None and not guid:
                salen.append(0)
                continue
            suyo = vivos.get((equipo, guid)) if guid else None
            if suyo is None:
                suyo = vivos.get((equipo, pid))
                if (suyo is None or guid and suyo["guid"]
                        or tipo in NACE and (tipo in suyo["contado"] or not suyo["contado"])):
                    total += 1
                    suyo = dict(n=total, guid="", contado=set())
                    if pid is not None:
                        vivos[equipo, pid] = suyo
                if guid:
                    suyo["guid"] = guid
                    vivos[equipo, guid] = suyo
            if tipo in NACE:
                suyo["contado"].add(tipo)
            salen.append(suyo["n"])
    return salen


def de_ataque():
    """{captura: ficheros} de las que traen un ataque."""
    salen, normales = defaultdict(list), {d for d, origen in medir.fichas().items() if origen.startswith("fa")}
    for fichero, captura in medir.capturas():
        if captura not in normales:
            salen[captura].append(str(fichero))
    return dict(salen)


# Ataques de prueba ---------------------------------------------------------------------------------------------

def por_registro(origen):
    """{(captura, línea): reglas que avisan ahí}."""
    salen = defaultdict(set)
    for o in origen:
        if not o["senal"]:
            salen[o["dataset"], o["linea"]].add(o["rule_id"])
    return salen


def buscar_huecos(alertas, reglas_en, de_quien, propias):
    """Reglas que saltan en dos o más ataques. Al apagarlas queda un hueco, y se mira si algo nuevo lo cubre en cada captura.

    Las que saltan en las mismas capturas son un solo hueco. No cuentan aquellos en los que bastaría con copiar los campos de
    un ataque para ver los demás. Con ellas se apagan las otras reglas que avisan en los mismos registros."""
    huellas_, titulos, tipos = defaultdict(lambda: defaultdict(set)), {}, defaultdict(Counter)
    for a in alertas:
        captura, uid = a["tfg"]["dataset_id"], a["rule_id"]
        if captura in de_quien and not DE_LIMPIEZA.search(a["rule_title"]):
            titulos[uid] = a["rule_title"]
            huellas_[uid][captura].add(json.dumps({k: str(v).lower() for k, v in a["matched_fields"].items()}, sort_keys=True))
            tipos[uid][f"{a['source_event']['channel']} {a['source_event']['event_id']}"] += 1
    grupos = defaultdict(list)
    for uid, vistas in huellas_.items():
        if len(vistas) > 1:
            grupos[tuple(sorted(vistas))].append(uid)
    registros, reglas_de = defaultdict(lambda: defaultdict(set)), defaultdict(set)
    for (captura, linea), ids in reglas_en.items():
        reglas_de[captura] |= ids
        for uid in ids:
            registros[uid][captura].add(linea)
    por_proceso = defaultdict(set)
    for (captura, linea), ids in reglas_en.items():
        if captura in de_quien and (p := int(de_quien[captura][linea])):
            por_proceso[captura, p] |= ids
    salen = []
    for capturas, ids in sorted(grupos.items(), key=lambda g: (-len(g[0]), g[0])):
        copiando = [sum(bool(v[a] & v[b]) for a in v for b in v if a != b)/(len(v)*(len(v)-1)) for v in (huellas_[u] for u in ids)]
        if (copia := sum(copiando)/len(ids)) == 1:
            continue
        ataque = {c: sorted(set().union(*(registros[u][c] for u in ids))) for c in capturas}
        ademas = set().union(*(reglas_en[c, n] for c in capturas for n in ataque[c]))
        queda = {}
        for c in capturas:
            suyos = {int(de_quien[c][n]) for n in ataque[c]}-{0}
            queda[c] = ("mismo proceso" if any(por_proceso[c, p]-ademas for p in suyos) else "nada" if not reglas_de[c]-ademas
                        else "otro proceso" if suyos else "sin proceso")   # Sin él no se sabe si lo demás que avisa tiene que ver
        salen.append(dict(
            hueco=len(salen)+1, reglas={u: titulos[u] for u in sorted(ids)}, ademas=sorted(ademas-set(ids)),
            tipo=sum((tipos[u] for u in ids), Counter()).most_common(1)[0][0], copiando=round(copia, 3),
            propias="todas" if propias.issuperset(ids) else "alguna" if propias & set(ids) else "ninguna", capturas=queda))
    return salen


def examen(huecos, avisos, reglas_en, de_quien):
    """De los ataques de prueba que el motor deja de ver, cuántos señala un candidato: en el mismo registro o en otro del
    mismo proceso. `avisos` son {(captura, línea): quién avisa}. Lo que avisa una regla apagada en ese hueco no cuenta."""
    señalados = defaultdict(set)
    for (captura, linea), quienes in avisos.items():
        if captura in de_quien and (p := int(de_quien[captura][linea])):
            señalados[captura, p] |= set(quienes)
    registros = defaultdict(lambda: defaultdict(set))
    for (captura, linea), ids in reglas_en.items():
        for uid in ids:
            registros[uid][captura].add(linea)
    salen = []
    for h in huecos:
        fuera, vistos, casos = h["reglas"].keys() | set(h["ademas"]), [], [c for c, queda in h["capturas"].items() if queda != "mismo proceso"]
        for c in casos:
            ataque = set().union(*(registros[u][c] for u in h["reglas"]))
            if any(set(avisos.get((c, n), ()))-fuera for n in ataque) \
                    or any(señalados[c, p]-fuera for p in {int(de_quien[c][n]) for n in ataque}-{0}):
                vistos.append(c)
        salen.append(dict(hueco=h["hueco"], casos=len(casos), vistos=vistos))
    return salen


# Velocidad -----------------------------------------------------------------------------------------------------

def muestra():
    hora = sorted((medir.COMISET/"ajuste").rglob("*.jsonl.gz"), key=lambda f: f.stat().st_size)[-20]
    yield from islice(medir.de_comiset(hora), MUESTRA)
    with open(medir.CORPUS[medir.APT29["1"]], "rb") as f:
        yield from map(json.loads, islice(f, MUESTRA))


def pasadas():
    """Una pasada por la muestra cada vez que llega una línea. Se lanza con las rutas de las reglas por la entrada."""
    motor, registros = Motor(json.loads(sys.stdin.readline())), list(muestra())
    print("listo", flush=True)
    for _ in sys.stdin:
        motor.vistos.clear()
        inicio = time.perf_counter()
        for n, crudo in enumerate(registros):
            try:
                motor.detectar(normalizar(crudo, "ritmo", n))
            except UnmappedEvent:
                pass
        print(len(registros)/(time.perf_counter()-inicio), flush=True)


@contextmanager
def la_fijada():
    """El código de la referencia, sacado de su etiqueta."""
    with tempfile.TemporaryDirectory() as t:
        with sp.Popen(["git", "archive", ETIQUETA, ".", ":(exclude)frontend", ":(exclude)docs"], stdout=sp.PIPE) as p:
            sp.run(["tar", "-x", "-C", t], stdin=p.stdout, check=True)
        if p.returncode:
            raise SystemExit(f"Falta la etiqueta {ETIQUETA}")
        Path(t, "data").symlink_to(Path("data").resolve())
        yield Path(t)


def velocidad(ficheros, turnos=5):
    """Registros por segundo de la v4 fijada y del candidato, por turnos y sobre los mismos registros."""
    with la_fijada() as fijada:
        casos = dict(v4=(fijada, [str(c) for c in CARPETAS]), candidata=(Path(), ficheros))
        lanzados, ritmos = {}, defaultdict(list)
        try:
            for nombre, (donde, reglas) in casos.items():
                p = lanzados[nombre] = sp.Popen([sys.executable, "-m", "eval.v4.marcador", "pasadas"], cwd=donde, stdin=sp.PIPE, stdout=sp.PIPE,
                                                text=True, env={**os.environ, "PYTHONPATH": "."})
                print(json.dumps(reglas), file=p.stdin, flush=True)
            for p in lanzados.values():
                if p.stdout.readline() != "listo\n":
                    raise RuntimeError("No arranca la prueba de velocidad")
            for _ in range(turnos):
                for nombre, p in lanzados.items():
                    print(file=p.stdin, flush=True)
                    ritmos[nombre].append(float(p.stdout.readline()))
        finally:
            for p in lanzados.values():
                p.stdin.close()
                p.wait(30)
    medianas = {n: round(statistics.median(v)) for n, v in ritmos.items()}
    return dict(**medianas, veces=round(statistics.median(c/v for v, c in zip(ritmos["v4"], ritmos["candidata"])), 3))


# La referencia -------------------------------------------------------------------------------------------------

def fijar(carpeta, cuantos):
    REF.mkdir(parents=True)
    for nombre in (*AVISOS, "batch.json", *(f"{r}.json" for r in RUIDOS)):
        shutil.copyfile(carpeta/nombre, REF/nombre)
    guardar_eventos(carpeta/"events.jsonl", REF/"eventos")
    ataques = de_ataque()
    with mp.get_context("fork").Pool(cuantos) as grupo:
        orden = sorted(ataques, key=lambda c: -sum(Path(f).stat().st_size for f in ataques[c]))
        np.savez_compressed(REF/"procesos.npz", **dict(zip(orden, (np.array(p, np.int32) for p in grupo.imap(procesos, (ataques[c] for c in orden))))))
    verdad, antes = medir.de_la_v2()
    escribir(REF/"v2.json", dict(verdad={d: sorted(p) for d, p in verdad.items()},
                                 campanas=[(*c[:4], [{k: a[k] for k in ("device", "time", "source_event", "rule_id")} for a in c[4]]) for c in antes]))
    motor = Motor(CARPETAS)
    escribir(REF/"reglas.json", {u: dict(huella=h, titulo=motor.reglas[u][0].summary["rule_title"]) for u, h in huellas(motor).items()})
    docs = correlacionar(REF, cargar(REF/"batch.json")["leídos"].keys(), REF/"eventos")
    escribir_campanas(REF, docs)
    shutil.rmtree(REF/"correlacion")
    escribir(FICHA, dict(etiqueta=ETIQUETA, medidas=resumir(REF, motor), codigo=codigo(),
                         ficheros={f.relative_to(REF).as_posix(): sha(f) for f in sorted(REF.rglob("*")) if f.is_file()}))


def comprobar():
    """Lo guardado es lo que se fijó."""
    ficha = cargar(FICHA)
    if malos := [n for n, h in ficha["ficheros"].items() if not (REF/n).exists() or sha(REF/n) != h]:
        raise SystemExit(f"La referencia no es la que se fijó: {', '.join(malos[:5])}")
    return ficha


def escribir_campanas(carpeta, docs):
    with (carpeta/"campaigns.jsonl").open("w", encoding="utf-8") as f:
        f.writelines(json.dumps(d, ensure_ascii=False)+"\n" for d in sorted(docs, key=lambda d: d["finding_info"]["uid"]))


# Medir ---------------------------------------------------------------------------------------------------------

def juntar(carpeta, nuevas, quitar, poner):
    """Lo ya medido sin las reglas que se van y con las que se han medido aparte. Devuelve las capturas cuya evidencia cambia."""
    cambian = set()
    for nombre in AVISOS:
        with (carpeta/nombre).open("w", encoding="utf-8") as f:
            for origen, vale in ((REF, lambda u: u not in quitar), (nuevas, poner.__contains__)):
                for a in leer(origen/nombre) if (origen/nombre).exists() else ():
                    if vale(a["rule_id"]):
                        f.write(json.dumps(a, ensure_ascii=False)+"\n")
                    if nombre == "evidencias.jsonl" and (origen is nuevas) == vale(a["rule_id"]):
                        cambian.add(a["tfg"]["dataset_id"])
    return cambian


def resumir(carpeta, motor):
    v2 = cargar(REF/"v2.json")
    filas = medir.campanas(carpeta, (v2["verdad"], v2["campanas"]))
    medir.escribir(carpeta/"campanas.csv", filas)
    ruido = {r: medir.clasificar(cargar(carpeta/f"{r}.json"), motor) for r in RUIDOS}
    vistas = {a["tfg"]["dataset_id"] for a in leer(carpeta/"alerts.jsonl") if not DE_LIMPIEZA.search(a["rule_title"])}
    ataques = np.load(REF/"procesos.npz").files
    normales = {d for d, origen in medir.fichas().items() if origen.startswith("fa_benigno")} | {medir.LINEA_BASE}
    return dict(acciones=medir.acciones(carpeta), capturas=dict(total=len(ataques), con_alerta=len(vistas & set(ataques))),
                campanas=dict(correctas=sum(f["estado"] == "se mantiene" and f["etiqueta"] == "V" for f in filas),
                              perdidas=[f["v2"] for f in filas if f["estado"] == "desaparece" and f["etiqueta"] == "V"],
                              nuevas=sum(f["estado"] == "nueva" for f in filas),
                              en_lo_normal=sum(f["estado"] != "desaparece" and f["dataset"] in normales for f in filas)),
                ruido={r: dict(por_hora=v["por_hora"], reglas=v["reglas"],
                               pasan=sorted(t for t, n in v["reglas"].items() if n > medir.LIMITE*v["horas_de_equipo"])) for r, v in ruido.items()})


def medir_candidata(nombre, pedidas, rutas, hueco, cuantos, ritmo=True):
    if (carpeta := CASA/nombre).exists():
        raise SystemExit(f"{carpeta} ya existe. Elige otro nombre")
    ficha, reglas = comprobar(), cargar(REF/"reglas.json")
    antes, huecos = {u: r["huella"] for u, r in reglas.items()}, cargar(HUECOS)
    apagadas = por_nombre(pedidas, {u: r["titulo"] for u, r in reglas.items()}) if pedidas else set()
    if hueco:
        apagadas |= huecos[hueco-1]["reglas"].keys() | set(huecos[hueco-1]["ademas"])
    if repetidas := Motor(rutas).reglas.keys() & antes.keys():
        raise SystemExit(f"Ya están en la v4: {', '.join(sorted(repetidas))}. Para cambiar una regla, edita su fichero")
    motor, mismo = Motor([*CARPETAS, *rutas]), codigo() == ficha["codigo"]
    quitar, poner = cambios(antes, huellas(motor), apagadas, mismo)
    print(f"{len(quitar)} reglas fuera y {len(poner)} por medir"+("" if mismo else ". Ha cambiado el motor: se mide todo"), flush=True)
    ficheros = {u: sorted({r.fichero for rs in motor.por_fuente.values() for r in rs if r.id == u}) for u in poner} if len(poner) < 100 else None
    de_las_nuevas = sorted(set().union(*map(set, ficheros.values()))) if ficheros is not None else [*CARPETAS, *rutas]
    if ritmo:   # Lo primero: si algo falla, que sea antes de medir lo largo
        ritmos = velocidad(sorted({r.fichero for rs in motor.por_fuente.values() for r in rs if r.id not in apagadas}))
    nuevas = carpeta/"nuevas"
    carpeta.mkdir()
    eventos = REF/"eventos"
    if poner:
        lote(medir.capturas(), nuevas, de_las_nuevas, cuantos, para_correlacion if not mismo else lambda _: False)
        if not mismo:
            eventos = carpeta/"eventos"
            guardar_eventos(nuevas/"events.jsonl", eventos)
        (nuevas/"events.jsonl").unlink()
    cambian = juntar(carpeta, nuevas, quitar, poner)
    if not mismo:
        cambian = set(cargar(REF/"batch.json")["leídos"])
    docs = [d for d in leer(REF/"campaigns.jsonl") if d["tfg"]["dataset_id"] not in cambian]
    print(f"campañas: se rehacen en {len(cambian)} capturas", flush=True)
    escribir_campanas(carpeta, docs+(correlacionar(carpeta, cambian, eventos) if cambian else []))
    shutil.copyfile((REF if mismo else nuevas)/"batch.json", carpeta/"batch.json")
    for r in RUIDOS:
        junta, vacia = cargar(REF/f"{r}.json"), dict(por_id={}, del_guion={})
        suya = medir.ruido(r, de_las_nuevas, cuantos) if poner else vacia
        for k in vacia:
            junta[k] = {u: n for u, n in junta[k].items() if u not in quitar} | {u: n for u, n in suya[k].items() if u in poner}
        escribir(carpeta/f"{r}.json", junta)
    datos = resumir(carpeta, motor)
    if poner:
        de_quien = np.load(REF/"procesos.npz")
        de_quien = {c: de_quien[c] for c in de_quien.files}
        avisos = {k: ids & poner for k, ids in por_registro(leer(carpeta/"origen.jsonl")).items() if ids & poner}
        datos["huecos"] = examen(huecos if not hueco else huecos[hueco-1:hueco], avisos, por_registro(leer(REF/"origen.jsonl")), de_quien)
    if ritmo:
        datos["velocidad"] = ritmos
    escribir(carpeta/"resumen.json", dict(quitadas=sorted(quitar) if mismo else [], medidas=sorted(poner) if mismo else [],
                                          mismo_motor=mismo, **datos))
    return ficha["medidas"], datos


def tabla(v4, datos):
    """Las medidas del candidato junto a las de la v4 y la v2."""
    v2 = cargar(medir.SALIDA/"e1.0.json")["ruido_v2"]["por_hora"]
    filas = [("Acciones de APT29 con alerta, de 51", datos["acciones"]["v2"], *(m["acciones"]["v4"] for m in (v4, datos))),
             ("Con alerta o señal", "", *(m["acciones"]["con_senales"] for m in (v4, datos))),
             (f"Capturas de ataque con alguna alerta, de {v4['capturas']['total']}", "", *(m["capturas"]["con_alerta"] for m in (v4, datos))),
             ("Campañas correctas de la v2 que siguen", 53, *(m["campanas"]["correctas"] for m in (v4, datos))),
             ("Campañas que no estaban en la v2", "", *(m["campanas"]["nuevas"] for m in (v4, datos))),
             ("Campañas en actividad normal", "", *(m["campanas"]["en_lo_normal"] for m in (v4, datos))),
             ("Alertas por equipo y hora, COMISET", v2, *(m["ruido"]["ruido"]["por_hora"] for m in (v4, datos))),
             ("Alertas por equipo y hora, DEDALE", "", *(m["ruido"]["dedale"]["por_hora"] for m in (v4, datos)))]
    if "velocidad" in datos:
        filas.append(("Registros por segundo, un proceso", "", datos["velocidad"]["v4"], datos["velocidad"]["candidata"]))
    if "huecos" in datos:
        filas.append((f"Ataques de prueba que recupera, de {sum(h['casos'] for h in datos['huecos'])}", "", 0, sum(len(h["vistos"]) for h in datos["huecos"])))
    lineas = ["| | v2 | v4 | Candidata |", "|---|---:|---:|---:|"]+["| "+" | ".join(f"{c:g}" if isinstance(c, float) else str(c) for c in f).replace(".", ",")+" |" for f in filas]
    return "\n".join(lineas+["", *(f"- {p}" for p in pegas(v4, datos) or ["No empeora nada de lo que se mide aquí."])])


def pegas(v4, datos):
    """Lo que empeora respecto a la v4. Que gane en la reserva se mira en E7."""
    salen, (a, b) = [], (m["acciones"] for m in (v4, datos))
    if dejan := a["nuevas"].keys()-b["nuevas"].keys() | set(b["perdidas"])-set(a["perdidas"]):
        salen.append(f"Acciones de APT29 que dejan de alertar: {', '.join(sorted(dejan))}")
    if perdidas := set(datos["campanas"]["perdidas"])-set(v4["campanas"]["perdidas"]):
        salen.append(f"Campañas correctas que se pierden: {len(perdidas)}")
    if datos["campanas"]["en_lo_normal"] > v4["campanas"]["en_lo_normal"]:
        salen.append("Abre campañas en actividad normal")
    for r, donde in zip(RUIDOS, ("COMISET", "DEDALE")):
        salen += [f"Hace ruido en {donde}: {t}" for t in datos["ruido"][r]["pasan"] if t not in v4["ruido"][r]["pasan"]]
    if datos.get("velocidad", {}).get("veces", 1) < .9:
        salen.append(f"Va {1/datos['velocidad']['veces']:.1f} veces más despacio".replace(".", ","))
    return salen


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ordenes = p.add_subparsers(dest="orden", required=True)
    for nombre in ("fijar", "medir", "huecos", "pasadas"):
        q = ordenes.add_parser(nombre)
        q.add_argument("--procesos", type=int, default=20)
        if nombre in ("fijar", "medir"):
            q.add_argument("que")
        if nombre == "medir":
            q.add_argument("--apaga", nargs="+", default=[])
            q.add_argument("--reglas", nargs="+", type=Path, default=[])
            q.add_argument("--hueco", type=int)
            q.add_argument("--sin-velocidad", action="store_true")
    a = p.parse_args()
    if a.orden == "pasadas":
        pasadas()
    elif a.orden == "fijar":
        fijar(Path(a.que), a.procesos)
    elif a.orden == "huecos":
        comprobar()
        de_quien = np.load(REF/"procesos.npz")
        huecos = buscar_huecos(leer(REF/"alerts.jsonl"), por_registro(leer(REF/"origen.jsonl")), {c: de_quien[c] for c in de_quien.files},
                               set(Motor([medir.PROPIAS]).reglas))
        escribir(HUECOS, huecos)
        print(len(huecos), "huecos;", dict(Counter(q for h in huecos for q in h["capturas"].values())))
    else:
        print(tabla(*medir_candidata(a.que, a.apaga, a.reglas, a.hueco, a.procesos, not a.sin_velocidad)))


if __name__ == "__main__":
    main()
