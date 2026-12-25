"""Reúne en un fichero los resultados publicados de la evaluación, para la página Evaluación del portal.

No mide nada: saca las cifras de los ficheros de resultados del repositorio, así que se puede ejecutar sin servicios.
La cadena de cada acción de APT29 sale de `subpasos.csv` y lo que se buscaba, de `apt29.csv`. Lo único que calcula es la
cola de los detectores, a partir de las muestras de la prueba de rendimiento.

Uso (desde la raíz del repo):
  .venv/bin/python -m api.exportar_evaluacion          escribe eval/portal/evaluacion.json
  .venv/bin/python -m api.exportar_evaluacion --check  falla si ese fichero no está al día
"""
import csv
import gzip
import json
import re
import statistics
import sys
from pathlib import Path

DESTINO = Path("eval/portal/evaluacion.json")
FUENTES = {
    "consolidacion": "eval/resultados/consolidacion.json",
    "subpasos": "eval/resultados/subpasos.json",
    "pasos": "eval/resultados/subpasos.csv",
    "referencia": "eval/apt29.csv",
    "contraste": "eval/resultados/revision-tecnica.json",
    "alertas": "scoring/ataque_normal.json",
    "anomalias": "ml/anomaly/resultados.json",
    "presupuestos": "eval/resultados/presupuestos.json",
    "cortes": "eval/resultados/p5-cortes.csv",
    "rendimiento": "eval/resultados/p10.json",
    "consultas": "eval/resultados/p10-tcp.json",
    "muestras": "eval/resultados/p10-muestras.json.gz",
}
# Cifras que solo están publicadas en un texto: se leen de ahí y, si la frase cambia, el exportador falla
EN_TEXTO = {
    "siguiente": ("docs/ROADMAP.md", r"estaba en la frontera del razonador en (\d+) de (\d+) transiciones"),
    "lsass": ("docs/ROADMAP.md", r"P1 detecta (\d+) de las (\d+) variantes de LSASS_campaign"),
}
# Hasta dónde llega la prueba de cada acción, de menos a más
ETAPAS = {"omitido": "omitida", "sin_sensor": "sin_sensor", "sin_rastro": "sin_rastro", "indicio": "indicio",
          "ocsf_incompleto": "sin_normalizar", "sin_alerta": "registro", "alerta_sin_campaña": "alerta", "campaña": "incidente"}
OPERADOR = {"base": "es", "eq": "es", "has": "contiene"}
# Con qué se acompañan las reglas al medir P5: solas, con ML-1 o con el recuento de eventos como control
ACOMPANA = {("off", "-"): "nada", ("ml1", "complete"): "anomalias", ("volume", "complete"): "volumen"}
# Las etapas por las que pasa un registro, en orden, y cuántos admite cada una por segundo
CAPACIDAD = {"recibir": "send", "normalizar": "norm", "un_detector": "detect_single", "seis_detectores": "six", "guardar_eventos": "events", "guardar_alertas": "alerts"}
# Lo que pide cada página del portal
CONSULTAS = {"resumen": "overview", "incidentes": "incidents", "incidente": "detail", "rutas": "path", "evidencia": "evidence", "alertas": "alerts", "capturas": "datasets"}
ORDENES = {"b3": "severidad", "solo_confianza": "confianza", "solo_avance_tactico": "avance", "pesos_iguales": "zenit"}


def tablas(ruta):
    with open(ruta, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def cifras(clave):
    ruta, patron = EN_TEXTO[clave]
    hallado = re.search(patron, Path(ruta).read_text(encoding="utf-8"))
    if not hallado:
        sys.exit(f"{ruta} ya no dice la cifra de «{clave}»: revisa EN_TEXTO")
    return [int(x) for x in hallado.groups()]


def leer(ruta):
    if ruta.endswith(".csv"):
        return tablas(ruta)
    datos = Path(ruta).read_bytes()
    return json.loads(gzip.decompress(datos) if ruta.endswith(".gz") else datos)


def hora(texto):
    return f"{texto[:2]}:{texto[2:4]}:{texto[4:]}" if texto else None


def medida(m):
    return {"valor": m["value"], "ic": m["ci95"]}


def tiempos(medidas, que):
    """La media de las tres repeticiones de cada percentil, en milisegundos."""
    return {p: round(medidas[f"{que}_{p}_ms"]["mean"], 1) for p in ("p50", "p95", "p99")}


def reproduccion(dia, resumen, entrada, ejecuciones):
    """Un día a su ritmo original. La cola y las esperas son de la repetición que más cola formó."""
    def cola(e):
        # Los que ya están normalizados y ningún detector ha leído, sumando las seis particiones
        return [(s["ns"] - e["jobs"]["send"]["origin"], sum(max(0, fin - s["positions"][f"detect{i}"][i]) for i, fin in enumerate(s["high"]["norm.events"])))
                for s in e["samples"] if s["stage"] == "live" and s["reason"] == "tick"]
    peor = max(ejecuciones, key=lambda e: max(n for _, n in cola(e)))
    return {
        "dia": dia, "repeticiones": len(ejecuciones), "desde": entrada["first"], "registros": entrada["n"], "alertas": entrada["alerts"],
        "por_segundo": round(entrada["n"] * 1000 / (entrada["last"] - entrada["first"]), 1), "minuto_pico": round(entrada["peak_min"] / 60, 1),
        "publicada": tiempos(resumen["statistics"], "published"), "visible": tiempos(resumen["statistics"], "visible"),
        "mas_lenta": max(vista for e in ejecuciones for _, _, vista in e["latencies_ns"]) // 10**6,
        "cola": [[round(ns / 1e9), n] for ns, n in cola(peor)],
        "esperas": sorted([round(ns / 1e9, 1), round(vista / 1e9, 1)] for ns, _, vista in peor["latencies_ns"])}


def paso(medido, buscado):
    assert (medido["step"], medido["technique"]) == (buscado["step"], buscado["technique"]), medido["step"]
    criterio = [{"campo": clave.split(":")[1], "op": OPERADOR[clave.split(":")[0]], "valor": valor}
                for clave, valor in json.loads(buscado["fields"] or "{}").items()]
    return {
        "id": medido["step"], "dia": int(medido["day"]), "tecnica": medido["technique"], "familia": medido["parent"] or None,
        "equipo": None if buscado["host"] in ("", "NA") else buscado["host"], "desde": hora(buscado["start"]), "hasta": hora(buscado["end"]),
        # El 4.B.1 llega a un incidente por su registro de PowerShell, sin alerta propia
        "etapa": "incidente" if medido["any_campaign"] == "1" else ETAPAS[medido["stage"]],
        "con_alerta": medido["alert"] == "1", "misma_tecnica": medido["aligned"] == "1",
        "eventos": buscado["ids"].split("+") if buscado["ids"] else [], "criterio": criterio, "motivo": buscado["reason"] or None,
        "patron": medido["interpretation"].split("/")[0] or None, "puesto": int(medido["first_position"] or 0) or None,
    }


def construir():
    leido = {clave: leer(ruta) for clave, ruta in FUENTES.items()}
    r, s = leido["consolidacion"]["results"], leido["subpasos"]
    actual, antes, despues = r["P1_P2"]["all_v2"], r["P1_P2"]["F3_v1"]["total"], r["P1_P2"]["F3_v2"]["total"]

    def campanas(grupo):
        c, m = grupo["counts"], grupo["metrics"]
        return {"campanas": c["campaigns"], "correctas": c["V"], "otro_patron": c["M"], "ruido": c["R"], "precision": medida(m["precision"]), "maliciosas": medida(m["malicious_share"]),
                "esperados": c["expected"], "cubiertos": c["confirmed"], "cobertura": medida(m["recall"]), "alertas": c["alerts"], "en_campanas": c["evidence"],
                "reduccion": medida(m["reduction_global"]), "reduccion_evidencia": medida(m["reduction_evidence"])}

    dias = [{"dia": int(dia), "captura": d["dataset"], "candidatas": d["candidate"], "alertas": d["distinct_alerts"], "de_reglas_propias": d["specific_alerts"],
             **{nombre: d["counts"][clave] for nombre, clave in (("con_prueba", "confirmed"), ("normalizadas", "normalized"), ("con_alerta", "alert"),
                ("misma_tecnica", "aligned"), ("en_incidente", "any_campaign"), ("sin_reglas_propias", "without_specific"))}} for dia, d in s["days"].items()]
    pares, normal = s["captures"], r["P3_volume_not_false_positives"]
    p5, p9 = leido["presupuestos"]["p5"]["totals"], leido["presupuestos"]["p9"]
    ventanas = {"prueba": "lab", "referencia": "base", "dia1": "day1", "dia2": "day2"}
    escenarios = leido["alertas"]["escenarios"]
    p10, muestras, consultas = leido["rendimiento"], leido["muestras"]["runs"], leido["consultas"]["summary"]["statistics"]
    capacidad, modelos, lectura = p10["capacity"]["statistics"], p10["models"]["statistics"], p10["inference"]
    return {
        "fecha": leido["consolidacion"]["generated_utc"][:10],
        "fuentes": [*FUENTES.values(), *dict.fromkeys(ruta for ruta, _ in EN_TEXTO.values())],
        "acciones": {"dias": dias, "pasos": [paso(m, b) for m, b in zip(leido["pasos"], leido["referencia"], strict=True)]},
        "tecnicas": {"capturas": pares["total"]["groups"], "esperadas": pares["total"]["counts"]["expected"], "vistas": pares["total"]["counts"]["hits"],
                     "cobertura": medida(pares["total"]["metrics"]["coverage"]),
                     "por_tactica": [{"tactica": t, "esperadas": v["expected"], "vistas": v["hits"]} for t, v in pares["tactics"].items()],
                     "lsass": dict(zip(("vistas", "total"), cifras("lsass")))},
        "campanas": {
            "total": campanas(actual["total"]), "patrones": {p: campanas(actual[p]) for p in ("P1", "P2", "P3")},
            "comparacion": {"capturas": antes["groups"], "antes": campanas(antes), "ahora": campanas(despues),
                            "diferencia": {"precision": medida(r["F3_paired_v2_minus_v1"]["precision"]), "cobertura": medida(r["F3_paired_v2_minus_v1"]["recall"]),
                                           "reduccion": medida(r["F3_paired_v2_minus_v1"]["reduction_global"])}},
            "contraste": leido["contraste"]["campaigns"],
            "normal": {"equipos": normal["groups"], "horas": normal["counts"]["hours"], "alertas": normal["counts"]["alerts"], "altas": normal["counts"]["high"],
                       "campanas": normal["counts"]["campaigns"], "por_hora": medida(normal["metrics"]["alerts_per_hour"])},
        },
        "prioridad": {
            "incidentes": [{"orden": nombre, "auc": r["P9_campaigns"][c]["auc"], "ic": r["P9_campaigns"][c]["auc_ic95"], "entre_10": r["P9_campaigns"][c]["precision_10"],
                            "valores": r["P9_campaigns"][c]["valores_distintos"]} for c, nombre in ORDENES.items()],
            "diferencia": {"valor": r["P9_campaigns"]["pesos_iguales"]["diferencia_b3"], "ic": r["P9_campaigns"]["pesos_iguales"]["diferencia_b3_ic95"]},
            "alertas": {"severidad": r["P9_ait_alerts_retrospective"]["severidad"], "variedad": r["P9_ait_alerts_retrospective"]["variedad"],
                        "p": leido["alertas"]["decision"]["variedad"]["p"],
                        "escenarios": [{"nombre": n, **{o: e["equipo"]["auc"][o]["ajustada"] for o in ("severidad", "variedad")}} for n, e in escenarios.items()]},
            # Pasos del ejercicio a la vista en las primeras filas. Con empates, la media de todas las formas de resolverlos
            "primeras": [{"dia": int(dia), "filas": d["rows"], "pasos": d["steps"],
                          "cortes": [{"filas": k, **{o: next(p["steps"] for p in d["points"] if (p["k"], p["order"]) == (k, orden)) for o, orden in (("severidad", "severity"), ("variedad", "variety"))}}
                                     for k in sorted({p["k"] for p in d["points"]})]} for dia, d in p9.items()],
        },
        "razonador": [{"escenario": e, "total": v["v2"]["total"], "antes": v["v1"]["explained"], "ahora": v["v2"]["explained"], "con_patron_equivocado": v["v2"]["explained_wrong"]}
                      for e, v in r["P7_graph"].items()],
        "siguiente": dict(zip(("aciertos", "total"), cifras("siguiente"))),
        "modelos": {
            "anomalias": {"minutos": leido["anomalias"]["minutes"], "resultados": leido["anomalias"]["resultados"]},
            "informes": {nombre: {"frase": r["P6_saved_cv"][c]["f1_frase"], "informe": r["P6_saved_cv"][c]["f1_informe"]} for nombre, c in (("diccionario", "dictionary"), ("zenit", "union"))},
            # Ventanas que marca cada combinación si las reglas y su acompañante avisan, en total, tantas veces como las reglas solas
            "coste": {"ventanas": {n: p5[c] for n, c in ventanas.items()},
                      "opciones": [{"nivel": f["sigma"], "con": ACOMPANA[f["model"], f["fit"]], **{n: int(f[c]) for n, c in ventanas.items()}}
                                   for f in leido["cortes"] if f["budget"] == f["sigma"] and (f["model"], f["fit"]) in ACOMPANA]},
            # Lo que tardan y ocupan, sin contar la preparación de los datos
            "gasto": {"anomalias_ms": round(modelos["ml1_all_ms"]["mean"]), "informe_ms": round(modelos["ml2_ms"]["mean"]), "frases": lectura["sentences"],
                      "cargar_ms": round(lectura["load_ns"] / 1e6), "memoria_mib": round(modelos["ml2_mib"]["max"]),
                      "entrenar_s": round(statistics.mean(lectura["history_s"])), "enlaces_ms": round(modelos["ml3_ms"]["mean"], 2)},
            "enlaces": [{"metodo": m, "mrr": v["mrr"], "entre_10": v["r@10"], "auc": v["auc"]} for m, v in r["P8_saved"].items()],
        },
        "ritmo": {
            "dias": [reproduccion(d, p10[f"d{d}"], p10["inputs"][str(d)], [e for clave, e in muestras.items() if clave.startswith(f"live-d{d}-")]) for d in (1, 2)],
            "capacidad": {nombre: round(capacidad[f"{clave}_per_s"]["mean"], 1) for nombre, clave in CAPACIDAD.items()},
            "consultas": [{"consulta": nombre, **tiempos(consultas, clave)} for nombre, clave in CONSULTAS.items()],
        },
    }


def main():
    texto = json.dumps(construir(), ensure_ascii=False, separators=(",", ":")) + "\n"
    if "--check" in sys.argv:
        if not DESTINO.exists() or DESTINO.read_text(encoding="utf-8") != texto:
            sys.exit(f"{DESTINO} no está al día: ejecuta .venv/bin/python -m api.exportar_evaluacion")
        print(f"{DESTINO} está al día")
        return
    DESTINO.write_text(texto, encoding="utf-8")
    print(f"{DESTINO}: {len(texto) / 1024:.0f} KB")


if __name__ == "__main__":
    main()
