"""Pasa ficheros crudos por el normalizador y el motor, y comprueba registro a registro que la regla
traducida da lo mismo que la original.

Deja en la carpeta de salida lo que lee el banco de campañas (detection/v3/lab.py). Las alertas van en
alerts.jsonl y las señales, en senales.jsonl. En evidencias.jsonl está lo que leen los patrones: las alertas y las
señales de las reglas con las que se validaron.
"""
from collections import Counter
import gzip
import hashlib
from itertools import batched, chain, compress
import json
import multiprocessing as mp
from pathlib import Path
import zipfile

from detection.v4.motor import Motor, Paso, Repetidas
from detection.v4.normalizar import normalizar
from pipeline.jobs.detect_job import build_alert
from pipeline.normalize.registry import UnmappedEvent

SIGMA = Path("data/sigma-7e5653f")   # La v2 sigue con data/sigma, de julio
DE_SIGMA = [SIGMA/"rules/windows", SIGMA/"rules-threat-hunting/windows", SIGMA/"rules-emerging-threats"]
PROPIAS = Path("detection/rules/windows")
CARPETAS = [*DE_SIGMA, PROPIAS]


def iniciar(carpetas, elegir):
    global traducidas, originales, guardar
    traducidas, originales, guardar = Motor(carpetas), Motor(carpetas, original=True), elegir


def abrir(fichero):
    if fichero.suffix == ".zip":   # Capturas atómicas: sus JSON en orden, sin líneas vacías
        with zipfile.ZipFile(fichero) as z:
            for nombre in sorted(n for n in z.namelist() if n.endswith(".json")):
                with z.open(nombre) as entrada:
                    yield from (linea for linea in entrada if linea.strip())
        return
    with gzip.open(fichero, "rb") if fichero.suffix == ".gz" else fichero.open("rb") as entrada:
        yield from entrada


def lineas(fuentes):
    """fuentes: [(fichero, dataset)]. El ordinal sigue entre los ficheros de un mismo dataset."""
    ordinal = Counter()
    for fichero, dataset in fuentes:
        for linea in abrir(Path(fichero)):
            ordinal[dataset] += 1
            yield str(fichero), dataset, ordinal[dataset], linea


def aviso(regla, casados, ocsf, dataset, huella):
    alerta = build_alert(regla, casados, ocsf, dataset, huella)
    alerta["tfg"]["detector"] = "sigma-v4"
    return alerta


def para_correlacion(ocsf):
    """Los eventos que leen P2 (conexiones de Sysmon) y P3 (bloques de PowerShell)."""
    if ocsf["class_uid"] == 1009:
        return ocsf.get("script", {}).get("script_content") is not None
    return ocsf["class_uid"] == 4001 and ocsf["tfg"]["source_event_id"] == 3


def tramo(registros):
    cuenta, eventos, alertas, origen, distintas = Counter(), [], [], [], []
    for fichero, dataset, n, linea in registros:
        cuenta["leídos", dataset] += 1
        try:   # Alguna captura trae bytes que no son UTF-8
            crudo = json.loads(linea.decode("utf-8", "replace"))
        except json.JSONDecodeError:
            cuenta["ilegibles", dataset] += 1
            continue
        referencia = {r.id for r, _ in originales.detectar_original(crudo)}
        try:
            ocsf = normalizar(crudo, dataset, n)
        except UnmappedEvent:
            ocsf, saltan = None, []
        else:
            saltan = traducidas.detectar(ocsf)
            cuenta["normalizados", dataset] += 1
        if (vistas := {r.id for r, _ in saltan}) != referencia:
            distintas.append((dataset, n, sorted(referencia - vistas), sorted(vistas - referencia)))
        if ocsf is None:
            continue
        texto = json.dumps(ocsf, ensure_ascii=False).encode()
        huella = hashlib.sha1(texto).hexdigest()
        if guardar(ocsf):
            cuenta["eventos", dataset] += 1
            eventos.append(texto)
        for regla, casados in saltan:
            alerta = aviso(regla, casados, ocsf, dataset, huella)
            alerta["detected_at"] = ocsf["time"]
            alertas.append((regla.grupo(ocsf), ocsf["time"], json.dumps(alerta, ensure_ascii=False).encode()))
            origen.append(dict(alert_id=alerta["alert_id"], rule_id=regla.id, dataset=dataset, fichero=fichero, linea=n,
                               senal=regla.senal, evidencia=regla.evidencia))
    return cuenta, eventos, alertas, origen, distintas


def lote(fuentes, salida, carpetas=CARPETAS, procesos=12, guardar=para_correlacion, por_tramo=256):
    salida = Path(salida)
    salida.mkdir(parents=True)
    iniciar(carpetas, guardar)   # Los procesos heredan las reglas ya compiladas
    motor = traducidas
    cuenta, distintas, repetidas, repetida, n = Counter(), [], Counter(), Repetidas(), Counter()
    with (mp.get_context("fork").Pool(procesos) as grupo,
          (salida/"events.jsonl").open("wb") as f_ev, (salida/"alerts.jsonl").open("wb") as f_al,
          (salida/"senales.jsonl").open("wb") as f_se, (salida/"evidencias.jsonl").open("wb") as f_pa, (salida/"origen.jsonl").open("w", encoding="utf-8") as f_or):
        for c, eventos, alertas, origen, dif in grupo.imap(tramo, batched(lineas(fuentes), por_tramo)):
            cuenta.update(c)
            distintas += dif
            # Los tramos llegan en orden: aquí, y no en cada proceso, se sabe si una alerta repite otra.
            salen = [not repetida(grupo, ms) for grupo, ms, _ in alertas]
            repetidas.update(motor.reglas[o["rule_id"]][0].summary["rule_title"] for (g, *_), o, sale in
                             zip(alertas, origen, salen) if not (sale or isinstance(g[1], Paso)))
            alertas, origen = [a for _, _, a in compress(alertas, salen)], list(compress(origen, salen))
            n.update(k for o in origen for k in ("senal", "evidencia") if o[k])
            n["alerta"] += sum(not o["senal"] for o in origen)
            f_ev.writelines(chain.from_iterable((e, b"\n") for e in eventos))
            for alerta, o in zip(alertas, origen):
                (f_se if o["senal"] else f_al).write(alerta+b"\n")
                if o["evidencia"]:
                    f_pa.write(alerta+b"\n")
            f_or.writelines(json.dumps(o, ensure_ascii=False)+"\n" for o in origen)
    de = {k: {d: v for (c, d), v in cuenta.items() if c == k} for k in ("eventos", "normalizados", "leídos", "ilegibles")}
    resumen = dict(version="v4", alerts=n["alerta"], senales=n["senal"], evidencias=n["evidencia"],
                   rules=sorted(motor.reglas),
                   rules_senal=sorted(u for u, (r, *_) in motor.reglas.items() if r.senal),
                   retiradas=motor.retiradas, repetidas=repetidas, counts=de.pop("eventos"), **de, distintas=distintas)
    (salida/"batch.json").write_text(json.dumps(resumen, ensure_ascii=False, indent=1)+"\n", encoding="utf-8")
    return resumen
