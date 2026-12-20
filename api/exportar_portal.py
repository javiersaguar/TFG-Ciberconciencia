"""Copia las alertas y los incidentes para el portal, con el formato de la API, para poder enseñarlos sin servicios.

Escribe en eval/portal/, en el orden de la API:
  filas-alertas.jsonl    una fila de alertas por línea
  capturas-alertas.json  las capturas con alertas
  incidentes.jsonl       un incidente por línea, con el desglose de su puntuación
  rutas-incidentes.jsonl las rutas de ataque de cada incidente con grafo
  resumen.json           las cifras de toda la detección

Uso (desde la raíz del repo, con ClickHouse y Neo4j levantados):
  .venv/bin/python -m api.exportar_portal
  cd frontend && npm run sincronizar-datos
"""
from pathlib import Path

from api import modelos
from api.datos import Almacen

DESTINO = Path("eval/portal")


def main():
    almacen = Almacen()
    total, filas = almacen.alertas(100_000, 0)
    assert len(filas) == total, f"se han leído {len(filas)} filas de {total}"
    capturas = almacen.capturas()
    total_incidentes, resumenes = almacen.incidentes(100_000, 0)
    assert len(resumenes) == total_incidentes, f"se han leído {len(resumenes)} incidentes de {total_incidentes}"
    (DESTINO / "filas-alertas.jsonl").write_text(
        "".join(modelos.AlertRow(**f).model_dump_json() + "\n" for f in filas), encoding="utf-8")
    (DESTINO / "capturas-alertas.json").write_text(
        "[\n" + ",\n".join(modelos.AlertDataset(**c).model_dump_json() for c in capturas) + "\n]\n", encoding="utf-8")
    (DESTINO / "incidentes.jsonl").write_text(
        "".join(modelos.Incident(**almacen.incidente(i["incident_id"])).model_dump_json() + "\n" for i in resumenes),
        encoding="utf-8")
    con_grafo = [i["incident_id"] for i in resumenes if i["attack_group"]]
    (DESTINO / "rutas-incidentes.jsonl").write_text(
        "".join(modelos.IncidentPaths(incident_id=i, has_graph=True, paths=almacen.rutas(i)).model_dump_json() + "\n" for i in con_grafo),
        encoding="utf-8")
    (DESTINO / "resumen.json").write_text(modelos.Overview(**almacen.resumen()).model_dump_json(indent=2) + "\n", encoding="utf-8")
    print(f"{total} filas, {len(capturas)} capturas, {total_incidentes} incidentes y las rutas de {len(con_grafo)} en {DESTINO}/")


if __name__ == "__main__":
    main()
