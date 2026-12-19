"""¿Ordena la variedad mejor que la severidad cuando las alertas repetidas van en una fila? En Windows y con Sigma.

El protocolo, con el criterio fijado antes de descargar los datos, está en scoring/protocolo-filas-windows.md.

  Sin opciones: comprueba que los datos cuadran con lo publicado y cuenta los casos. No calcula nada por filas.
  --medir: repite la comprobación, aplica el criterio y guarda todo en scoring/filas_windows.json. Con DEDALE se para:
  solo hay 3 casos y hacen falta 6.
  --explorar: compara los dos órdenes sin aplicar el criterio y lo guarda en scoring/filas_windows_exploracion.json.
  No valida nada.

Uso (desde la raíz del repo):
  .venv/bin/python -m scoring.filas_windows [--medir | --explorar]
"""
import argparse
import datetime as dt
import io
import json
import zipfile
from pathlib import Path

import numpy as np
from scipy.stats import rankdata

from scoring.ataque_normal import (MARGEN_REPRODUCCION, MEJORA_MINIMA, SIGNIFICACION, acumulacion, auc, peso_por_regla,
                                   variedad, variedad_corregida)

CARPETA = Path("data/external/cats-sigma")
SALIDA = Path("scoring/filas_windows.json")
SALIDA_EXPLORACION = Path("scoring/filas_windows_exploracion.json")
REGLAS_PROPIAS = Path("data/sigma/rules/windows")
HORA, DIA = 3600.0, 86400.0
MINIMO_CASOS = 6  # con cinco parejas, Wilcoxon exacta no baja de 0,0625
# APT29 trae la etiqueta como texto. Sus 15 alertas «unknown» no entran: tampoco en las cuentas del artículo.
ETIQUETA = {True: True, False: False, "yes": True, "no": False}
NIVEL = {"informational": 0.0, "low": 0.25, "medium": 0.5, "high": 0.75, "critical": 1.0}
# Tabla 3 del artículo (alertas y alertas de ataque) y tabla 4 (severidad, variedad en 1 h y acumulación en 1 min).
PUBLICADO = {
    "dedale": ("dedale_sigma.zip", 1819, 51, (0.53, 0.92, 0.84)),
    "socbed": ("socbed_sigma.zip", 172, 36, (0.67, 0.96, 0.33)),
    "apt29": ("apt29_userbehavior_sigma.zip", 13861, 13612, (0.74, 0.87, 0.99)),
}
DECIDE = "dedale"


# ------------------------------------------------------------------ datos
def leer(ruta):
    """Columnas de un conjunto de alertas en el formato del artículo: un JSON por línea dentro de un ZIP."""
    filas = []
    with zipfile.ZipFile(ruta) as z:
        nombres = [n for n in z.namelist() if n.endswith((".jsonl", ".json")) and not n.startswith("__MACOSX")]
        if len(nombres) != 1:
            raise ValueError(f"Se esperaba un fichero de alertas en {ruta}: {nombres}")
        for linea in io.TextIOWrapper(z.open(nombres[0]), encoding="utf-8"):
            if not linea.strip():
                continue
            a = json.loads(linea)
            f, real = a["features"], a["metadata"]["misuse"]
            if isinstance(real, str) and real.startswith("unknown"):
                continue
            t = dt.datetime.fromisoformat(f["timestamp"].replace("Z", "+00:00"))
            if t.tzinfo is None:
                raise ValueError(f"Hora sin zona: {f['timestamp']}")
            filas.append((t.timestamp(), f["hostname"], f["rule_id"], f.get("rule_name") or f["rule_id"],
                          NIVEL[f["rule_level"].lower()], ETIQUETA[real]))
    filas.sort(key=lambda x: x[0])
    t, grupo, regla, nombre, nivel, real = map(np.array, zip(*filas))
    return {"t": t, "grupo": grupo, "regla": regla, "nombre": nombre, "severidad": nivel, "ataque": real}


# ------------------------------------------------------------------ filas
def episodios(t, grupo, regla, hueco=HORA):
    """Número de fila de cada alerta: misma regla y mismo equipo, sin huecos de más de `hueco` segundos."""
    t, grupo, regla = np.asarray(t, float), np.asarray(grupo), np.asarray(regla)
    orden = np.lexsort((t, regla, grupo))
    tt, gg, rr = t[orden], grupo[orden], regla[orden]
    nueva = np.r_[True, (gg[1:] != gg[:-1]) | (rr[1:] != rr[:-1]) | (np.diff(tt) > hueco)]
    k = np.empty(len(t), int)
    k[orden] = np.cumsum(nueva) - 1
    return k


def variedad_pasada(t, grupo, regla, radio=HORA):
    """Como `variedad`, pero solo con la hora anterior: lo que se sabría en el momento de la alerta."""
    t, total = np.asarray(t, float), np.zeros(len(t))
    grupo, regla = np.asarray(grupo), np.asarray(regla)
    for g in np.unique(grupo):
        i = np.flatnonzero(grupo == g)
        for r in np.unique(regla[i]):
            otras = np.sort(t[i][regla[i] == r])
            k = np.searchsorted(otras, t[i], side="right") - 1
            distancia = np.where(k >= 0, t[i] - otras[np.maximum(k, 0)], np.inf)
            total[i] += np.clip(1 - distancia / radio, 0, None)
    return np.round(total, 9)


def filas(d, senal=None, hueco=HORA, media=False):
    """Una fila por episodio. Toma la mayor variedad de sus alertas y es de ataque si lo es alguna de ellas."""
    k = episodios(d["t"], d["grupo"], d["regla"], hueco)
    v = variedad(d["t"], d["grupo"], d["regla"]) if senal is None else senal
    n, real = k.max() + 1, d["ataque"]
    alertas, de_ataque = np.bincount(k, minlength=n), np.bincount(k, real, minlength=n).astype(int)
    peor, mayor = np.zeros(n), np.full(n, -np.inf)
    np.maximum.at(peor, k, d["severidad"])
    np.maximum.at(mayor, k, v)
    inicio, fin, primer_ataque = np.full(n, np.inf), np.full(n, -np.inf), np.full(n, np.inf)
    np.minimum.at(inicio, k, d["t"])
    np.maximum.at(fin, k, d["t"])
    np.minimum.at(primer_ataque, k[real], d["t"][real])
    _, primera = np.unique(k, return_index=True)
    return {"severidad": peor, "variedad": np.bincount(k, v, minlength=n) / alertas if media else mayor,
            "ataque": de_ataque > 0, "alertas": alertas, "de_ataque": de_ataque, "inicio": inicio, "fin": fin,
            "dia": np.floor(np.where(de_ataque > 0, primer_ataque, inicio) / DIA).astype(int),
            "grupo": d["grupo"][primera], "regla": d["regla"][primera], "nombre": d["nombre"][primera]}


# ------------------------------------------------------------------ medida y criterio
def casos(f):
    """Cada día (UTC) en que hay filas de ataque en un equipo."""
    return sorted(set(zip(f["dia"][f["ataque"]].tolist(), f["grupo"][f["ataque"]].tolist())))


def auc_por_caso(f, senal):
    """AUC de las filas de ataque de cada caso frente a todas las filas normales."""
    salida = []
    for dia, grupo in casos(f):
        m = ~f["ataque"] | ((f["dia"] == dia) & (f["grupo"] == grupo))
        salida.append(auc(f[senal][m], f["ataque"][m]))
    return np.array(salida)


def wilcoxon_exacta(d):
    """(p de dos colas, suma de rangos a favor, en contra), probando todos los signos. Los ceros no cuentan."""
    d = np.round(np.asarray(d, float), 12)
    d = d[d != 0]
    if not len(d):
        return 1.0, 0.0, 0.0
    rangos = rankdata(np.abs(d))
    favor, total = rangos[d > 0].sum(), rangos.sum()
    sumas = np.array([0.0])
    for r in rangos:
        sumas = np.concatenate([sumas, sumas + r])
    p = np.mean(np.abs(sumas - total / 2) >= abs(favor - total / 2) - 1e-9)
    return float(p), float(favor), float(total - favor)


def decidir(mejoras, mejora_junta, escondidas):
    d = np.asarray(mejoras, float)
    p, favor, contra = wilcoxon_exacta(d)
    consistente, relevante = bool(p < SIGNIFICACION and favor > contra), bool(d.mean() >= MEJORA_MINIMA)
    if not (consistente and relevante):
        veredicto = "indicio, no se adopta" if consistente or relevante else "no se adopta"
    else:
        avisos = (["todas las filas juntas van al revés"] if mejora_junta < 0 else []) + \
                 ([f"{escondidas} alertas de ataque escondidas"] if escondidas else [])
        veredicto = f"cumple, pero hay que hablarlo antes: {'; '.join(avisos)}" if avisos else "se adopta"
    return {"casos": len(d), "gana_en": int((d > 0).sum()), "pierde_en": int((d < 0).sum()), "mejora_media": float(d.mean()),
            "p": p, "consistente": consistente, "relevante": relevante, "veredicto": veredicto}


def escondidas(f):
    """Filas con alertas de ataque en las que la mayoría son normales."""
    return np.flatnonzero(f["ataque"] & (2 * f["de_ataque"] < f["alertas"]))


# ------------------------------------------------------------------ lo que se informa
def en_lo_mas_alto(puntos, de_ataque, parte=0.10):
    """Alertas de ataque que entran en la parte más alta de la lista. Los empates en el corte se reparten."""
    puntos, de_ataque = np.asarray(puntos, float), np.asarray(de_ataque, float)
    sitio, total = parte * len(puntos), 0.0
    for x in np.unique(puntos)[::-1]:
        m = puntos == x
        caben = min(1.0, sitio / m.sum())
        total += caben * de_ataque[m].sum()
        sitio -= caben * m.sum()
        if sitio <= 1e-9:
            break
    return float(total)


def primer_puesto(puntos, real):
    """Puesto esperado de la primera fila de ataque, con los empates en un orden al azar."""
    puntos, real = np.asarray(puntos, float), np.asarray(real, bool)
    mejor = puntos[real].max()
    empatadas, buenas = (puntos == mejor).sum(), ((puntos == mejor) & real).sum()
    return float((puntos > mejor).sum() + (empatadas + 1) / (buenas + 1))


def juntas(f, dentro=None, por_regla=False):
    m = np.ones(len(f["ataque"]), bool) if dentro is None else dentro
    if not f["ataque"][m].any() or f["ataque"][m].all():
        return None
    peso = peso_por_regla(f["regla"][m]) if por_regla else None
    return {s: auc(f[s][m], f["ataque"][m], peso) for s in ("severidad", "variedad")}


def reglas_propias():
    from detection.loader import load_rules
    from pipeline.jobs.detect_job import DEFAULT_RULE_DIRS
    reglas, _ = load_rules([str(REGLAS_PROPIAS / x) for x in DEFAULT_RULE_DIRS])
    return {str(r.id) for r in reglas}


def informar(d, f):
    atacados = np.isin(f["grupo"], np.unique(f["grupo"][f["ataque"]]))
    v = variedad(d["t"], d["grupo"], d["regla"])
    pasada = filas(d, variedad_pasada(d["t"], d["grupo"], d["regla"]))
    dias = []
    for dia in np.unique(f["dia"][f["ataque"]]):
        m = f["dia"] == dia
        dias.append({"dia": str(dt.date(1970, 1, 1) + dt.timedelta(days=int(dia))), "filas": int(m.sum()),
                     "de_ataque": int(f["ataque"][m].sum()),
                     **{s: primer_puesto(f[s][m], f["ataque"][m]) for s in ("severidad", "variedad")}})
    usadas, nuestras = set(d["regla"].tolist()), reglas_propias()
    return {
        "todas_juntas": juntas(f), "todas_juntas_por_regla": juntas(f, por_regla=True),
        "solo_equipos_atacados": {"filas": int(atacados.sum()), **(juntas(f, atacados) or {})},
        "diez_por_ciento": {
            "alertas": {"severidad": en_lo_mas_alto(d["severidad"], d["ataque"]), "variedad": en_lo_mas_alto(v, d["ataque"])},
            "filas": {s: en_lo_mas_alto(f[s], f["de_ataque"]) for s in ("severidad", "variedad")}},
        "primer_puesto_por_dia": dias,
        "solo_pasado": {"juntas": juntas(pasada)["variedad"], "media_de_casos": float(auc_por_caso(pasada, "variedad").mean())},
        "otras_formas": {nombre: {"filas": len(g["ataque"]), "escondidas": int(g["de_ataque"][escondidas(g)].sum()), **juntas(g)}
                         for nombre, g in (("hueco de 30 min", filas(d, hueco=HORA / 2)), ("hueco de 2 h", filas(d, hueco=2 * HORA)),
                                           ("media en vez de máximo", filas(d, media=True)))},
        "reglas": {"en_dedale": len(usadas), "en_la_plataforma": len(usadas & nuestras)},
    }


# ------------------------------------------------------------------ órdenes
def comprobar():
    """(conjuntos, si cuadra con lo publicado, si hay casos suficientes para decidir)."""
    datos, bien = {}, True
    for nombre, (fichero, alertas, ataque, cifras) in PUBLICADO.items():
        d = datos[nombre] = leer(CARPETA / fichero)
        cuadra = (len(d["t"]), int(d["ataque"].sum())) == (alertas, ataque)
        bien &= cuadra
        print(f"\n{nombre}: {len(d['t'])} alertas, {d['ataque'].sum()} de ataque, {len(np.unique(d['regla']))} reglas, "
              f"{len(np.unique(d['grupo']))} equipos, {(d['t'].max() - d['t'].min()) / HORA:.1f} h  {'cuadra' if cuadra else 'NO CUADRA'}")
        contada = variedad(d["t"], d["grupo"], d["regla"])
        # La cifra publicada es la de la variedad corregida por azar; la del protocolo es la contada.
        senales = {"severidad": d["severidad"], "variedad": np.round(variedad_corregida(d, contada), 12),
                   "acumulación": acumulacion(d["t"], d["grupo"])}
        for (senal, puntos), publicada in zip(senales.items(), cifras):
            propia = auc(puntos, d["ataque"])
            coincide = abs(propia - publicada) <= MARGEN_REPRODUCCION
            bien &= coincide
            print(f"  {senal:12s} publicada {publicada:.2f}  propia {propia:.4f}  {'coincide' if coincide else 'NO COINCIDE'}")
        print(f"  variedad contada, la del protocolo: {auc(contada, d['ataque']):.4f}")
    f = filas(datos[DECIDE])
    lista = casos(f)
    print(f"\n{DECIDE}: {len(f['ataque'])} filas, {f['ataque'].sum()} de ataque, {len(lista)} casos (mínimo {MINIMO_CASOS})")
    if not bien:
        print("SE PARA: algo no cuadra con lo publicado")
    elif len(lista) < MINIMO_CASOS:
        print("SE PARA: no hay casos suficientes y DEDALE no decide")
    else:
        print("Se puede medir")
    return datos, bien, len(lista) >= MINIMO_CASOS


def describir(datos):
    """Todo lo que se informa de las filas, sin decidir nada."""
    d = datos[DECIDE]
    f = filas(d)
    a, ocultas = {s: auc_por_caso(f, s) for s in ("severidad", "variedad")}, escondidas(f)
    return {
        "casos": [{"dia": str(dt.date(1970, 1, 1) + dt.timedelta(days=dia)), "equipo": g,
                   "filas": int((f["ataque"] & (f["dia"] == dia) & (f["grupo"] == g)).sum()),
                   "severidad": float(s), "variedad": float(v)}
                  for (dia, g), s, v in zip(casos(f), a["severidad"], a["variedad"])],
        "escondidas": [{"regla": str(f["nombre"][i]), "equipo": str(f["grupo"][i]), "alertas": int(f["alertas"][i]),
                        "de_ataque": int(f["de_ataque"][i]), "horas": float((f["fin"][i] - f["inicio"][i]) / HORA)} for i in ocultas],
        "recuento": {"alertas": len(d["t"]), "filas": len(f["ataque"]), "filas_de_ataque": int(f["ataque"].sum())},
        "informativo": informar(d, f),
        "cortos": {n: {"filas": len(g["ataque"]), "filas_de_ataque": int(g["ataque"].sum()), **(juntas(g) or {})}
                   for n, g in ((n, filas(datos[n])) for n in datos if n != DECIDE)},
    }


def guardar(ruta, resultado):
    ruta.write_text(json.dumps(resultado, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


def explorar(datos):
    resultado = {"aviso": "Exploratorio: DEDALE no tiene casos suficientes y esto no valida ningún orden.", **describir(datos)}
    guardar(SALIDA_EXPLORACION, resultado)
    print("\nEXPLORATORIO, no decide nada\n" + json.dumps(resultado, ensure_ascii=False, indent=1))


def medir(datos):
    x = describir(datos)
    junta = x["informativo"]["todas_juntas"]
    decision = decidir([c["variedad"] - c["severidad"] for c in x["casos"]], junta["variedad"] - junta["severidad"],
                       sum(e["de_ataque"] for e in x["escondidas"]))
    guardar(SALIDA, {"decision": decision, **x})
    print(f"\nCasos: gana en {decision['gana_en']} de {decision['casos']} y pierde en {decision['pierde_en']}, "
          f"mejora media {decision['mejora_media']:+.3f}, p = {decision['p']:.4f} -> {decision['veredicto'].upper()}")


def main():
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    modo = p.add_mutually_exclusive_group()
    modo.add_argument("--medir", action="store_true", help="aplica el criterio y guarda el resultado")
    modo.add_argument("--explorar", action="store_true", help="compara los dos órdenes sin decidir nada")
    opciones = p.parse_args()
    datos, cuadra, hay_casos = comprobar()
    if (opciones.medir and not (cuadra and hay_casos)) or (opciones.explorar and not cuadra):
        raise SystemExit(1)
    if opciones.medir:
        medir(datos)
    if opciones.explorar:
        explorar(datos)


if __name__ == "__main__":
    main()
