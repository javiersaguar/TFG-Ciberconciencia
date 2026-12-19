"""¿Ordena mejor la variedad que la severidad? Señales, métrica y comprobación previa (paso 2 del protocolo).

El protocolo está en scoring/protocolo-ataque-normal.md. Este módulo solo abre `russellmitchell`, el escenario de AIT que
ya está publicado: comprueba que las señales reproducen las cifras del artículo y si la severidad deja margen. Los siete
escenarios que deciden no se abren aquí.

Señales de Uetz et al. (arXiv:2609.02465), escritas desde cero a partir de su definición.

Uso (desde la raíz del repo):
  .venv/bin/python -m scoring.ataque_normal
"""
import collections
import csv
import datetime as dt
import io
import json
import zipfile
from pathlib import Path

import numpy as np

ALERTAS = Path("data/external/ait-alert-data-set/ait_ads.zip")
ETIQUETAS = Path("data/external/ait-alert-data-set-etiquetas/alerts_csv.zip")
YA_PUBLICADO = "russellmitchell"
MEDIA_HORA, MEDIO_MINUTO = 1800.0, 30.0
MARGEN_REPRODUCCION, TOPE_SEVERIDAD = 0.02, 0.95
# Tabla 4 del artículo: severidad, variedad en 1 h y acumulación en 1 min.
PUBLICADO = {"equipo": (0.99, 1.00, 1.00), "red": (0.81, 0.96, 0.66)}
# En Suricata, 1 es lo más grave. Los valores son los del artículo.
NIVEL_SURICATA = {1: 0.75, 2: 0.50, 3: 0.25}


# ------------------------------------------------------------------ datos
def leer(escenario, fuente, alertas=ALERTAS, etiquetas=ETIQUETAS):
    """Columnas de las alertas de un escenario, con la etiqueta de su evento.

    fuente «equipo»: Wazuh sobre registros de equipo, agrupadas por equipo. «red»: Suricata, agrupadas por IP de origen.
    Las alertas que Wazuh genera a partir de las de Suricata no entran en ninguna de las dos.
    """
    real = {}
    with zipfile.ZipFile(etiquetas).open(f"alerts_csv/{escenario}_alerts.txt") as f:
        for r in csv.DictReader(io.TextIOWrapper(f, encoding="utf-8")):
            clave, ataque = (r["name"], int(float(r["time"])), r["ip"]), r["event_label"] != "-"
            if real.setdefault(clave, ataque) != ataque:
                raise ValueError(f"Etiquetas contradictorias en {escenario}: {clave}")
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
            filas.append((t, grupo, tipo, nivel, real[nombre, int(t), a["agent"]["ip"]]))
    filas.sort(key=lambda x: x[0])
    t, grupo, tipo, nivel, ataque = zip(*filas)
    return {"t": np.array(t), "grupo": np.array(grupo), "regla": np.array(tipo), "severidad": np.array(nivel),
            "ataque": np.array(ataque)}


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


# ------------------------------------------------------------------ métrica
def auc(puntos, real, peso=None):
    """Probabilidad de que un ataque quede por encima de algo normal, con pesos. Un empate cuenta la mitad."""
    puntos, real = np.asarray(puntos, float), np.asarray(real, bool)
    peso = np.ones(len(puntos)) if peso is None else np.asarray(peso, float)
    _, k = np.unique(puntos, return_inverse=True)
    si, no = np.bincount(k, peso * real), np.bincount(k, peso * ~real)
    debajo = np.cumsum(no) - no
    return float((si * (debajo + no / 2)).sum() / (si.sum() * no.sum()))


def peso_por_regla(regla):
    """Reparte el mismo peso total a cada regla, entre todas sus alertas."""
    _, k, n = np.unique(regla, return_inverse=True, return_counts=True)
    return 1 / n[k]


def medir(d):
    """{señal: (AUC sin ajustar, AUC en el que todas las reglas pesan lo mismo)}."""
    senales = {"severidad": d["severidad"], "variedad": variedad(d["t"], d["grupo"], d["regla"]),
               "acumulación": acumulacion(d["t"], d["grupo"])}
    peso = peso_por_regla(d["regla"])
    return {n: (auc(p, d["ataque"]), auc(p, d["ataque"], peso)) for n, p in senales.items()}


def main():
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


if __name__ == "__main__":
    main()
