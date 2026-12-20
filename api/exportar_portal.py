"""Copia las alertas y los incidentes para el portal, con el formato de la API, para poder enseñarlos sin servicios.

Escribe en eval/portal/, en el orden de la API:
  filas-alertas.jsonl    una fila de alertas por línea
  capturas-alertas.json  las capturas con alertas
  incidentes.jsonl       un incidente por línea, con el desglose de su puntuación

Uso (desde la raíz del repo, con ClickHouse levantado):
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
    print(f"{total} filas, {len(capturas)} capturas y {total_incidentes} incidentes en {DESTINO}/")


if __name__ == "__main__":
    main()
