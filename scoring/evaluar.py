"""Evalúa el orden del Pilar C según el protocolo de scoring/model.md, fijado antes de medir (F6.1).

  1. ¿Quedan las campañas reales por encima de las falsas? AUC, precision@K y MRR sobre las 69, con los dos factores
     que tienen todas, frente a ordenar por severidad (B3) y a cada factor por separado.
  2. Sensibilidad: qué cambia al variar los pesos ±30 %.

Los empates se resuelven con el valor esperado al ordenar al azar dentro de cada empate.

Uso (desde la raíz del repo, con ClickHouse levantado). Solo lee la base de datos; escribe el resultado en
scoring/resultados.json:
  .venv/bin/python -m scoring.evaluar
"""
import csv
import itertools
import json
import math
from pathlib import Path

import numpy as np
from scipy.stats import kendalltau

from scoring import factors, score

REVISION = Path("detection/evaluation/revision_campanas_v2.csv")
VERDAD = Path("detection/evaluation/verdad_datasets.csv")
SALIDA = Path("scoring/resultados.json")
COMUNES = ("confidence", "tactic_progress")
VARIACION = 0.3
REMUESTREOS = 10_000
SEMILLA = 20261219


# ------------------------------------------------------------------ etiquetas
def etiquetas(campanas, revision=REVISION, verdad=VERDAD):
    """({campaign_id: real}, {campaign_id dudosa}). Falla si una campaña no esperada está sin revisar."""
    with Path(verdad).open(encoding="utf-8", newline="") as f:
        esperado = {r["dataset_id"]: r for r in csv.DictReader(f)}
    with Path(revision).open(encoding="utf-8", newline="") as f:
        revisadas = {r["campaign_id"]: r for r in csv.DictReader(f)}
    real, sin_revisar = {}, []
    for c in campanas:
        id_ = c["campaign_id"]
        if id_ in revisadas:
            real[id_] = revisadas[id_]["categoria"] == "V"
        elif esperado.get(c["dataset_id"], {}).get(f"{c['pattern_id'].lower()}_esperado") == "1":
            real[id_] = True
        else:
            sin_revisar.append(id_)
    if sin_revisar:
        raise ValueError(f"Campañas no esperadas y sin revisar en {revision}: {sin_revisar}")
    return real, {i for i, r in revisadas.items() if r["dudosa"] == "1" and i in real}


# ------------------------------------------------------------------ métricas con empates
def auc(puntos, real):
    """Probabilidad de que una real quede por encima de una falsa; un empate cuenta la mitad."""
    puntos, real = np.asarray(puntos, float), np.asarray(real, bool)
    si, no = puntos[real], puntos[~real]
    if not len(si) or not len(no):
        return math.nan
    d = si[:, None] - no[None, :]
    return float(((d > 0) + 0.5 * (d == 0)).mean())


def _empates(puntos, real):
    """[(elementos, reales)] de cada empate, de más a menos puntuación."""
    puntos, real = np.asarray(puntos, float), np.asarray(real, bool)
    return [(int((puntos == v).sum()), int(real[puntos == v].sum())) for v in np.unique(puntos)[::-1]]


def precision_en(puntos, real, k):
    """Valor esperado de precision@k ordenando al azar dentro de cada empate."""
    quedan, aciertos = k, 0.0
    for n, r in _empates(puntos, real):
        toma = min(n, quedan)
        aciertos += toma * r / n
        quedan -= toma
        if not quedan:
            break
    return aciertos / k


def rr_esperado(puntos, real):
    """Valor esperado de 1/puesto de la primera campaña real."""
    antes = 0
    for n, r in _empates(puntos, real):
        if r:
            f = n - r
            # P(la primera real del empate sale en la posición j+1) = las j primeras son falsas y la siguiente, real.
            p, total = 1.0, 0.0
            for j in range(f + 1):
                total += p * r / (n - j) / (antes + j + 1)
                p *= (f - j) / (n - j)
            return total
        antes += n
    return 0.0


def intervalos(ordenes, real, grupos, n=REMUESTREOS, semilla=SEMILLA):
    """IC del 95 % del AUC de cada orden, y de su diferencia con el primero, remuestreando grupos enteros."""
    rng = np.random.default_rng(semilla)
    real, grupos = np.asarray(real, bool), np.asarray(grupos)
    indices = [np.flatnonzero(grupos == g) for g in np.unique(grupos)]
    nombres = list(ordenes)
    matriz = {k: np.asarray(v, float) for k, v in ordenes.items()}
    muestras = []
    for _ in range(n):
        i = np.concatenate([indices[j] for j in rng.integers(len(indices), size=len(indices))])
        if real[i].all() or not real[i].any():
            continue
        muestras.append([auc(matriz[k][i], real[i]) for k in nombres])
    m = np.array(muestras)
    ic = lambda x: [round(float(q), 3) for q in np.percentile(x, [2.5, 97.5])]
    return ({k: ic(m[:, j]) for j, k in enumerate(nombres)},
            {k: ic(m[:, j] - m[:, 0]) for j, k in enumerate(nombres) if j}, len(m))


def comparar(puntos, real, grupos):
    ic, ic_dif, validas = intervalos(puntos, real, grupos)
    base = auc(puntos["b3"], real)
    return {"remuestreos_validos": validas, "ordenes": {k: {
        "auc": round(auc(v, real), 3), "auc_ic95": ic[k],
        "diferencia_b3": round(auc(v, real) - base, 3), "diferencia_b3_ic95": ic_dif.get(k),
        "precision_10": round(precision_en(v, real, 10), 3), "precision_20": round(precision_en(v, real, 20), 3),
        "rr": round(rr_esperado(v, real), 3), "valores_distintos": len(set(v))} for k, v in puntos.items()}}


# ------------------------------------------------------------------ sensibilidad
def tau(a, b):
    """tau-b de Kendall. Si un orden es todo empate no está definida."""
    t = kendalltau(a, b).statistic
    return None if math.isnan(t) else float(t)


def top(ids, puntos, k):
    """Los k primeros; el identificador deshace los empates siempre igual."""
    return set(sorted(ids, key=lambda i: (-puntos[i], i))[:k])


def sensibilidad(fichas, nombres, k=None):
    """fichas: {id: factores presentes}. Varía los pesos en {0,7, 1, 1,3} en todas las combinaciones."""
    ids = sorted(fichas)
    pesos = {n: score.PESOS[n] for n in nombres}
    puntua = lambda w: {i: round(score.valor(fichas[i], w), 10) for i in ids}
    base = puntua(pesos)
    primero = min(ids, key=lambda i: (-base[i], i))
    taus, solapes, cambios, peor = [], [], 0, None
    for f in itertools.product((1 - VARIACION, 1, 1 + VARIACION), repeat=len(nombres)):
        if len(set(f)) == 1 and f[0] != 1:
            continue                                    # escalar todos los pesos a la vez no cambia nada
        p = puntua({n: pesos[n] * x for n, x in zip(nombres, f)})
        t = tau([base[i] for i in ids], [p[i] for i in ids])
        taus.append(t)
        if peor is None or t < peor[0]:
            peor = (t, dict(zip(nombres, f)))
        cambios += p[primero] < max(p.values())
        if k:
            solapes.append(len(top(ids, base, k) & top(ids, p, k)) / k)
    r = {"campanas": len(ids), "combinaciones": len(taus), "tau_min": round(min(taus), 3),
         "tau_mediana": round(float(np.median(taus)), 3), "peor_combinacion": peor[1],
         "cambia_el_primero": cambios, "primero": primero}
    if k:
        r |= {f"solape_top{k}_min": round(min(solapes), 2), f"solape_top{k}_mediana": round(float(np.median(solapes)), 2)}
    return r


# ------------------------------------------------------------------ todo junto
def evaluar(campanas, escenarios):
    matriz = factors.tacticas()
    campanas = sorted(campanas, key=lambda c: c["campaign_id"])
    real, dudosas = etiquetas(campanas)
    ids = [c["campaign_id"] for c in campanas]
    comunes = {c["campaign_id"]: [f for f in factors.calcular(c, None, matriz)[0] if f["name"] in COMUNES] for c in campanas}
    valor = {i: {f["name"]: f["value"] for f in fs} for i, fs in comunes.items()}
    pesos = {n: score.PESOS[n] for n in COMUNES}
    puntos = {"b3": [c["severity_id"] for c in campanas],
              "solo_confianza": [valor[i]["confidence"] for i in ids],
              "solo_avance_tactico": [valor[i]["tactic_progress"] for i in ids],
              "pesos_iguales": [round(score.valor(comunes[i], pesos), 10) for i in ids]}
    etiqueta = [real[i] for i in ids]
    datasets = [c["dataset_id"] for c in campanas]
    r = {"campanas": len(ids), "reales": sum(etiqueta), "falsas": len(ids) - sum(etiqueta), "dudosas": len(dudosas),
         "azar_precision": round(sum(etiqueta) / len(ids), 3), "validacion": comparar(puntos, etiqueta, datasets),
         "con_dudosas_cambiadas": {k: round(auc(v, [real[i] != (i in dudosas) for i in ids]), 3) for k, v in puntos.items()},
         "por_patron": {}}
    for p in sorted({c["pattern_id"] for c in campanas}):
        j = [n for n, c in enumerate(campanas) if c["pattern_id"] == p]
        e = [etiqueta[n] for n in j]
        r["por_patron"][p] = {"reales": sum(e), "falsas": len(e) - sum(e)} | (
            {} if all(e) else {k: round(auc([v[n] for n in j], e), 3) for k, v in puntos.items()})

    r["sensibilidad_comunes"] = sensibilidad(comunes, COMUNES, k=10)
    r["sensibilidad_grafo"] = {}
    contextos = {e: factors.leer_contexto(e) for e in sorted(set(escenarios.values()))}
    fichas = {e: {c["campaign_id"]: factors.calcular(c, contextos[e], matriz)[0] for c in campanas
                  if escenarios.get(c["dataset_id"]) == e} for e in contextos}
    for e, f in fichas.items():
        r["sensibilidad_grafo"][e] = sensibilidad(f, tuple(score.PESOS))
    todas = {i: {x["name"]: x["value"] for x in fs} for f in fichas.values() for i, fs in f.items()}
    r["variacion_factores_grafo"] = {n: {"min": min(v[n] for v in todas.values()), "max": max(v[n] for v in todas.values())}
                                     for n in score.PESOS}
    r["tau_explotabilidad_proximidad"] = tau([v["exploitability"] for v in todas.values()], [v["path_proximity"] for v in todas.values()])
    return r


def main():
    r = evaluar(*score.leer_campanas())
    SALIDA.write_text(json.dumps(r, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(json.dumps(r, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
