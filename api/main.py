"""API de solo lectura de la plataforma (F6.3): incidentes priorizados, sus rutas de ataque, las alertas y el resumen.

Uso (desde la raíz del repo, con ClickHouse y Neo4j levantados y después de scoring.cargar y scoring.cargar_alertas):
  .venv/bin/python -m uvicorn api.main:app --port 8000
  http://127.0.0.1:8000/api/docs     documentación interactiva

Sin autenticación: escucha solo en este equipo. El portal la usa por el mismo origen (/api).
"""
from contextlib import asynccontextmanager
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, HTTPException, Path, Query, Request, Response
from fastapi.responses import JSONResponse

from api import modelos
from api.datos import Almacen, SinServicio


@asynccontextmanager
async def ciclo(app):
    app.state.almacen = Almacen()
    yield
    app.state.almacen.cerrar()


app = FastAPI(title="Conciencia cibersituacional", version="1.0.0", lifespan=ciclo,
              description="Incidentes priorizados con su desglose y las rutas de ataque que los explican.",
              docs_url="/api/docs", openapi_url="/api/openapi.json", redoc_url=None)


def almacen(request: Request):
    return request.app.state.almacen


Datos = Annotated[Almacen, Depends(almacen)]
IdIncidente = Annotated[str, Path(pattern="^[0-9a-f]{32}$", description="Identificador de la campaña")]
NO_EXISTE = {404: {"description": "No existe el incidente"}}


@app.exception_handler(SinServicio)
def sin_servicio(_, error):
    return JSONResponse({"detail": f"{error} no está disponible"}, status_code=503)


def _buscar(datos, incident_id):
    incidente = datos.incidente(incident_id)
    if incidente is None:
        raise HTTPException(404, "No existe el incidente")
    return incidente


@app.get("/api/incidents", response_model=modelos.IncidentList, tags=["incidentes"])
def incidents(datos: Datos, pattern: Literal["P1", "P2", "P3"] | None = None, attack_group: str | None = None,
              dataset: str | None = None, limit: Annotated[int, Query(ge=1, le=500)] = 100,
              offset: Annotated[int, Query(ge=0)] = 0):
    """Incidentes por cobertura y puesto. La puntuación solo es comparable entre los de la misma cobertura."""
    total, items = datos.incidentes(limit, offset, pattern, attack_group, dataset)
    return {"total": total, "items": items}


@app.get("/api/incidents/{incident_id}", response_model=modelos.Incident, responses=NO_EXISTE, tags=["incidentes"])
def incident(datos: Datos, incident_id: IdIncidente):
    """Un incidente con el desglose de su puntuación y la narrativa."""
    return _buscar(datos, incident_id)


@app.get("/api/incidents/{incident_id}/path", response_model=modelos.IncidentPaths, responses=NO_EXISTE, tags=["incidentes"])
def incident_path(datos: Datos, incident_id: IdIncidente):
    """Rutas hacia los activos del escenario del incidente. Sin grafo, la lista va vacía y `has_graph` es falso."""
    _buscar(datos, incident_id)
    rutas = datos.rutas(incident_id)
    return {"incident_id": incident_id, "has_graph": rutas is not None, "paths": rutas or []}


@app.get("/api/alerts", response_model=modelos.AlertList, tags=["alertas"])
def alerts(datos: Datos, order: Literal["variety", "severity"] = "variety", dataset: str | None = None,
           level: Literal["informational", "low", "medium", "high", "critical"] | None = None,
           incident: Annotated[str | None, Query(pattern="^[0-9a-f]{32}$", description="Solo las de este incidente")] = None,
           limit: Annotated[int, Query(ge=1, le=500)] = 100, offset: Annotated[int, Query(ge=0)] = 0):
    """Alertas agrupadas en filas: misma regla y mismo equipo, sin huecos de más de una hora.

    `variety` pone primero las filas en cuyo equipo saltaron más reglas distintas a la vez, y `severity` las de mayor
    nivel. Cada orden desempata con el otro. Sin `dataset` se mezclan capturas de entornos distintos.
    """
    total, items = datos.alertas(limit, offset, order, dataset, level, incident)
    return {"total": total, "items": items}


@app.get("/api/alerts/datasets", response_model=list[modelos.AlertDataset], tags=["alertas"])
def alert_datasets(datos: Datos):
    """Las capturas con alertas, para abrir la lista por una de ellas."""
    return datos.capturas()


@app.get("/api/stats/overview", response_model=modelos.Overview, tags=["resumen"])
def overview(datos: Datos):
    """Del volumen de eventos a los incidentes priorizados."""
    return datos.resumen()


@app.get("/api/health", response_model=modelos.Health, responses={503: {"model": modelos.Health}}, tags=["estado"])
def health(datos: Datos, response: Response):
    """Sin ClickHouse no hay nada que servir (503). Sin Neo4j solo faltan las rutas."""
    e = datos.estado()
    estado = "down" if not e["clickhouse"] else "ok" if e["neo4j"] else "degraded"
    if estado == "down":
        response.status_code = 503
    return {"status": estado, **e}
