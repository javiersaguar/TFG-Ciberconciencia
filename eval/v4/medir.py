"""Medida del candidato v4 contra la v2: reglas que pueden saltar, acciones de APT29, campañas, ruido y
qué hace cada regla propia.

  python -m eval.v4.medir banco CARPETA        todas las capturas con ficha, original y traducida (unos 6 min)
  python -m eval.v4.medir correlacion CARPETA  P1, P2 y P3 de la v2 en un Flink efímero (unos 4 min)
  python -m eval.v4.medir ruido CARPETA        COMISET, parte de ajuste (unos 3 min)
  python -m eval.v4.medir dedale CARPETA       DEDALE, 20 horas de las semanas normales (unos 40 min)
  python -m eval.v4.medir dedale CARPETA OTRA  solo las reglas propias; las demás se copian de lo medido en OTRA (unos 10 min)
  python -m eval.v4.medir senales CARPETA      reglas que avisan y no pasan la vara (segundos)
  python -m eval.v4.medir ruido-v2 CARPETA     lo mismo con la v2 (unos 10 min)
  python -m eval.v4.medir reglas CARPETA       reglas de la v2 que no pueden saltar (segundos)
  python -m eval.v4.medir resumen CARPETA PASO escribe eval/resultados/v4/PASO.json, PASO-campanas.csv y PASO-propias.csv

La v2 se lee de ClickHouse y no se toca. No se abren la parte de comprobación de COMISET, las semanas de ataque de
DEDALE ni la reserva.
"""
import bz2
from collections import Counter, defaultdict
import csv
import gzip
from itertools import batched, islice
import json
import multiprocessing as mp
from pathlib import Path
import re
import sys
import zipfile

from sigma.conditions import ConditionValueExpression

from detection.evaluator import compile_rules, evaluate_all, get_field
from detection.loader import load_rules
from detection.v4 import testigos
from detection.v4.lote import CARPETAS, PROPIAS, lote
from detection.v4.motor import hojas, Motor, Repetidas, Vista
from detection.v4.normalizar import normalizar
from detection.v4.registro import campos, clave, plano
from detection.v4.winlogbeat import aplanar
from eval.run_evaluation import Sources, population, read_version
from eval.substeps import connect
from pipeline.jobs.detect_job import DEFAULT_RULE_DIRS
from pipeline.normalize import fa_registry
from pipeline.load_atomics import ATOMIC_BASE, load_metadata_index, summarize
from pipeline.normalize.registry import UnmappedEvent, normalize

APT29 = {"1": "SDWIN-200501225525", "2": "SDWIN-200502035409"}
CORPUS = {APT29["1"]: "data/samples/apt29/apt29_evals_day1_manual_2020-05-01225525.json",
          APT29["2"]: "data/samples/apt29/day2/apt29_evals_day2_manual_2020-05-02035409.json",
          "SDWIN-201018195009": "data/samples/psh_lsass_memory_dump_comsvcs_2020-10-18T19500924.json"}
LSASS = Path("data/Security-Datasets/datasets/compound")
COMISET = Path("data/external/comiset/real-completo")
DEDALE = Path("data/external/dedale/daily_winlogbeat.zip")
# Días laborables de las semanas 1 y 2, sin ataque, a las 11 y a las 15 UTC. Del 13 en adelante no se abre.
HORAS_DEDALE = re.compile(r"D(1|2|3|4|5|8|9|10|11|12)_H(11|15)_")
SIMULADOR = "C:\\Python37\\"   # El guion que hace de usuario. Lo que lanza él se cuenta aparte
CORTE = "20220708"   # Las fechas posteriores son la parte de comprobación
SALIDA = Path("eval/resultados/v4")
DE_LA_V2 = [Path("data/sigma/rules/windows", c) for c in DEFAULT_RULE_DIRS]
LINEA_BASE = "VM-TFGCIBER-20260730-base"
TIPO = re.compile(rb'"event_id"\s*:\s*"?(\d+)')   # El tipo de un registro de DEDALE, sin abrirlo entero
LIMITE = .01   # Alertas de una regla por equipo y hora. Está en docs/v4-registros.md


def fichas():
    with open("detection/evaluation/verdad_datasets.csv", encoding="utf-8") as f:
        return {r["dataset_id"]: r["origen"] for r in csv.DictReader(f)}


def capturas():
    """[(fichero, dataset)] de desarrollo, y las horas normales de COMISET anteriores al corte."""
    origen = fichas()
    salen = [(ruta, d) for d, ruta in CORPUS.items()]
    salen += [(next((LSASS/d).glob("*.json")), d) for d in sorted(origen) if d.startswith("LSASS_")]
    indice = load_metadata_index()
    for z in sorted(ATOMIC_BASE.rglob("*.zip")):
        d = summarize(indice.get(z.name))["id"] or f"ATOMIC-{z.stem[:40]}"
        if "host" in z.parts and origen.get(d) == "atomico":
            salen.append((z, d))
    for carpeta in ("20261108-vm-lab-ready", "20261107-comiset-lab-ready", "20261107-comiset-v2-ready"):
        for f in sorted(Path("data/fa", carpeta).glob("*.jsonl")):
            if f.stem in origen and (carpeta != "20261107-comiset-v2-ready" or f.stem.split("-")[-2] < CORTE):
                salen.append((f, f.stem))
    return salen


def leer(ruta):
    with ruta.open(encoding="utf-8") as f:
        yield from map(json.loads, f)


# Acciones de APT29 --------------------------------------------------------------------------------------------

def acciones(carpeta):
    """Medida estricta: salta una alerta en el registro que prueba la acción. Las señales se cuentan aparte."""
    with open("eval/resultados/subpasos.csv", encoding="utf-8") as f:
        pasos = {r["step"]: r for r in csv.DictReader(f) if r["confirmed"] == "1"}
    prueba = json.loads(Path("data/f7/originals.json").read_text())["events"]
    titulos, por_linea = {}, defaultdict(set)
    for fichero in ("alerts.jsonl", "senales.jsonl"):
        for a in leer(carpeta/fichero):
            titulos[a["rule_id"]] = f"{a['rule_title']} ({a['rule_level']})"
    for o in leer(carpeta/"origen.jsonl"):
        por_linea[o["senal"], o["dataset"], o["linea"]].add(o["rule_id"])

    def vistas(senal):
        reglas = {s: set().union(*(por_linea[senal, APT29[p["day"]], e["line"]] for e in prueba[s])) for s, p in pasos.items()}
        return {s: sorted(titulos[u] for u in r) for s, r in reglas.items() if r}
    ahora, senales = vistas(False), vistas(True)
    antes = {s for s, p in pasos.items() if p["alert"] == "1"}
    return dict(total=len(pasos), v2=len(antes), v4=len(ahora), con_senales=len(ahora.keys() | senales.keys()),
                perdidas=sorted(antes-ahora.keys()), nuevas={s: ahora[s] for s in ahora if s not in antes},
                solo_senal={s: senales[s] for s in senales if s not in ahora})


# Campañas ------------------------------------------------------------------------------------------------------

def correlacion(carpeta):
    """P1, P2 y P3 de la v2 leen las evidencias. Una campaña hecha solo de señales no se abre."""
    from detection.v3.lab import correlate
    banco, trabajo = json.loads((carpeta/"batch.json").read_text()), carpeta/"correlacion"
    trabajo.mkdir()
    (trabajo/"alerts.jsonl").symlink_to((carpeta/"evidencias.jsonl").resolve())
    (trabajo/"batch.json").write_text(json.dumps({**banco, "alerts": banco["evidencias"]}))
    (trabajo/"p4.jsonl").touch()   # Vacío: P4 es de la v3
    correlate([carpeta/"events.jsonl"], trabajo, 49251)
    alertas = {a["alert_id"] for a in leer(carpeta/"alerts.jsonl")}
    docs = list(leer(trabajo/"campaigns.jsonl"))
    abren = [d for d in docs if any(e["uid"] in alertas for e in d["finding_info"]["related_events"])]
    with (carpeta/"campaigns.jsonl").open("w", encoding="utf-8") as f:
        f.writelines(json.dumps(d, ensure_ascii=False)+"\n" for d in abren)
    (carpeta/"solo_senales.json").write_text(json.dumps(
        dict(Counter(d["tfg"]["pattern_id"] for d in docs if d not in abren)), indent=1)+"\n")


def de_la_v2():
    with connect() as db:
        fuentes = Sources()
        verdad, _, _ = population(fuentes, db)
        _, _, campanas, etiquetas, _ = read_version(fuentes, db, "v2", verdad)
        alertas = {a["alert_id"]: a for v, in db.query("SELECT raw FROM tfg.alerts_v2 FINAL").result_rows
                   for a in [json.loads(v)]}
    return verdad, [(c["pattern_id"], c["dataset_id"], etiquetas[c["campaign_id"]], c["campaign_id"],
                     [alertas[u] for u in c["related_event_uids"] if u in alertas]) for c in campanas]


def huella(alertas):
    """Las alertas cambian de identificador al cambiar el evento OCSF; el hecho que cuentan, no."""
    return {(a["device"]["hostname"].lower(), a["time"], a["source_event"]["event_id"], a["rule_id"]) for a in alertas}


def campanas(carpeta, v2=None):
    verdad, antes = v2 or de_la_v2()
    medidas = json.loads((carpeta/"batch.json").read_text())["leídos"].keys()
    alertas = {a["alert_id"]: a for a in leer(carpeta/"evidencias.jsonl")}
    ahora = []
    for doc in leer(carpeta/"campaigns.jsonl"):
        suyas = [alertas[e["uid"]] for e in doc["finding_info"]["related_events"] if e["uid"] in alertas]
        ahora.append((doc["tfg"]["pattern_id"], doc["tfg"]["dataset_id"], doc["finding_info"]["uid"], suyas))
    filas, vistas = [], set()
    for patron, dataset, etiqueta, uid, evidencia in antes:
        if dataset not in medidas:
            raise ValueError(f"Captura sin medir: {dataset}")
        comun, mejor = max(((len(huella(evidencia) & huella(s)), u) for p, d, u, s in ahora
                            if (p, d) == (patron, dataset)), default=(0, None))
        vistas |= {mejor} if comun else set()
        filas.append(dict(patron=patron, dataset=dataset, v2=uid, etiqueta=etiqueta, v4=mejor if comun else "",
                          estado="se mantiene" if comun else "desaparece", alertas="", reglas="", segundos=""))
    for patron, dataset, uid, suyas in sorted(ahora, key=lambda c: c[:3]):
        if uid not in vistas:
            tiempos = [a["time"] for a in suyas]
            filas.append(dict(patron=patron, dataset=dataset, v2="", v4=uid, estado="nueva", alertas=len(suyas),
                              etiqueta="patrón esperado" if patron in verdad[dataset] else "por revisar",
                              reglas="; ".join(sorted({a["rule_title"] for a in suyas})),
                              segundos=(max(tiempos)-min(tiempos))//1000))
    return filas


# Ruido ---------------------------------------------------------------------------------------------------------

def iniciar(carpetas):
    global traducidas, originales, pedidos
    traducidas, originales = Motor(carpetas), Motor(carpetas, original=True)
    pedidos = {evento for motor in (traducidas, originales) for _, evento in motor.por_fuente}


def de_comiset(fichero):
    with gzip.open(fichero, "rb") as f:
        for linea in f:
            yield {**json.loads(linea), "_tfg_input_format": "comiset"}


def de_dedale(nombre):
    """Son 18 millones de registros. Los de un tipo que no mira ninguna regla cuentan, pero no se abren: salen como None."""
    with zipfile.ZipFile(DEDALE) as z, z.open(nombre) as comprimido, bz2.open(comprimido) as f:
        for linea in f:   # Con una regla que mira todo el canal, su tipo es None
            yield aplanar(json.loads(linea)) if None in pedidos or int(TIPO.search(linea)[1]) in pedidos else None


def hora(entrada):
    lector, fichero = entrada
    cuenta, tipos, programas, repetida = Counter(), Counter(), Counter(), Repetidas()
    equipos, n, distintas, pasos = set(), 0, 0, []
    for n, crudo in enumerate(lector(fichero), 1):
        if crudo is None:
            continue
        referencia = {r.id for r, _ in originales.detectar_original(crudo)}
        try:
            ocsf = normalizar(crudo, lector.__name__, n)
        except UnmappedEvent:
            salen = []
        else:
            salen = [r for r, _ in traducidas.detectar(ocsf)]
            tipos[f"{ocsf['tfg']['source_channel']} {ocsf['tfg']['source_event_id']}"] += 1
            equipos.add(ocsf["device"]["hostname"])
        distintas += {r.id for r in salen} != referencia
        for r in salen:
            if r.paso is None and repetida(r.grupo(ocsf), ocsf["time"]):
                continue
            visto = campos(plano(crudo))
            quien = r.id, str(visto.get("Image") or visto.get("SourceImage")), str(visto.get("ParentImage"))
            if r.paso:
                pasos.append((ocsf["time"], n, r.grupo(ocsf), quien))
            else:
                cuenta[r.id] += 1
                programas[quien] += 1
    return n, distintas, cuenta, tipos, programas, len(equipos), pasos


def horas_de_comiset():
    """Horas de equipo de la parte de ajuste, y en cuántas se crea algún proceso."""
    celdas = [c for c in json.loads((COMISET/"MANIFEST.json").read_text())["celdas"] if c["parte"] == "ajuste"]
    return len(celdas), sum(c["tipos"].get("sysmon-1", 0) > 0 for c in celdas)


def tasas(registros, reglas, horas, con_procesos):
    return dict(horas_de_equipo=horas, con_procesos_nuevos=con_procesos, registros=registros,
                alertas=reglas.total(), por_hora=round(reglas.total()/horas, 3),
                por_hora_con_procesos=round(reglas.total()/con_procesos, 3), reglas=dict(reglas.most_common()))


def ids_v2():
    return {str(r.id) for r in load_rules([str(c) for c in DE_LA_V2])[0]}


def ruido(orden, carpetas=CARPETAS, procesos=20):
    """Cuántas veces salta cada regla. No depende de cuáles avisan: eso se decide después, sin releer los datos.

    Las horas de equipo de DEDALE y la cuenta por tipo solo valen con todas las reglas: con unas pocas no se abre todo."""
    if orden == "dedale":
        with zipfile.ZipFile(DEDALE) as z:
            entradas = [(de_dedale, n) for n in sorted(z.namelist()) if HORAS_DEDALE.search(Path(n).name)]
    else:
        entradas = [(de_comiset, f) for f in sorted((COMISET/"ajuste").rglob("*.jsonl.gz"))]
    iniciar(carpetas)   # Los procesos heredan las reglas ya compiladas
    with mp.get_context("fork").Pool(procesos) as grupo:
        partes = grupo.map(hora, entradas, chunksize=1 if orden == "dedale" else 4)
    registros, distintas, equipos = (sum(p[i] for p in partes) for i in (0, 1, 5))
    por_id, tipos, programas = (sum((p[i] for p in partes), Counter()) for i in (2, 3, 4))
    memoria = Repetidas()   # Una secuencia puede empezar en un fichero y acabar en otro
    for ms, _, grupo, quien in sorted(p for parte in partes for p in parte[6]):
        if not memoria(grupo, ms):
            por_id[quien[0]] += 1
            programas[quien] += 1
    del_guion = Counter()
    if orden == "dedale":
        for (uid, *quienes), n in programas.items():
            del_guion[uid] += n*any(q.startswith(SIMULADOR) for q in quienes)
    horas, con_procesos = (equipos, equipos) if orden == "dedale" else horas_de_comiset()
    return dict(registros=registros, distintas=distintas, horas_de_equipo=horas, con_procesos_nuevos=con_procesos,
                por_id=dict((por_id - del_guion).most_common()), del_guion=dict((+del_guion).most_common()),
                por_registro=dict(tipos.most_common()), programas=[[*k, n] for k, n in programas.most_common()])


def con_las_propias(antes, propias):
    """Lo medido antes, con las reglas propias de ahora. Las de SigmaHQ no cambian, y volver a pasarlas son 40 minutos."""
    if antes["registros"] != propias["registros"]:
        raise ValueError("No son los mismos registros")
    ids = Motor([PROPIAS]).reglas.keys()
    junta = {k: {u: n for u, n in antes[k].items() if u not in ids} | propias[k] for k in ("por_id", "del_guion")}
    return {**antes, **junta, "distintas": antes["distintas"]+propias["distintas"],
            "programas": [p for p in antes["programas"] if p[0] not in ids]+propias["programas"]}


def clasificar(cuenta, motor):
    """Alertas y señales por equipo y hora, a partir de lo que ha contado `ruido`."""
    def por_titulo(veces, senal):
        resumenes = {u: motor.reglas[u][0].summary for u in veces if motor.reglas[u][0].senal == senal}
        return sum((Counter({f"{r['rule_title']} ({r['rule_level']})": veces[u]}) for u, r in resumenes.items()), Counter())
    medido = [cuenta[k] for k in ("horas_de_equipo", "con_procesos_nuevos")]
    return dict(distintas=cuenta["distintas"], **tasas(cuenta["registros"], por_titulo(cuenta["por_id"], False), *medido),
                senales=tasas(cuenta["registros"], por_titulo(cuenta["por_id"], True), *medido),
                del_guion=dict(por_titulo(cuenta["del_guion"], False)), por_registro=cuenta["por_registro"])


def registros_que_pide(versiones):
    """Registros a los que se aplica una regla, como «canal evento». Las de servicio los piden en su condición."""
    pedidos = {str(h.value) for c in versiones[0].sigma.detection.parsed_condition for h in hojas(c.parsed)
               if getattr(h, "field", None) == "EventID"}
    return {f"{r.fuente['canal']} {n}" for r in versiones
            for n in (pedidos if versiones[-1].fuente["evento"] is None else [r.fuente["evento"]])}


def senales(carpeta):
    """Las reglas que avisan y no pasan la vara, con el motivo. Se copian en detection/v4/senales.yml."""
    normal = {n: json.loads((carpeta/f"{n}.json").read_text()) for n in ("ruido", "dedale")}
    base, viejas, salen = Counter(o["rule_id"] for o in leer(carpeta/"origen.jsonl") if o["dataset"] == LINEA_BASE), ids_v2(), {}
    for uid, versiones in Motor(CARPETAS).reglas.items():
        veces = {n: m["por_id"].get(uid, 0) for n, m in normal.items()}
        ruidosa = any(veces[n] > LIMITE*m["horas_de_equipo"] for n, m in normal.items())
        # Donde COMISET tiene el registro, mandan sus 1.269 horas y no los guiones del laboratorio.
        sin_medir = base[uid] and not registros_que_pide(versiones) & normal["ruido"]["por_registro"].keys()
        if not versiones[0].senal and (ruidosa or sin_medir):
            salen[uid] = dict(titulo=versiones[0].summary["rule_title"], nivel=versiones[0].summary["rule_level"],
                              nueva=uid not in viejas, linea_base=base[uid], **veces)
    return salen


def iniciar_v2():
    """La v2 evalúa unos 150 registros por segundo. Dos eventos iguales en todos los campos que miran las reglas
    dan lo mismo, así que se evalúan una vez. Las reglas que buscan en todo el registro se evalúan siempre."""
    global con_campos, con_palabras, rutas_v2, vistos
    con_campos, con_palabras, rutas_v2, vistos = [], [], set(), {}
    for r in compile_rules(load_rules([str(c) for c in DE_LA_V2])[0]):
        partes = [h for c in r.conditions for h in hojas(c)]
        if any(isinstance(h, ConditionValueExpression) for h in partes):
            con_palabras.append(r)
        else:
            con_campos.append(r)
            rutas_v2 |= {h.field for h in partes}
    rutas_v2 = sorted(rutas_v2)


def tramo_v2(lineas):
    cuenta = Counter()
    for n, linea in enumerate(lineas, 1):
        try:
            evento = fa_registry.normalize({**json.loads(linea), "_tfg_input_format": "comiset"}, "comiset", n)
        except UnmappedEvent:
            continue
        clave_v2 = evento.get("type_uid"), *(repr(get_field(evento, r)) for r in rutas_v2)
        if clave_v2 not in vistos:
            if len(vistos) > 200_000:
                vistos.clear()
            vistos[clave_v2] = [r for r, _ in evaluate_all(con_campos, evento)]
        cuenta.update(f"{r.summary['rule_title']} ({r.summary['rule_level']})"
                      for r in vistos[clave_v2] + [r for r, _ in evaluate_all(con_palabras, evento)])
    return len(lineas), cuenta


def tramos():
    for fichero in sorted((COMISET/"ajuste").rglob("*.jsonl.gz"), key=lambda f: f.stat().st_size, reverse=True):
        with gzip.open(fichero, "rb") as f:
            yield from batched(f, 2000)


def ruido_v2():
    registros, reglas = 0, Counter()
    with mp.get_context("fork").Pool(20, iniciar_v2) as grupo:
        for n, cuenta in grupo.imap_unordered(tramo_v2, tramos()):
            registros += n
            reglas += cuenta
    return tasas(registros, reglas, *horas_de_comiset())


# Reglas de la v2 que no pueden saltar --------------------------------------------------------------------------

def preparar():
    global originales, vocabulario, v2
    originales, vocabulario = Motor(DE_LA_V2, original=True), testigos.vocabulario()
    v2 = defaultdict(list)
    for r in compile_rules(load_rules([str(c) for c in DE_LA_V2])[0]):
        v2[r.summary["rule_id"]].append(r)


def muda(uid):
    """La v2 no salta con ninguno de los registros que disparan la regla original."""
    for regla in originales.reglas[uid]:
        fuente = vocabulario.get(regla.sigma.logsource.category or regla.sigma.logsource.service, [])
        permitidos = set(fuente) | testigos.METADATOS if fuente else None
        for condicion in regla.sigma.detection.parsed_condition:
            for rama in islice(testigos.ramas(condicion.parsed), testigos.INTENTOS):
                pide = {c for c, v, quiero in rama if c and quiero and not isinstance(v, testigos.SigmaNull)}
                if permitidos and not pide <= permitidos:
                    continue
                for datos in testigos.registros(rama):
                    evento = testigos.crudo(datos, regla)
                    leidos = campos(evento)
                    if not clave(evento) or regla.evaluar(Vista(leidos, leidos.values)) is None:
                        continue
                    try:
                        if evaluate_all(v2[uid], normalize(evento, "prueba", 1)):
                            return None
                    except UnmappedEvent:
                        pass
                    break
    origen = originales.reglas[uid][0].sigma.logsource
    return dict(regla=uid, titulo=originales.reglas[uid][0].sigma.title, fuente=origen.category or origen.service,
                nivel=originales.reglas[uid][0].summary["rule_level"])


def reglas():
    preparar()
    with mp.get_context("fork").Pool(18) as grupo:
        mudas = [m for m in grupo.map(muda, sorted(originales.reglas), chunksize=4) if m]
    return dict(cargadas_v2=len(v2), v4=len(originales.reglas), retiradas=[t for _, t, _ in originales.retiradas],
                mudas_v2=len(mudas)+len(originales.retiradas), recuperadas=len(mudas),
                por_nivel=Counter(m["nivel"] for m in mudas),
                por_fuente=dict(Counter(m["fuente"] for m in mudas).most_common()), lista=mudas)


# Reglas propias ------------------------------------------------------------------------------------------------

def propias(carpeta):
    """[(regla, captura, origen, programa, a qué, alertas)], para mirar una a una sobre qué ha saltado cada regla."""
    ids = {r.id: r for rs in Motor([PROPIAS]).reglas.values() for r in rs}
    origen, filas = fichas(), Counter()
    for a in leer(carpeta/"alerts.jsonl"):
        if a["rule_id"] in ids:
            visto = a["matched_fields"]
            programa = next((v for k, v in visto.items() if k.endswith("file.path") and "process" in k), "")
            que = next((v for k, v in visto.items() if v != programa and k.split(".")[-1] in ("path", "cmd_line", "port")), "")
            filas[a["rule_title"], a["tfg"]["dataset_id"], origen.get(a["tfg"]["dataset_id"], ""), programa, que] += 1
    return [dict(zip(("regla", "captura", "origen", "programa", "sobre", "alertas"), (*k, n))) for k, n in sorted(filas.items())]


# ---------------------------------------------------------------------------------------------------------------

def escribir(fichero, filas):
    with fichero.open("w", encoding="utf-8", newline="") as f:
        tabla = csv.DictWriter(f, list(filas[0]), lineterminator="\n")
        tabla.writeheader()
        tabla.writerows(filas)


def resumen(carpeta, paso):
    banco = json.loads((carpeta/"batch.json").read_text())
    filas = campanas(carpeta)
    # Lo de la v2 no cambia de un paso a otro: solo está en la carpeta de E1.0.
    otros = {f.stem.replace("-", "_"): json.loads(f.read_text()) for f in carpeta.glob("*.json")
             if f.stem in ("reglas", "ruido", "ruido-v2", "dedale", "solo_senales")}
    motor = Motor(CARPETAS)
    # La lista de ahora: `senales.yml` puede haber cambiado después de medir las capturas.
    de_senal = {uid for uid, v in motor.reglas.items() if v[0].senal}
    for normal in {"ruido", "dedale"} & otros.keys():
        otros[normal] = clasificar(otros[normal], motor)
    datos = dict(
        reglas={k: v for k, v in otros.pop("reglas", dict(cargadas=len(banco["rules"]))).items() if k != "lista"},
        traduccion=dict(registros=sum(banco["leídos"].values()), distintas=len(banco["distintas"]),
                        ilegibles=sum(banco["ilegibles"].values()), capturas=len(banco["leídos"])),
        senales=dict(reglas=len(de_senal), guardadas=banco["senales"], evidencias=banco["evidencias"],
                     entre_las_alertas=len({a["rule_id"] for a in leer(carpeta/"alerts.jsonl")} & de_senal),
                     avisan_y_no_deberian=senales(carpeta) if (carpeta/"ruido.json").exists() else None),
        acciones=acciones(carpeta),
        campanas={f"{e} · {l}": n for (e, l), n in sorted(Counter((f["estado"], f["etiqueta"]) for f in filas).items())},
        repetidas=banco.get("repetidas", {}), **otros)
    SALIDA.mkdir(parents=True, exist_ok=True)
    (SALIDA/f"{paso}.json").write_text(json.dumps(datos, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")
    escribir(SALIDA/f"{paso}-campanas.csv", filas)
    if suyas := propias(carpeta):
        escribir(SALIDA/f"{paso}-propias.csv", suyas)
    return datos


def main():
    orden, carpeta = sys.argv[1], Path(sys.argv[2])
    if orden == "banco":
        r = lote(capturas(), carpeta, procesos=20)
        print(r["alerts"], "alertas,", r["senales"], "señales,", len(r["distintas"]), "registros con resultado distinto")
    elif orden == "correlacion":
        correlacion(carpeta)
    elif orden in ("ruido", "dedale", "ruido-v2", "reglas"):
        if orden in ("ruido-v2", "reglas"):
            datos = {"ruido-v2": ruido_v2, "reglas": reglas}[orden]()
        elif len(sys.argv) > 3:
            datos = con_las_propias(json.loads((Path(sys.argv[3])/f"{orden}.json").read_text()), ruido(orden, [PROPIAS]))
        else:
            datos = ruido(orden)
        (carpeta/f"{orden}.json").write_text(json.dumps(datos, ensure_ascii=False, indent=1)+"\n", encoding="utf-8")
    elif orden == "senales":
        print(json.dumps(senales(carpeta), ensure_ascii=False, indent=1))
    elif orden == "resumen":
        print(json.dumps(resumen(carpeta, sys.argv[3]), ensure_ascii=False, indent=1))
    else:
        raise SystemExit(__doc__)


if __name__ == "__main__":
    main()
