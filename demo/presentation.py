"""Vista local para la demo. Solo presenta campos seleccionados del análisis cerrado."""
from datetime import datetime, timezone

# Revisión manual de Javier, 20-12-2026. Véase scoring/mejoras.md.
FALSE_POSITIVE = "585dd85597067feb6f034d6745061d50"


def utc(ms):
    return datetime.fromtimestamp(ms / 1000, timezone.utc).isoformat(timespec="milliseconds")


def build_view(rows, routes, incidents):
    by_id = {i["incident_id"]: i for i in incidents}
    cards = []
    for row in rows:
        key = row["id"]
        incident = by_id[key]
        reviewed = key == FALSE_POSITIVE
        factors = [{k: f[k] for k in ("name", "origin", "contribution")} for f in incident["factors"]]
        cards.append({
            "id": key, "pattern": row["pattern"], "hosts": row["hosts"],
            "start_utc": utc(row["start_ms"]), "end_utc": utc(row["end_ms"]),
            "stages": row["stages"], "evidence_count": len(row["evidence"]),
            "confidence": row["confidence"], "score_before_review": incident["score"],
            "rank_before_review": incident["rank"], "coverage": incident["coverage"],
            "factors": factors, "missing": incident["missing"],
            "review": "Falso positivo M" if reviewed else "Detección de referencia",
            "note": ("Enumeración de procesos. No acredita robo de credenciales en NASHUA. "
                     "El movimiento lateral P2 es independiente.") if reviewed else "",
            "exclude_from_automatic_response": reviewed,
        })
    return {
        "scenario": "DMEVALS · APT29 día 1", "mode": "Análisis posterior al cierre del lote",
        "execution_enabled": False, "campaigns": cards, "routes_before_review": routes,
        "warning": ("Prioridades y rutas del motor antes de la revisión humana. "
                    "Los pasos respaldados por la campaña P1 de NASHUA requieren revisión."),
    }


def render(view):
    lines = ["# DMEVALS · APT29 día 1", "", view["mode"] + ". Ejecución de medidas deshabilitada.",
             "", view["warning"], "", "## Cronología de detecciones", "",
             "| Inicio UTC | Patrón | Equipo | Evidencias | Confianza | Prioridad previa | Revisión |",
             "|---|---|---|---:|---:|---:|---|"]
    for c in view["campaigns"]:
        host = " → ".join(c["hosts"])
        lines.append(f"| {c['start_utc'][11:23]} | {c['pattern']} | {host} | {c['evidence_count']} "
                     f"| {c['confidence']}/100 | {c['score_before_review']:.4f} | {c['review']} |")
    lines.extend(["", "## Qué revisa el analista", ""])
    names = {"volcado_a_disco": "volcado a disco", "acceso_lsass": "acceso a LSASS",
             "conexion_lateral": "conexión lateral", "ejecucion_remota": "ejecución remota",
             "credenciales": "indicio de acceso a credenciales"}
    for c in view["campaigns"]:
        lines.append(f"- **{c['pattern']} · {' → '.join(c['hosts'])}** · " + " → ".join(names.get(s, s) for s in c["stages"]))
        if c["note"]:
            lines.append("  " + c["note"] + " Excluir de la respuesta automática.")
    lines.extend(["", "## Rutas calculadas antes de la revisión", ""])
    for r in view["routes_before_review"]:
        lines.append(f"- {r['activo']} · {', '.join(r['criterios'])} · "
                     f"{r['confirmados']} de {r['pasos']} pasos respaldados por el motor.")
    return "\n".join(lines) + "\n"
