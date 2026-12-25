"""Copia lo que da la API en ficheros, con su mismo formato, para poder enseñar el portal sin servicios.

Escribe en eval/portal/, en el orden de la API:
  incidentes.jsonl       un incidente por línea, con el desglose de su puntuación
  evidencias.jsonl       lo que pasó en cada equipo según las evidencias de cada incidente
  rutas-incidentes.jsonl las rutas de ataque de los incidentes que están en el grafo
  escenarios.jsonl       la situación en el tiempo de cada ataque que está en el grafo
  actividad-<ataque>.json las alertas de cada ataque, una a una, las conexiones entre sus equipos y los eventos por minuto
  filas-alertas.jsonl    una fila de alertas por línea
  capturas-alertas.json  las capturas con alertas
  cobertura.json         las técnicas que buscan las reglas y las que han saltado
  resumen.json           las cifras de toda la detección
  cuadro-*.json          los cuadros de observabilidad: plataforma, calidad y deteccion
  amenazas.json          los grupos de ATT&CK, los informes que leyó ML-2 y el resumen de los indicadores

Uso (desde la raíz del repo, con ClickHouse y Neo4j levantados):
  .venv/bin/python -m api.exportar_portal
  .venv/bin/python -m api.exportar_portal --medida 2026-12-17T16:50:00Z    toma las métricas de un momento del histórico
  cd frontend && npm run sincronizar-datos

Las métricas salen de Prometheus (TFG_PROMETHEUS, http://127.0.0.1:9090 si no se dice). Si está parado, se quedan las que ya
estaban en cuadro-plataforma.json.
"""
import argparse
import re
from datetime import datetime
from pathlib import Path

from api import modelos
from api.datos import Almacen

DESTINO = Path("eval/portal")
CORREO = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")


def sin_correos(texto):
    """Las capturas son públicas, pero algún texto (la cabecera de Mimikatz) lleva el correo de una persona. No aporta nada."""
    return CORREO.sub("[correo]", texto)


def lineas(fichero, modelo, filas):
    texto = "".join(modelo(**f).model_dump_json() + "\n" for f in filas)
    (DESTINO / fichero).write_text(sin_correos(texto), encoding="utf-8")


def main(medida=None):
    almacen = Almacen()
    total, filas = almacen.alertas(100_000, 0)
    assert len(filas) == total, f"se han leído {len(filas)} filas de {total}"
    capturas = almacen.capturas()
    total_incidentes, resumenes = almacen.incidentes(100_000, 0)
    assert len(resumenes) == total_incidentes, f"se han leído {len(resumenes)} incidentes de {total_incidentes}"
    escenarios = [almacen.escenario(e["scenario_id"]) for e in almacen.escenarios()]
    ids = [i["incident_id"] for i in resumenes]
    lineas("incidentes.jsonl", modelos.Incident, map(almacen.incidente, ids))
    lineas("evidencias.jsonl", modelos.IncidentEvidence, map(almacen.evidencia, ids))
    lineas("rutas-incidentes.jsonl", modelos.IncidentPaths,
           [{"incident_id": i["incident_id"], "has_graph": True, "paths": almacen.rutas(i["incident_id"])}
            for i in resumenes if i["attack_group"]])
    lineas("escenarios.jsonl", modelos.Scenario, escenarios)
    for e in escenarios:
        lineas(f"actividad-{e['scenario_id']}.json", modelos.Activity, [almacen.actividad(e["scenario_id"])])
    lineas("filas-alertas.jsonl", modelos.AlertRow, filas)
    (DESTINO / "capturas-alertas.json").write_text(
        "[\n" + ",\n".join(modelos.AlertDataset(**c).model_dump_json() for c in capturas) + "\n]\n", encoding="utf-8")
    (DESTINO / "cobertura.json").write_text(modelos.Coverage(**almacen.cobertura()).model_dump_json() + "\n", encoding="utf-8")
    (DESTINO / "resumen.json").write_text(modelos.Overview(**almacen.resumen()).model_dump_json(indent=2) + "\n", encoding="utf-8")
    for nombre, modelo, cuadro in (("plataforma", modelos.Platform, almacen.plataforma(medida) | {"live": False}),
                                   ("calidad", modelos.Quality, almacen.calidad()), ("deteccion", modelos.Detection, almacen.deteccion())):
        lineas(f"cuadro-{nombre}.json", modelo, [cuadro])
    lineas("amenazas.json", modelos.Threats, [almacen.amenazas(cruzar=True)])
    print(f"{total} filas, {len(capturas)} capturas, {total_incidentes} incidentes y {len(escenarios)} escenarios en {DESTINO}/")


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--medida", type=datetime.fromisoformat, help="momento del histórico de Prometheus, con su zona horaria")
    main(p.parse_args().medida)
