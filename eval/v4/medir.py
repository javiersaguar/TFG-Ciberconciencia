"""Medida del candidato v4 contra la v2: reglas que pueden saltar, acciones de APT29, campañas, ruido y
qué hace cada regla propia.

  python -m eval.v4.medir banco CARPETA        todas las capturas con ficha, original y traducida (unos 6 min)
  python -m eval.v4.medir correlacion CARPETA  P1, P2 y P3 de la v2 en un Flink efímero (unos 4 min)
  python -m eval.v4.medir ruido CARPETA        COMISET, parte de ajuste (unos 3 min)
  python -m eval.v4.medir senales CARPETA      reglas nuevas que avisan y pasan del límite de ruido (segundos)
  python -m eval.v4.medir ruido-v2 CARPETA     lo mismo con la v2 (unos 10 min)
  python -m eval.v4.medir reglas CARPETA       reglas de la v2 que no pueden saltar (segundos)
  python -m eval.v4.medir resumen CARPETA PASO escribe eval/resultados/v4/PASO.json, PASO-campanas.csv y PASO-propias.csv

La v2 se lee de ClickHouse y no se toca. La parte de comprobación de COMISET y la reserva no se abren.
"""
from collections import Counter, defaultdict
import csv
import gzip
from itertools import batched, islice
import json
import multiprocessing as mp
from pathlib import Path
import sys

from sigma.conditions import ConditionFieldEqualsValueExpression, ConditionValueExpression

from detection.evaluator import compile_rules, evaluate_all, get_field
from detection.loader import load_rules
from detection.v4 import testigos
from detection.v4.lote import CARPETAS, PROPIAS, lote
from detection.v4.motor import Motor, Repetidas, Vista
from detection.v4.normalizar import normalizar
from detection.v4.registro import campos, clave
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
CORTE = "20220708"   # Las fechas posteriores son la parte de comprobación
SALIDA = Path("eval/resultados/v4")
DE_LA_V2 = [Path("data/sigma/rules/windows", c) for c in DEFAULT_RULE_DIRS]
LINEA_BASE = "VM-TFGCIBER-20260730-base"
LIMITE = .01   # Alertas de una regla por equipo y hora. Está en docs/v4-reglas-publicas.md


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


def campanas(carpeta):
    verdad, antes = de_la_v2()
    medidas = json.loads((carpeta/"batch.json").read_text())["leídos"].keys()
    alertas = {a["alert_id"]: a for a in leer(carpeta/"alerts.jsonl")}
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

def iniciar():
    global traducidas, originales
    traducidas, originales = Motor(CARPETAS), Motor(CARPETAS, original=True)


def hora(fichero):
    cuenta, n, distintas, repetida = Counter(), 0, 0, Repetidas()
    with gzip.open(fichero, "rb") as f:
        for n, linea in enumerate(f, 1):
            crudo = {**json.loads(linea), "_tfg_input_format": "comiset"}
            referencia = {r.id for r, _ in originales.detectar_original(crudo)}
            try:
                ocsf = normalizar(crudo, "comiset", n)
            except UnmappedEvent:
                salen = []
            else:
                salen = [r for r, _ in traducidas.detectar(ocsf)]
            distintas += {r.id for r in salen} != referencia
            cuenta.update(r.id for r in salen if not repetida(r.grupo(ocsf), ocsf["time"]))
    return n, distintas, cuenta


def tasas(registros, reglas):
    celdas = [c for c in json.loads((COMISET/"MANIFEST.json").read_text())["celdas"] if c["parte"] == "ajuste"]
    con_procesos = sum(c["tipos"].get("sysmon-1", 0) > 0 for c in celdas)
    return dict(horas_de_equipo=len(celdas), con_procesos_nuevos=con_procesos, registros=registros,
                alertas=reglas.total(), por_hora=round(reglas.total()/len(celdas), 3),
                por_hora_con_procesos=round(reglas.total()/con_procesos, 3), reglas=dict(reglas.most_common()))


def ids_v2():
    return {str(r.id) for r in load_rules([str(c) for c in DE_LA_V2])[0]}


def ruido():
    iniciar()   # Los procesos heredan las reglas ya compiladas
    with mp.get_context("fork").Pool(18) as grupo:
        partes = grupo.map(hora, sorted((COMISET/"ajuste").rglob("*.jsonl.gz")), chunksize=4)
    por_id, cuentas = sum((c for _, _, c in partes), Counter()), {False: Counter(), True: Counter()}
    for uid, n in por_id.items():
        regla = traducidas.reglas[uid][0]
        cuentas[regla.senal][f"{regla.summary['rule_title']} ({regla.summary['rule_level']})"] += n
    registros = sum(n for n, _, _ in partes)
    return dict(distintas=sum(d for _, d, _ in partes), **tasas(registros, cuentas[False]),
                senales=tasas(registros, cuentas[True]), por_id=dict(por_id.most_common()))


def senales(carpeta):
    """Las reglas nuevas que avisan y no deberían, con el motivo. Se copian en detection/v4/senales.yml."""
    medida, base = json.loads((carpeta/"ruido.json").read_text()), Counter()
    for o in leer(carpeta/"origen.jsonl"):
        if o["dataset"] == LINEA_BASE:
            base[o["rule_id"]] += 1
    tope, viejas = LIMITE*medida["horas_de_equipo"], ids_v2()
    return {uid: dict(titulo=r.summary["rule_title"], nivel=r.summary["rule_level"], comiset=medida["por_id"].get(uid, 0),
                      linea_base=base[uid])
            for uid, (r, *_) in Motor(CARPETAS).reglas.items() if uid not in viejas and not r.senal
            if medida["por_id"].get(uid, 0) > tope or base[uid]}


def hojas(condicion):
    if isinstance(condicion, (ConditionFieldEqualsValueExpression, ConditionValueExpression)):
        yield condicion
    else:
        for parte in condicion.args:
            yield from hojas(parte)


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
    return tasas(registros, reglas)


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
             if f.stem in ("reglas", "ruido", "ruido-v2")}
    datos = dict(
        reglas={k: v for k, v in otros.pop("reglas", dict(cargadas=len(banco["rules"]))).items() if k != "lista"},
        traduccion=dict(registros=sum(banco["leídos"].values()), distintas=len(banco["distintas"]),
                        ilegibles=sum(banco["ilegibles"].values()), capturas=len(banco["leídos"])),
        senales=dict(reglas=len(banco["rules_senal"]), guardadas=banco["senales"],
                     entre_las_alertas=len({a["rule_id"] for a in leer(carpeta/"alerts.jsonl")} & set(banco["rules_senal"])),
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
        from detection.v3.lab import correlate
        (carpeta/"p4.jsonl").touch()   # Vacío: P4 es de la v3
        correlate([carpeta/"events.jsonl"], carpeta, 49251)
    elif orden in ("ruido", "ruido-v2", "reglas"):
        datos = {"ruido": ruido, "ruido-v2": ruido_v2, "reglas": reglas}[orden]()
        (carpeta/f"{orden}.json").write_text(json.dumps(datos, ensure_ascii=False, indent=1)+"\n", encoding="utf-8")
    elif orden == "senales":
        print(json.dumps(senales(carpeta), ensure_ascii=False, indent=1))
    elif orden == "resumen":
        print(json.dumps(resumen(carpeta, sys.argv[3]), ensure_ascii=False, indent=1))
    else:
        raise SystemExit(__doc__)


if __name__ == "__main__":
    main()
