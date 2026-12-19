"""Factores de la prioridad de un incidente (F6.1). Funciones puras: sin red ni bases de datos.

Cada factor es un diccionario {name, value, origin, evidence} con `value` en [0, 1]. Un factor del que no
hay dato NO se devuelve con 0: va a la lista de los que faltan, con su motivo (scoring/model.md, D2).

  confidence         confianza de la deteccion / 100                                       observado
  tactic_progress    tactica mas avanzada en la matriz ATT&CK / numero de tacticas         observado
  asset_criticality  mayor criticidad de los activos de sus equipos / 10                   sintetico
  path_proximity     1 / (1 + pasos sin confirmar hasta el activo mas critico)             derivado
  exploitability     mayor EPSS de las vulnerabilidades de sus equipos o a su alcance      sintetico
  cti_match, anomaly sin dato en el MVP; se declaran siempre como ausentes

Los tres de contexto salen de los JSON de data/graph, que son los mismos documentos que se cargan en Neo4j.
"""
import json
from pathlib import Path

CATALOGO = Path("eval/portal/attack-catalogo-v19.json")
DATOS = Path("data/graph")

NOMBRES = ("confidence", "tactic_progress", "asset_criticality", "path_proximity", "exploitability",
           "cti_match", "anomaly")
SIN_GRAFO = "el escenario no tiene grafo"
MOTIVOS_MVP = {"cti_match": "sin coincidencias que medir: las direcciones del corpus son privadas",
               "anomaly": "el detector de anomalías no publica sus puntuaciones"}


def es(x, decimales=2):
    """Número en formato español, sin ceros sobrantes."""
    t = f"{x:.{decimales}f}"
    return (t.rstrip("0").rstrip(".") if "." in t else t).replace(".", ",")


def corto(equipo):
    """`NASHUA.dmevals.local` -> `NASHUA`, que es como se llaman los equipos en el grafo."""
    return equipo.split(".")[0].upper()


def tacticas(ruta=CATALOGO):
    """[{shortname, nombre}] en el orden de la matriz."""
    return json.loads(Path(ruta).read_text(encoding="utf-8"))["tacticas"]


def _factor(nombre, valor, origen, evidencia):
    if not 0 <= valor <= 1:
        raise ValueError(f"{nombre}: {valor} fuera de [0, 1]")
    return {"name": nombre, "value": round(valor, 4), "origin": origen, "evidence": evidencia}


# ------------------------------------------------------------------ contexto del grafo
def _unir(grupos, a, b):
    """Une los conjuntos de a y b (union-find con el camino corto)."""
    def raiz(x):
        while grupos.setdefault(x, x) != x:
            grupos[x] = grupos[grupos[x]]
            x = grupos[x]
        return x
    ra, rb = raiz(a), raiz(b)
    grupos[max(ra, rb)] = min(ra, rb)
    return raiz(a)


def contexto(escenario, derivada, sintetica, inventario):
    """Lo que necesitan los factores de un escenario, a partir de las tres capas del grafo."""
    props = {n["id"]: n["props"] for d in (inventario, sintetica, derivada) for n in d["nodos"]}
    etiquetas = {n["id"]: n["labels"] for d in (inventario, sintetica, derivada) for n in d["nodos"]}

    activos, vulnerabilidades, epss = {}, {}, {}
    for r in sintetica["relaciones"]:
        if r["tipo"] == "HOSTS":
            activos.setdefault(corto(props[r["origen"]]["name"]), []).append(
                {"nombre": props[r["destino"]]["name"], "criticidad": props[r["destino"]]["criticality"]})
        elif r["tipo"] == "HAS_VULN":
            v = props[r["destino"]]
            vulnerabilidades.setdefault(corto(props[r["origen"]]["name"]), set()).add(v["cve"])
            epss[v["cve"]] = v["epss"]

    # Grafo de derivación: qué necesita y qué concluye cada aplicación de regla.
    pre, concluye = {}, {}
    for r in derivada["relaciones"]:
        if r["tipo"] == "ENABLES":
            pre.setdefault(r["destino"], []).append(r["origen"])
        elif r["tipo"] == "CONCLUDES":
            concluye[r["origen"]] = r["destino"]

    alcance, grupos, por_campana = {}, {}, {}
    for id_, p in props.items():
        if "RuleApp" not in etiquetas[id_]:
            continue
        cve = p["app"].rsplit("|", 1)[-1]
        if cve in epss:
            for estado in pre.get(id_, []):
                if props[estado].get("kind") == "exec":
                    alcance.setdefault(corto(props[estado]["host"]), set()).add(cve)
        # Dos campañas son del mismo ataque si sus pasos confirmados comparten algún estado.
        if p["confirmed"] or p["basis"] == "trivial":
            estados = [e for e in pre.get(id_, []) + [concluye[id_]] if props[e]["state"] != "adversario"]
            for otro in estados[1:]:
                _unir(grupos, estados[0], otro)
            for c in p["confirmed_by"]:
                if c.startswith("campana:"):
                    por_campana.setdefault(c.split(":", 1)[1], []).extend(estados)

    raices = {}
    for c, estados in por_campana.items():
        for e in estados[1:]:
            _unir(grupos, estados[0], e)
    for c, estados in por_campana.items():
        raices[c] = _unir(grupos, estados[0], estados[0])
    # Los ataques se numeran por su primera campaña, para que el nombre no dependa de los identificadores.
    inicio = {}
    for c, raiz in raices.items():
        inicio[raiz] = min(inicio.get(raiz, float("inf")), props[c]["first_seen"])
    orden = {raiz: i for i, raiz in enumerate(sorted(inicio, key=lambda r: (inicio[r], r)), 1)}

    rutas = [p for id_, p in props.items() if "AttackPath" in etiquetas[id_]]
    objetivo = None
    if rutas:
        tope = max(p["criticality"] for p in rutas)
        # Con más evidencia primero; a igualdad, la más corta. El id deshace el último empate.
        objetivo = min((p for p in rutas if p["criticality"] == tope),
                       key=lambda p: (p["hypothetical_steps"], p["steps"], p["id"]))
    return {"escenario": escenario, "activos": activos, "epss": epss, "ruta": objetivo,
            "vulnerabilidades": vulnerabilidades, "alcance": alcance,
            "grupo": {c: f"{escenario}/ataque-{orden[r]}" for c, r in raices.items()}}


def leer_contexto(escenario, reglas="v2", datos=DATOS):
    def leer(nombre):
        return json.loads((Path(datos) / nombre).read_text(encoding="utf-8"))
    return contexto(escenario, leer(f"derivada-{escenario}-{reglas}.json"), leer(f"sintetica-{escenario}.json"),
                    leer(f"inventario-{escenario}.json"))


# ------------------------------------------------------------------ factores
def confidence(campana):
    c = campana["confidence_score"]
    return _factor("confidence", c / 100, "observado", f"{c} sobre 100")


def tactic_progress(campana, matriz):
    posicion = {t["shortname"]: i for i, t in enumerate(matriz, 1)}
    desconocidas = sorted(set(campana["tactic_names"]) - set(posicion))
    if desconocidas:
        raise ValueError(f"Tácticas que no están en la matriz: {desconocidas}")
    if not campana["tactic_names"]:
        return None
    ultima = max(campana["tactic_names"], key=posicion.get)
    n = posicion[ultima]
    return _factor("tactic_progress", n / len(matriz), "observado",
                   f"llega a {matriz[n - 1]['nombre']}, la táctica {n} de las {len(matriz)} de la matriz ATT&CK")


def asset_criticality(equipos, ctx):
    candidatos = [(a["criticidad"], a["nombre"], e) for e in equipos for a in ctx["activos"].get(e, [])]
    if not candidatos:
        return None
    criticidad, nombre, _ = max(candidatos, key=lambda c: (c[0], c[1]))
    return _factor("asset_criticality", criticidad / 10, "sintetico",
                   f"afecta a «{nombre}», con criticidad {criticidad} sobre 10")


def path_proximity(campana_id, ctx):
    """Solo si el razonador explica la campaña: si no, no se sabe si pertenece a la ruta."""
    ruta = ctx["ruta"]
    if ruta is None or campana_id not in ctx["grupo"]:
        return None
    n = ruta["hypothetical_steps"]
    faltan = ("no queda ningún paso sin confirmar" if n == 0 else
              f"queda{'n' if n > 1 else ''} {n} paso{'s' if n > 1 else ''} sin confirmar")
    nota = ", y la ruta se apoya en una vulnerabilidad sintética" if ruta["uses_synthetic"] else ""
    return _factor("path_proximity", 1 / (1 + n), "derivado", f"en la ruta hasta «{ruta['asset']}» {faltan}{nota}")


def exploitability(equipos, ctx):
    cves = {c for e in equipos for c in ctx["vulnerabilidades"].get(e, set()) | ctx["alcance"].get(e, set())}
    if not cves:
        return None
    cve = max(cves, key=lambda c: (ctx["epss"][c], c))
    return _factor("exploitability", ctx["epss"][cve], "sintetico",
                   f"tiene a su alcance {cve}, con una probabilidad de explotación EPSS de {es(ctx['epss'][cve], 4)}")


def calcular(campana, ctx, matriz):
    """(factores presentes, {factor ausente: motivo}) de una campaña. `ctx` es None si no hay grafo."""
    equipos = sorted({corto(d) for d in campana["devices"]})
    posibles = {"confidence": confidence(campana), "tactic_progress": tactic_progress(campana, matriz)}
    motivos = dict(MOTIVOS_MVP) | {"tactic_progress": "la campaña no tiene tácticas"}
    if ctx is None:
        motivos |= {n: SIN_GRAFO for n in ("asset_criticality", "path_proximity", "exploitability")}
    else:
        posibles |= {"asset_criticality": asset_criticality(equipos, ctx),
                     "path_proximity": path_proximity(campana["campaign_id"], ctx),
                     "exploitability": exploitability(equipos, ctx)}
        motivos |= {"asset_criticality": "sus equipos no tienen activos declarados",
                    "path_proximity": "el razonador no explica la campaña",
                    "exploitability": "no hay vulnerabilidades declaradas a su alcance"}
    presentes = [posibles[n] for n in NOMBRES if posibles.get(n)]
    hay = {f["name"] for f in presentes}
    return presentes, {n: motivos[n] for n in NOMBRES if n not in hay}
