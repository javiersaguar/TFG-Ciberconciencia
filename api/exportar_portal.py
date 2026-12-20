"""Copia la lista de alertas para el portal, con el mismo formato que la API, para poder enseñarla sin servicios.

Escribe eval/portal/filas-alertas.jsonl (una fila por línea, en el orden de la API) y eval/portal/capturas-alertas.json.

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
    (DESTINO / "filas-alertas.jsonl").write_text(
        "".join(modelos.AlertRow(**f).model_dump_json() + "\n" for f in filas), encoding="utf-8")
    (DESTINO / "capturas-alertas.json").write_text(
        "[\n" + ",\n".join(modelos.AlertDataset(**c).model_dump_json() for c in capturas) + "\n]\n", encoding="utf-8")
    print(f"{total} filas y {len(capturas)} capturas en {DESTINO}/")


if __name__ == "__main__":
    main()
