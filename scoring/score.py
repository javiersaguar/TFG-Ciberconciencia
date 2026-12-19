"""Puntuación explicable de un incidente (F6.1): suma ponderada de factores, con su desglose y su narrativa.

  puntuacion = suma de (peso * valor) de los factores presentes, con los pesos repartidos entre ellos
  cobertura  = parte del peso total que tiene dato

Los pesos son iguales (scoring/model.md, D3). Un factor ausente no cuenta como 0: su peso se reparte entre los
presentes y la cobertura baja (D2). Por eso solo se comparan entre sí incidentes con la misma cobertura.

Uso (desde la raíz del repo, con ClickHouse levantado). Solo lee:
  .venv/bin/python -m scoring.score                      # las 69, ordenadas
  .venv/bin/python -m scoring.score <campaign_id>        # el desglose de una
"""
import argparse
import json

from scoring import factors

VERSION = "v1"
PESOS = {"confidence": 0.2, "tactic_progress": 0.2, "asset_criticality": 0.2, "path_proximity": 0.2,
         "exploitability": 0.2}
DECIMALES = 4

ETIQUETAS = {"confidence": "la confianza de la detección", "tactic_progress": "el avance táctico",
             "asset_criticality": "la criticidad del activo", "path_proximity": "la proximidad al activo crítico",
             "exploitability": "la explotabilidad", "cti_match": "la coincidencia con inteligencia de amenazas",
             "anomaly": "la anomalía"}


def ponderar(presentes, pesos=PESOS):
    """(pesos normalizados entre los presentes, cobertura)."""
    con_dato = {f["name"]: pesos[f["name"]] for f in presentes if f["name"] in pesos}
    total = sum(con_dato.values())
    if not total:
        raise ValueError("Ningún factor con peso tiene dato: no se puede puntuar")
    return {n: p / total for n, p in con_dato.items()}, total / sum(pesos.values())


def valor(presentes, pesos=PESOS):
    """Solo la puntuación, sin redondear: para el análisis de sensibilidad."""
    w, _ = ponderar(presentes, pesos)
    return sum(w[f["name"]] * f["value"] for f in presentes if f["name"] in w)


def _lista(partes):
    return partes[0] if len(partes) == 1 else ", ".join(partes[:-1]) + " y " + partes[-1]


def narrar(desglose, ausentes):
    """Frase construida con plantillas. No añade ninguna cifra que no esté en la evidencia de los factores."""
    orden = sorted(desglose, key=lambda f: (-f["contribution"], factors.NOMBRES.index(f["name"])))
    partes = [f"{ETIQUETAS[f['name']]} ({f['evidence']})" for f in orden]
    frases = [f"Lo que más sube la prioridad es {partes[0]}."]
    if partes[1:]:
        frases.append(f"Después, {'; '.join(partes[1:])}.")
    sinteticos = [ETIQUETAS[f["name"]] for f in desglose if f["origin"] == "sintetico"]
    if sinteticos:
        frases.append(f"Dato sintético, no observado: {_lista(sinteticos)}.")
    if ausentes:
        frases.append(f"Sin dato, y por tanto sin contar: {_lista([ETIQUETAS[n] for n in ausentes])}.")
    return " ".join(frases)


def puntuar(campana, ctx, matriz, pesos=PESOS):
    """El incidente completo de una campaña, según el contrato de scoring/model.md."""
    presentes, ausentes = factors.calcular(campana, ctx, matriz)
    w, cobertura = ponderar(presentes, pesos)
    desglose = [{"name": f["name"], "value": f["value"], "weight": round(w[f["name"]], DECIMALES),
                 "contribution": round(w[f["name"]] * f["value"], DECIMALES),
                 "origin": f["origin"], "evidence": f["evidence"]} for f in presentes if f["name"] in w]
    return {"incident_id": campana["campaign_id"],
            "attack_group": ctx["grupo"].get(campana["campaign_id"]) if ctx else None,
            # La suma de lo que se enseña, no el redondeo de la suma: el desglose siempre cuadra.
            "score": round(sum(f["contribution"] for f in desglose), DECIMALES),
            "coverage": round(cobertura, DECIMALES),
            "factors": desglose, "missing": list(ausentes), "missing_reasons": ausentes,
            "narrative": narrar(desglose, list(ausentes)), "weights_version": VERSION}


def ordenar(incidentes):
    """Ordena por cobertura y puntuación, y numera `rank` dentro de cada cobertura. Los empates comparten puesto."""
    orden = sorted(incidentes, key=lambda i: (-i["coverage"], -i["score"], i["incident_id"]))
    anterior, puesto, en_grupo = None, 0, 0
    for i in orden:
        if anterior is None or anterior["coverage"] != i["coverage"]:
            puesto, en_grupo = 1, 1
        else:
            en_grupo += 1
            if anterior["score"] != i["score"]:
                puesto = en_grupo
        i["rank"] = puesto
        anterior = i
    return orden


# ------------------------------------------------------------------ lectura
def leer_campanas(cliente=None):
    """Las campañas de la versión en uso, como diccionarios, y el escenario de cada dataset con grafo."""
    from graph.inventory.extraer import ESCENARIOS, TABLAS_CAMPANAS
    from graph.pipeline import CAMPANAS, conexiones
    if cliente is None:
        import clickhouse_connect
        cliente = clickhouse_connect.get_client(**conexiones()["clickhouse"], username="tfg", password="tfg", database="tfg")
    r = cliente.query(
        "SELECT campaign_id, pattern_id, dataset_id, title, first_seen, last_seen, severity_id, confidence_score, devices, "
        f"technique_ids, tactic_names, stages, related_events_count FROM tfg.{TABLAS_CAMPANAS[CAMPANAS]} FINAL ORDER BY campaign_id")
    return ([dict(zip(r.column_names, f)) for f in r.result_rows],
            {cfg["dataset_id"]: e for e, cfg in ESCENARIOS.items()})


def puntuar_todas(campanas, escenarios, pesos=PESOS):
    """[(campaña, incidente)] de todas, ordenadas."""
    matriz = factors.tacticas()
    contextos = {e: factors.leer_contexto(e) for e in sorted(set(escenarios.values()))}
    por_id = {c["campaign_id"]: c for c in campanas}
    incidentes = ordenar([puntuar(c, contextos.get(escenarios.get(c["dataset_id"])), matriz, pesos) for c in campanas])
    return [(por_id[i["incident_id"]], i) for i in incidentes]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("campaign_id", nargs="?")
    args = ap.parse_args()
    pares = puntuar_todas(*leer_campanas())
    if args.campaign_id:
        elegidos = [i for _, i in pares if i["incident_id"].startswith(args.campaign_id)]
        if not elegidos:
            raise SystemExit(f"No hay ninguna campaña {args.campaign_id}")
        print(json.dumps(elegidos, indent=1, ensure_ascii=False))
        return
    for c, i in pares:
        print(f"{i['coverage']:.1f}  {i['rank']:>2}  {i['score']:.4f}  {c['pattern_id']}  {i['incident_id'][:8]}  "
              f"{c['title'][:62]:<62}  {i['attack_group'] or ''}")


if __name__ == "__main__":
    main()
