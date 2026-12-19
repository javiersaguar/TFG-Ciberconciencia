"""Exploración de mejoras para el Pilar C. NO es una evaluación: las etiquetas ya se habían visto.

Sirve para decidir qué merece la pena probar (scoring/mejoras.md). Ninguna cifra de aquí se publica como resultado.

Uso (desde la raíz del repo, con ClickHouse levantado). Solo lee:
  .venv/bin/python -m scoring.exploracion
"""
import collections
import csv
import re

import numpy as np
from scipy.stats import norm, rankdata

from scoring import ataque_normal, evaluar, factors, score
from scoring.filas_windows import episodios

NIVEL = {"informational": 0, "low": 1, "medium": 2, "high": 3, "critical": 4}
# Media de la tabla 5 de Uetz et al. (arXiv:2609.02465): severidad, acumulación en 1 min y variedad en 1 h.
PESOS_PUBLICADOS = (0.12, 0.24, 0.44)
CULPABLES = {"Uncommon Process Access Rights For Target Image", "Suspicious SYSTEM User Process Creation",
             "HackTool - Generic Process Access", "Dumping of Sensitive Hives Via Reg.EXE",
             "Remote LSASS Process Access Through Windows Remote Management"}


def fiabilidad(reglas, real, grupos, suavizado=2.0):
    """Proporción de campañas reales de cada regla, calculada sin el grupo de la campaña que se puntúa."""
    nombres = {r: k for k, r in enumerate(sorted({r for x in reglas for r in x}))}
    x = np.zeros((len(reglas), len(nombres)))
    for i, rs in enumerate(reglas):
        x[i, [nombres[r] for r in rs]] = 1
    real, grupos, p = np.asarray(real, float), np.asarray(grupos), np.zeros(len(reglas))
    for g in np.unique(grupos):
        dentro = grupos == g
        base = real[~dentro].mean()
        por_regla = (x[~dentro].T @ real[~dentro] + suavizado * base) / (x[~dentro].sum(0) + suavizado)
        n = x[dentro].sum(1)
        p[dentro] = np.where(n > 0, x[dentro] @ por_regla / np.maximum(n, 1), base)
    return np.round(p, 9)


def ventanas(alertas):
    """{alerta: (acumulación en 1 min, variedad en 1 h)} en su equipo, con ventana triangular centrada."""
    por_equipo, salida = collections.defaultdict(list), {}
    for id_, dataset, equipo, t, regla, _ in alertas:
        por_equipo[dataset, equipo].append((t, regla, id_))
    for lista in por_equipo.values():
        t = np.array([a[0] for a in lista])
        reglas = np.array([a[1] for a in lista])
        for i, (ti, _, id_) in enumerate(lista):
            peso = lambda ancho: np.clip(1 - np.abs(t - ti) / (ancho / 2), 0, None)
            hora = peso(3600.0)
            salida[id_] = (float(peso(60.0).sum()), float(sum(hora[reglas == r].max() for r in np.unique(reglas))))
    return salida


def satura(x):
    """Cuenta -> [0, 1): una sola alerta vale 0 y cada una más pesa menos."""
    return 1 - 1 / np.maximum(np.asarray(x, float), 1)


def combinar(nivel, acumulacion, variedad):
    w = PESOS_PUBLICADOS
    return np.round(w[0] * np.asarray(nivel) / 4 + w[1] * satura(acumulacion) + w[2] * satura(variedad), 9)


def potencia(reales, falsas, auc_base, auc_nuevo, correlacion=0.3, n=2000, semilla=1):
    """Probabilidad de que una mejora real salga significativa (dos órdenes normales con esa correlación)."""
    rng = np.random.default_rng(semilla)
    media = np.sqrt(2) * norm.ppf([auc_base, auc_nuevo])
    y = np.r_[np.ones(reales), np.zeros(falsas)]

    def muestra(m, mu):
        return rng.normal(size=(m, 1)) * correlacion ** 0.5 + rng.normal(size=(m, 2)) * (1 - correlacion) ** 0.5 + mu

    d = []
    for _ in range(n):
        x = np.vstack([muestra(reales, media), muestra(falsas, 0)])
        d.append(evaluar.auc(x[:, 1], y) - evaluar.auc(x[:, 0], y))
    return float(np.mean(np.array(d) > 1.96 * np.std(d)))


def parte_silenciosa():
    """AUC ajustado en los siete escenarios de AIT como si los escaneos no hubieran existido."""
    filas = []
    for nombre in ataque_normal.DECIDEN:
        d = ataque_normal.leer(nombre, "equipo")
        m = ~np.isin(d["fase"], ("dirb", "wpscan", "service_scan", "network_scan"))
        t, grupo, regla, real = d["t"][m], d["grupo"][m], d["regla"][m], d["ataque"][m]
        peso = ataque_normal.peso_por_regla(regla)
        filas.append([ataque_normal.auc(p, real, peso) for p in (
            d["severidad"][m], ataque_normal.variedad(t, grupo, regla), ataque_normal.acumulacion(t, grupo))])
        print(f"   {nombre:9s} {real.sum():3d} alertas de ataque  " + "  ".join(f"{x:.2f}" for x in filas[-1]), flush=True)
    print("   media                           " + "  ".join(f"{x:.2f}" for x in np.mean(filas, axis=0)))


def agrupar(t, grupo, regla, severidad, ataque, hueco=3600.0):
    """Una fila por episodio: misma regla y mismo equipo, sin huecos de más de una hora. Cada fila toma el máximo."""
    k = episodios(t, grupo, regla, hueco)
    filas = k.max() + 1
    variedad, peor, real = np.zeros(filas), np.zeros(filas), np.zeros(filas, bool)
    np.maximum.at(variedad, k, ataque_normal.variedad(t, grupo, regla))
    np.maximum.at(peor, k, severidad)
    np.logical_or.at(real, k, ataque)
    return peor, variedad, real, k


def puesto(x):
    return rankdata(x) / len(x)


def repeticiones_en_una_fila(alertas):
    """¿Qué pasa si las alertas repetidas se ven como una sola fila? AUC sin ajustar, fila a fila."""
    medias = collections.defaultdict(list)
    for nombre in ataque_normal.DECIDEN:
        partes = []
        for fuente in ("equipo", "red"):
            d = ataque_normal.leer(nombre, fuente)
            s, v, y, k = agrupar(d["t"], d["grupo"], d["regla"], d["severidad"], d["ataque"])
            partes.append((s, v, y))
            if fuente == "equipo":
                medias["equipo"].append((len(k), len(y), y.sum(), ataque_normal.auc(s, y), ataque_normal.auc(v, y),
                                         ataque_normal.auc(np.rint(v) * 10 + s, y)))
            exfiltracion = np.unique(k[d["fase"] == "dnsteal"])
            if len(exfiltracion):
                print(f"   {nombre}: {(d['fase'] == 'dnsteal').sum()} alertas de exfiltración -> {len(exfiltracion)} filas; "
                      f"por variedad, la mejor queda en el {100 * (1 - puesto(v)[exfiltracion].max()):.1f} % más alto de su lista")
        s, v, y = (np.concatenate(x) for x in zip(*partes))
        medias["todo"].append((len(y), y.sum(), ataque_normal.auc(s, y), ataque_normal.auc(v, y),
                               ataque_normal.auc(np.maximum(puesto(s), puesto(v)), y)))
    a, f, r, s, v, redondeada = np.mean(medias["equipo"], axis=0)
    print(f"   equipo, media de los siete: {a:.0f} alertas -> {f:.0f} filas, {r:.0f} de ataque. AUC: severidad {s:.2f}, variedad {v:.2f}")
    print(f"   equipo, variedad redondeada y luego severidad: {redondeada:.2f}")
    print("   equipo, variedad por escenario:", " ".join(f"{x[4]:.2f}" for x in medias["equipo"]))
    f, r, s, v, m = np.mean(medias["todo"], axis=0)
    print(f"   equipo y red juntos: {f:.0f} filas, {r:.0f} de ataque. AUC: severidad {s:.2f}, variedad {v:.2f}, mejor puesto de las dos {m:.2f}")

    t, grupo, regla = np.array([x[3] for x in alertas]), np.array([f"{x[1]}|{x[2]}" for x in alertas]), np.array([x[4] for x in alertas])
    s, v, y, k = agrupar(t, grupo, regla, np.array([NIVEL[x[5]] for x in alertas]), np.array([x[1].endswith("-ataque") for x in alertas]))
    print(f"   alertas propias: {len(t)} -> {len(y)} filas")
    vm = np.unique(k[np.array([x[1].startswith("VM-") for x in alertas])])
    print(f"   máquina virtual: {len(vm)} filas, {y[vm].sum()} de ataque. AUC: severidad {ataque_normal.auc(s[vm], y[vm]):.2f}, "
          f"variedad {ataque_normal.auc(v[vm], y[vm]):.2f}, mejor puesto de las dos "
          f"{ataque_normal.auc(np.maximum(puesto(s[vm]), puesto(v[vm])), y[vm]):.2f}")


def familia(dataset, titulo):
    texto = f"{dataset} {titulo}".lower()
    claves = ("lsass_campaign", "comiset", "empire", "covenant", "purplesharp", "rubeus", "apt29", "herpaderping",
              "dumpert", "comsvcs", "vm-tfg")
    return next((k for k in claves if k in texto), dataset)


def main():
    import clickhouse_connect

    ch = clickhouse_connect.get_client(host="127.0.0.1", port=8123, username="tfg", password="tfg", database="tfg")
    campanas, _ = score.leer_campanas()
    campanas = sorted(campanas, key=lambda c: c["campaign_id"])
    real_por_id, _ = evaluar.etiquetas(campanas)
    matriz = factors.tacticas()
    ids = [c["campaign_id"] for c in campanas]
    real = np.array([real_por_id[i] for i in ids])
    patron = np.array([c["pattern_id"] for c in campanas])
    captura = [c["dataset_id"] for c in campanas]
    with evaluar.VERDAD.open(encoding="utf-8", newline="") as f:
        titulo = {r["dataset_id"]: r["titulo"] for r in csv.DictReader(f)}
    with evaluar.REVISION.open(encoding="utf-8", newline="") as f:
        categoria = {r["campaign_id"]: r["categoria"] for r in csv.DictReader(f)}

    alertas = ch.query("SELECT alert_id, dataset_id, device_hostname, toUnixTimestamp64Milli(time) / 1000, rule_title, "
                       "rule_level FROM tfg.alerts_v2 FINAL").result_rows
    regla, nivel = {a[0]: a[4] for a in alertas}, {a[0]: NIVEL[a[5]] for a in alertas}
    evidencia = dict(ch.query("SELECT campaign_id, related_event_uids FROM tfg.campaigns_v2 FINAL").result_rows)
    reglas = [sorted({regla[u] for u in evidencia[i] if u in regla}) for i in ids]
    valores = np.array([[f["value"] for f in factors.calcular(c, None, matriz)[0]] for c in campanas])
    iguales = np.round(valores.mean(1), 9)
    v = ventanas(alertas)
    severidad = np.array([c["severity_id"] for c in campanas])

    def fila(nombre, p, y=real):
        por_patron = "  ".join(f"{k} {evaluar.auc(np.asarray(p)[patron == k], y[patron == k]):.2f}" for k in ("P1", "P3"))
        print(f"{nombre:44s} AUC {evaluar.auc(p, y):.3f}  {por_patron}  P@10 {evaluar.precision_en(p, y, 10):.2f}")

    print("1) ¿Qué son las falsas?", dict(collections.Counter(categoria[i] for i, r in zip(ids, real) if not r)))
    for nombre in sorted({x for rs, y in zip(reglas, real) if not y for x in rs}):
        con = np.array([nombre in rs for rs in reglas])
        if nombre in CULPABLES:
            print(f"   {nombre}: {(con & ~real).sum()} falsas, {(con & real).sum()} reales")
    print("   falsas sin ninguna de las cinco:", sum(not y and not CULPABLES & set(rs) for rs, y in zip(reglas, real)))
    print(f"   potencia para detectar +0,10 de AUC con 54 reales y 15 falsas: {potencia(54, 15, 0.58, 0.68):.2f}")
    print("\n2) Campañas reales frente a falsas")
    fila("severidad (B3)", severidad)
    fila("pesos iguales (v1)", iguales)
    fila("media geométrica en vez de aritmética", np.round(np.sqrt(valores.prod(1)), 9))
    medias = np.array([np.mean([v[u] for u in evidencia[i] if u in v], axis=0) for i in ids])
    fila("severidad, acumulación y variedad publicadas", combinar(severidad - 1, medias[:, 0], medias[:, 1]))
    factor = 1 - 0.5 ** medias[:, 1]
    fila("pesos iguales, con la variedad como tercer factor", np.round(np.c_[valores, factor].mean(1), 9))
    benigno = {d for d, o in ch.query("SELECT dataset_id, origen FROM tfg.verdad_datasets").result_rows if o == "fa_benigno"}
    normal = [v[a[0]][1] for a in alertas if a[1] in benigno]
    print(f"   variedad media: {np.median(medias[:, 1]):.1f} en la campaña mediana (factor {np.median(factor):.2f}) y "
          f"{np.median(normal):.1f} en la alerta normal mediana de COMISET")
    print(f"   campañas por encima de las {len(normal)} alertas normales de COMISET: {(medias[:, 1] > max(normal)).sum()} de {len(ids)}")
    fila("nº de reglas distintas en la evidencia", [len(r) for r in reglas])
    for nombre, grupos in (("captura", captura), ("familia de herramienta", [familia(d, titulo.get(d, "")) for d in captura]),
                           ("mes de la captura", [re.sub(r"SDWIN-(\d{4}).*", r"\1", d) for d in captura])):
        fila(f"fiabilidad de la regla, sin la {nombre}" if nombre == "captura" or nombre[0] == "f"
             else f"fiabilidad de la regla, sin el {nombre}", fiabilidad(reglas, real, grupos))
    nashua = np.array([r and not i.startswith("585dd855") for i, r in zip(ids, real)])
    fila("severidad, con NASHUA como falsa", severidad, nashua)
    fila("pesos iguales, con NASHUA como falsa", iguales, nashua)

    print("\n3) Ataque frente a actividad normal, alerta a alerta, en la máquina virtual propia")
    vm = [a for a in alertas if a[1].startswith("VM-")]
    ataque = np.array([a[1].endswith("ataque") for a in vm])
    n = np.array([nivel[a[0]] for a in vm])
    acumulacion, variedad = (np.array([v[a[0]][k] for a in vm]) for k in (0, 1))
    print(f"   {ataque.sum()} alertas en la ventana de ataque y {(~ataque).sum()} en la línea base")
    for nombre, p in (("severidad de la regla", n), ("variedad en 1 h", variedad), ("acumulación en 1 min", acumulacion),
                      ("las tres con los pesos publicados", combinar(n, acumulacion, variedad))):
        print(f"   {nombre:36s} AUC {evaluar.auc(p, ataque):.3f}")

    print("\n4) Siete escenarios de AIT sin los escaneos: severidad, variedad y acumulación (AUC ajustado)")
    parte_silenciosa()

    print("\n5) Las repeticiones en una sola fila")
    repeticiones_en_una_fila(alertas)


if __name__ == "__main__":
    main()
