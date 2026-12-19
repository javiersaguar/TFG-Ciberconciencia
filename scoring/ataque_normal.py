"""¿Ordena mejor la variedad que la severidad? Señales, métrica y decisión del protocolo.

El protocolo, con el criterio fijado antes de medir, está en scoring/protocolo-ataque-normal.md.

  Paso 2 (sin opciones): solo abre `russellmitchell`, el escenario de AIT ya publicado. Comprueba que las señales
  reproducen las cifras del artículo y si la severidad deja margen.
  Paso 3 (--decidir): abre los siete escenarios que deciden, aplica el criterio y guarda todo en
  scoring/ataque_normal.json.

Señales de Uetz et al. (arXiv:2609.02465), escritas desde cero a partir de su definición.

Uso (desde la raíz del repo):
  .venv/bin/python -m scoring.ataque_normal [--decidir]
"""
import argparse
import collections
import csv
import datetime as dt
import io
import json
import zipfile
from pathlib import Path

import numpy as np
from scipy.stats import wilcoxon

ALERTAS = Path("data/external/ait-alert-data-set/ait_ads.zip")
ETIQUETAS = Path("data/external/ait-alert-data-set-etiquetas/alerts_csv.zip")
SALIDA = Path("scoring/ataque_normal.json")
YA_PUBLICADO = "russellmitchell"
DECIDEN = ("fox", "harrison", "santos", "shaw", "wardbeck", "wheeler", "wilson")
MEJORA_MINIMA, SIGNIFICACION = 0.05, 0.05
# Severidad, acumulación y variedad, sin rareza ni aperiodicidad (apéndice D del artículo).
PESOS_PUBLICADOS = (0.125, 0.35, 0.525)
NORMAL = "-"  # etiqueta de evento de una alerta que no es del ataque
MEDIA_HORA, MEDIO_MINUTO = 1800.0, 30.0
MARGEN_REPRODUCCION, TOPE_SEVERIDAD = 0.02, 0.95
# Tabla 4 del artículo: severidad, variedad en 1 h y acumulación en 1 min.
PUBLICADO = {"equipo": (0.99, 1.00, 1.00), "red": (0.81, 0.96, 0.66)}
COMBINADA_PUBLICADA = {"equipo": 1.00, "red": 0.95}  # tabla 6 (a)
# En Suricata, 1 es lo más grave. Los valores son los del artículo.
NIVEL_SURICATA = {1: 0.75, 2: 0.50, 3: 0.25}


# ------------------------------------------------------------------ datos
def leer(escenario, fuente, alertas=ALERTAS, etiquetas=ETIQUETAS):
    """Columnas de las alertas de un escenario, con la etiqueta de su evento.

    fuente «equipo»: Wazuh sobre registros de equipo, agrupadas por equipo. «red»: Suricata, agrupadas por IP de origen.
    Las alertas que Wazuh genera a partir de las de Suricata no entran en ninguna de las dos.

    La etiqueta se busca por regla, segundo y equipo. Si varias alertas comparten los tres y solo algunas son de ataque,
    se reparte el número exacto: para las señales de equipo son intercambiables. Se cuentan en `ambiguas`.
    """
    real, ambiguas = collections.defaultdict(list), 0
    with zipfile.ZipFile(etiquetas).open(f"alerts_csv/{escenario}_alerts.txt") as f:
        for r in csv.DictReader(io.TextIOWrapper(f, encoding="utf-8")):
            clave, fase = (r["name"], int(float(r["time"])), r["ip"]), r["event_label"]
            real[clave].append(fase)
    for valores in real.values():
        valores.sort(key=lambda x: (x != NORMAL, x))
    mixtas = {k for k, v in real.items() if (v[0] == NORMAL) != (v[-1] == NORMAL)}
    filas = []
    with zipfile.ZipFile(alertas).open(f"{escenario}_wazuh.json") as f:
        for linea in f:
            a = json.loads(linea)
            regla, de_red = a["rule"], a.get("location", "").endswith("eve.json")
            if de_red != (fuente == "red") or (not de_red and "ids" in regla["groups"]):
                continue
            t = dt.datetime.fromisoformat(a["@timestamp"].replace("Z", "+00:00")).timestamp()
            if de_red:
                nombre = regla["description"]
                grupo, tipo = a["data"]["src_ip"], a["data"]["alert"]["signature_id"]
                nivel = NIVEL_SURICATA[min(int(a["data"]["alert"]["severity"]), 3)]
            else:
                nombre, grupo, tipo = f"Wazuh: {regla['description']}", a["agent"]["ip"], regla["id"]
                nivel = regla["level"] / 15
            clave = nombre, int(t), a["agent"]["ip"]
            pendientes = real[clave]
            if not pendientes:
                raise ValueError(f"Alerta sin etiqueta en {escenario}: {nombre}, {a['@timestamp']}")
            ambiguas += clave in mixtas
            filas.append((t, grupo, tipo, nivel, pendientes.pop()))
    filas.sort(key=lambda x: x[0])
    t, grupo, tipo, nivel, fase = zip(*filas)
    fase = np.array(fase)
    return {"t": np.array(t), "grupo": np.array(grupo), "regla": np.array(tipo), "severidad": np.array(nivel),
            "fase": fase, "ataque": fase != NORMAL, "ambiguas": int(ambiguas)}


# ------------------------------------------------------------------ señales
def variedad(t, grupo, regla, radio=MEDIA_HORA):
    """Reglas distintas del mismo equipo a menos de `radio`, cada una con el peso de su alerta más cercana."""
    t, total = np.asarray(t, float), np.zeros(len(t))
    grupo, regla = np.asarray(grupo), np.asarray(regla)
    for g in np.unique(grupo):
        i = np.flatnonzero(grupo == g)
        for r in np.unique(regla[i]):
            otras = np.sort(t[i][regla[i] == r])
            k = np.searchsorted(otras, t[i])
            antes = np.abs(t[i] - otras[np.maximum(k - 1, 0)])
            despues = np.abs(t[i] - otras[np.minimum(k, len(otras) - 1)])
            total[i] += np.clip(1 - np.minimum(antes, despues) / radio, 0, None)
    return np.round(total, 9)


def acumulacion(t, grupo, radio=MEDIO_MINUTO):
    """Alertas del mismo equipo a menos de `radio`, cada una con el peso de su cercanía. Se cuenta a sí misma."""
    t, total, grupo = np.asarray(t, float), np.zeros(len(t)), np.asarray(grupo)
    for g in np.unique(grupo):
        i = np.flatnonzero(grupo == g)
        x = np.sort(t[i])
        x0, x = x[0], x - x[0]
        suma = np.concatenate([[0.0], np.cumsum(x)])
        v = t[i] - x0
        a, m, b = (np.searchsorted(x, v - radio), np.searchsorted(x, v), np.searchsorted(x, v + radio, side="right"))
        distancia = (v * (m - a) - (suma[m] - suma[a])) + ((suma[b] - suma[m]) - v * (b - m))
        total[i] = (b - a) - distancia / radio
    return np.round(total, 6)


def parte(t, radio):
    """Trozo de la ventana que cae dentro del conjunto, a cada lado (0-1), y su peso sobre la duración total."""
    inicio, fin = t.min(), t.max()
    izquierda, derecha = np.minimum(t - inicio, radio) / radio, np.minimum(fin - t, radio) / radio
    return izquierda, derecha, (izquierda + derecha) * radio / (fin - inicio)


def variedad_corregida(d, v):
    """La variedad como la puntúa el artículo: entre 0 y 1, y corregida por la que se espera al azar."""
    t, grupos = d["t"], len(np.unique(d["grupo"]))
    _, _, w = parte(t, MEDIA_HORA)
    _, k, n = np.unique(d["regla"], return_inverse=True, return_counts=True)
    tasa = n / grupos
    x = w[:, None] * tasa[None, :]
    alguna = 1 - np.exp(-x)
    cercana = np.where(x < 1 / (2 * 365 * 24 * 60), w[:, None] / 2,
                       (1 - np.exp(-x) * (1 + x)) / (tasa[None, :] * np.maximum(alguna, 1e-300)))
    relativa = (alguna * cercana).sum(1) / alguna.sum(1) / w
    esperada = alguna.sum(1) - alguna[np.arange(len(t)), k]
    return 1 - 0.5 ** (v / (1 + esperada * (1 - relativa)))


def combinada(d, v, a):
    """Media ponderada publicada de severidad, acumulación y variedad, cada una corregida por lo que se espera al azar."""
    izquierda, derecha, w = parte(d["t"], MEDIO_MINUTO)
    distancia = ((1 - izquierda / 2) * izquierda + (1 - derecha / 2) * derecha) / (izquierda + derecha)
    de_acumulacion = 1 - 0.5 ** (a / (1 + distancia * w * (len(d["t"]) - 1) / len(np.unique(d["grupo"]))))
    return np.round(np.average([d["severidad"], de_acumulacion, variedad_corregida(d, v)], axis=0, weights=PESOS_PUBLICADOS), 12)


# ------------------------------------------------------------------ métrica
def auc(puntos, real, peso=None):
    """Probabilidad de que un ataque quede por encima de algo normal, con pesos. Un empate cuenta la mitad."""
    puntos, real = np.asarray(puntos, float), np.asarray(real, bool)
    peso = np.ones(len(puntos)) if peso is None else np.asarray(peso, float)
    _, k = np.unique(puntos, return_inverse=True)
    si, no = np.bincount(k, peso * real), np.bincount(k, peso * ~real)
    debajo = np.cumsum(no) - no
    return float((si * (debajo + no / 2)).sum() / (si.sum() * no.sum()))


def precision_media(puntos, real, peso):
    """Área bajo la curva de precisión y exhaustividad, con pesos. Los empates entran a la vez."""
    _, k = np.unique(-np.asarray(puntos, float), return_inverse=True)
    si, no = np.bincount(k, peso * real), np.bincount(k, peso * ~np.asarray(real, bool))
    return float((si / si.sum() * np.cumsum(si) / np.cumsum(si + no)).sum())


def peso_por_regla(regla):
    """Reparte el mismo peso total a cada regla, entre todas sus alertas."""
    _, k, n = np.unique(regla, return_inverse=True, return_counts=True)
    return 1 / n[k]


def calcular(d):
    v, a = variedad(d["t"], d["grupo"], d["regla"]), acumulacion(d["t"], d["grupo"])
    return {"severidad": d["severidad"], "variedad": v, "acumulación": a, "combinada": combinada(d, v, a)}


def medir(d, senales=None):
    """{señal: (AUC sin ajustar, AUC en el que todas las reglas pesan lo mismo)}."""
    peso = peso_por_regla(d["regla"])
    return {n: (auc(p, d["ataque"]), auc(p, d["ataque"], peso)) for n, p in (senales or calcular(d)).items()}


# ------------------------------------------------------------------ decisión (paso 3)
def decidir(mejoras, sin_ajustar):
    """Aplica el criterio del protocolo a las mejoras frente a la severidad, una por escenario."""
    d = np.asarray(mejoras, float)
    p = float(wilcoxon(d, method="exact").pvalue) if np.any(d) else 1.0
    consistente = bool(p < SIGNIFICACION and d.mean() > 0)
    relevante = bool(d.mean() >= MEJORA_MINIMA)
    if consistente and relevante:
        veredicto = "se adopta" if np.mean(sin_ajustar) >= 0 else "cumple, pero sin ajustar va al revés: hablarlo antes"
    else:
        veredicto = "indicio, no se adopta" if consistente or relevante else "no se adopta"
    return {"gana_en": int((d > 0).sum()), "de": len(d), "mejora_media": float(d.mean()), "p": p,
            "consistente": consistente, "relevante": relevante, "veredicto": veredicto}


def escenario(nombre):
    """Todas las medidas de un escenario: las que deciden y las informativas."""
    ficha = {}
    for fuente in ("equipo", "red"):
        d = leer(nombre, fuente)
        real, peso = d["ataque"], peso_por_regla(d["regla"])
        ficha[fuente] = {"alertas": len(real), "ataque": int(real.sum()), "ambiguas": d["ambiguas"],
                         "reglas": len(np.unique(d["regla"])), "grupos": len(np.unique(d["grupo"]))}
        if not real.any() or real.all():
            continue
        senales = calcular(d)
        ficha[fuente]["auc"] = {n: {"simple": a, "ajustada": b} for n, (a, b) in medir(d, senales).items()}
        ficha[fuente]["precision_media"] = {n: precision_media(p, real, peso) for n, p in senales.items()}
        ficha[fuente]["precision_media"]["al azar"] = float((peso * real).sum() / peso.sum())
        if fuente == "red":
            continue
        atacados = np.isin(d["grupo"], np.unique(d["grupo"][real]))
        dentro = {"equipos": len(np.unique(d["grupo"][real])), "normales": int((atacados & ~real).sum())}
        if dentro["normales"]:
            dentro |= {n: auc(p[atacados], real[atacados], peso_por_regla(d["regla"][atacados]))
                       for n, p in senales.items()}
        ficha["solo_equipos_atacados"] = dentro
        ventajas = {}
        for r in np.unique(d["regla"]):
            m = d["regla"] != r
            if real[m].any() and not real[m].all():
                ventajas[str(r)] = auc(senales["variedad"][m], real[m], peso[m]) - auc(senales["severidad"][m], real[m], peso[m])
        ficha["ventaja_sin_una_regla"] = {"mínima": min(ventajas.values()), "máxima": max(ventajas.values()),
                                          "regla_de_la_mínima": min(ventajas, key=ventajas.get)}
    return ficha


def paso_3():
    fichas = {}
    for nombre in DECIDEN:
        fichas[nombre] = escenario(nombre)
        f = fichas[nombre]
        print(nombre, {k: f["equipo"][k] for k in ("alertas", "ataque", "ambiguas", "reglas")},
              {n: round(x["ajustada"], 3) for n, x in f["equipo"]["auc"].items()}, flush=True)

    def mejora(senal, tipo):
        return [fichas[n]["equipo"]["auc"][senal][tipo] - fichas[n]["equipo"]["auc"]["severidad"][tipo] for n in DECIDEN]

    decision = {"variedad": decidir(mejora("variedad", "ajustada"), mejora("variedad", "simple"))}
    if decision["variedad"]["veredicto"] == "se adopta":
        decision["acumulación"] = decidir(mejora("acumulación", "ajustada"), mejora("acumulación", "simple"))
    SALIDA.write_text(json.dumps({"decision": decision, "escenarios": fichas}, ensure_ascii=False, indent=1) + "\n",
                      encoding="utf-8")
    for senal, x in decision.items():
        print(f"\n{senal}: gana en {x['gana_en']} de {x['de']}, mejora media {x['mejora_media']:+.3f}, p = {x['p']:.4f} -> "
              f"{x['veredicto'].upper()}")


def paso_2():
    coincide = []
    for fuente in ("equipo", "red"):
        d = leer(YA_PUBLICADO, fuente)
        medidas = medir(d)
        print(f"\n{YA_PUBLICADO}, {fuente}: {len(d['t'])} alertas, {d['ataque'].sum()} de ataque, "
              f"{len(np.unique(d['regla']))} reglas, {len(np.unique(d['grupo']))} grupos")
        for (nombre, (simple, ajustada)), publicada in zip(medidas.items(), PUBLICADO[fuente]):
            bien = abs(simple - publicada) <= MARGEN_REPRODUCCION
            coincide.append(bien)
            print(f"  {nombre:12s} publicada {publicada:.2f}  propia {simple:.4f}  {'coincide' if bien else 'NO COINCIDE'}"
                  f"   ajustada {ajustada:.4f}")
        print(f"  combinada    publicada {COMBINADA_PUBLICADA[fuente]:.2f}  propia {medidas['combinada'][0]:.4f}"
              f"  ajustada {medidas['combinada'][1]:.4f}  (orientativa: los pesos del artículo cambian algo en cada conjunto)")
        if fuente == "equipo":
            severidad = medidas["severidad"][1]
            mezcla = collections.defaultdict(set)
            for r, a in zip(d["regla"], d["ataque"]):
                mezcla[r].add(bool(a))
            print("  reglas solo de ataque / solo normales / mixtas:", sum(v == {True} for v in mezcla.values()),
                  sum(v == {False} for v in mezcla.values()), sum(len(v) == 2 for v in mezcla.values()))
    print(f"\nReproducción: {sum(coincide)} de {len(coincide)} cifras")
    print(f"Severidad ajustada: {severidad:.4f} (tope {TOPE_SEVERIDAD}) ->",
          "se para: no queda margen" if severidad > TOPE_SEVERIDAD else "queda margen")


def main():
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--decidir", action="store_true", help="paso 3: abre los siete escenarios que deciden")
    paso_3() if p.parse_args().decidir else paso_2()


if __name__ == "__main__":
    main()
