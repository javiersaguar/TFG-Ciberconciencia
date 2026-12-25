"""Carga en ClickHouse el catálogo de las reglas Sigma que usa el detector (portal, 24-12-2026).

El detector solo guarda en cada alerta el título y el nivel de la regla. Para explicar una evidencia hace falta además
qué busca, cuándo se equivoca (`falsepositives`) y quién la escribió; y para saber qué técnicas quedan sin cubrir hacen
falta también las reglas que no han saltado. No toca el detector ni las alertas: lee los mismos ficheros.

Uso (desde la raíz del repo, con ClickHouse levantado y las reglas en data/sigma):
  .venv/bin/python -m detection.cargar_reglas
"""
import subprocess
from datetime import datetime, timezone
from pathlib import Path

from sigma.collection import SigmaCollection

from detection.loader import rule_summary
from graph.pipeline import conexiones
from pipeline.jobs.detect_job import DEFAULT_RULE_DIRS

SIGMA = Path("data/sigma")
BASE = SIGMA / "rules" / "windows"
ESQUEMA = Path("infra/clickhouse/init/07_rules.sql")
COLUMNAS = ["rule_id", "title", "level", "status", "description", "false_positives", "author", "technique_ids", "tactic_ids",
            "path", "source_revision", "loaded_at"]


def limpio(texto):
    """Los textos de Sigma llevan saltos de línea para el fichero; en pantalla estorban."""
    return " ".join(str(texto or "").split())


def fila(regla, ruta, revision, ahora):
    r = rule_summary(regla)
    falsos = [limpio(f) for f in regla.falsepositives or []]
    return {"rule_id": r["rule_id"], "title": regla.title, "level": r["rule_level"],
            "status": r["rule_status"] or "", "description": limpio(regla.description),
            "false_positives": [f for f in falsos if f and f.lower() not in ("unknown", "none", "unlikely")],
            "author": limpio(regla.author), "technique_ids": sorted(set(r["techniques"])), "tactic_ids": sorted(set(r["tactics"])),
            "path": ruta, "source_revision": revision, "loaded_at": ahora}


def leer(carpetas, revision, ahora):
    filas = {}
    for carpeta in carpetas:
        for f in sorted(Path(carpeta).rglob("*.yml")):
            for regla in SigmaCollection.from_yaml(f.read_text(encoding="utf-8")).rules:
                filas[str(regla.id)] = fila(regla, f.relative_to(SIGMA).as_posix(), revision, ahora)
    return list(filas.values())


def cargar(cliente, filas):
    if not filas:
        raise SystemExit("No hay reglas: no se toca tfg.rules")
    cliente.command(ESQUEMA.read_text(encoding="utf-8").strip().rstrip(";"))
    cliente.insert("tfg.rules", [[f[c] for c in COLUMNAS] for f in filas], column_names=COLUMNAS)
    # Las vigentes acaban de escribirse: lo anterior es de otra revisión de SigmaHQ o ya no se carga.
    cliente.command("DELETE FROM tfg.rules WHERE loaded_at < fromUnixTimestamp64Milli({ahora:Int64})",
                    parameters={"ahora": round(filas[0]["loaded_at"].timestamp() * 1000)})
    return cliente.query("SELECT count() FROM tfg.rules FINAL").result_rows[0][0]


def main():
    import clickhouse_connect
    ahora = datetime.now(timezone.utc)
    ahora = ahora.replace(microsecond=ahora.microsecond // 1000 * 1000)     # la tabla guarda milisegundos
    revision = subprocess.run(["git", "-C", str(SIGMA), "rev-parse", "HEAD"], capture_output=True, text=True).stdout.strip()
    filas = leer([BASE / d for d in DEFAULT_RULE_DIRS], revision, ahora)
    cliente = clickhouse_connect.get_client(**conexiones()["clickhouse"], username="tfg", password="tfg", database="tfg")
    n = cargar(cliente, filas)
    tecnicas = {t for f in filas for t in f["technique_ids"]}
    print(f"tfg.rules: {n} reglas de {len(tecnicas)} técnicas, revisión {revision[:12] or 'desconocida'}.")


if __name__ == "__main__":
    main()
