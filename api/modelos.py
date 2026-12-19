"""Modelos de respuesta de la API (F6.3). FastAPI genera con ellos el OpenAPI en /api/docs."""
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class Factor(BaseModel):
    name: str
    value: float = Field(ge=0, le=1)
    weight: float = Field(ge=0, le=1, description="Peso ya repartido entre los factores con dato")
    contribution: float = Field(description="weight × value; la suma de todas es score")
    origin: Literal["observado", "derivado", "sintetico"]
    evidence: str


class IncidentSummary(BaseModel):
    incident_id: str
    attack_group: str | None = Field(description="Incidentes del mismo ataque; null si no hay grafo")
    score: float = Field(ge=0, le=1)
    coverage: float = Field(ge=0, le=1, description="Parte del peso total que tiene dato")
    rank: int = Field(description="Puesto entre los incidentes con la misma cobertura; los empates lo comparten")
    pattern_id: str
    dataset_id: str
    title: str
    first_seen: datetime
    last_seen: datetime
    severity_id: int
    confidence_score: int
    devices: list[str]
    technique_ids: list[str]
    tactic_names: list[str]
    stages: list[str]
    evidence_count: int = Field(description="Alertas y eventos que son evidencia de la campaña")


class Incident(IncidentSummary):
    factors: list[Factor]
    missing: list[str] = Field(description="Factores sin dato: no cuentan, y nunca valen 0")
    missing_reasons: dict[str, str]
    narrative: str
    weights_version: str
    scored_at: datetime


class IncidentList(BaseModel):
    total: int = Field(description="Incidentes que cumplen los filtros, sin contar la paginación")
    items: list[IncidentSummary]


class PathStep(BaseModel):
    rule: str
    conclusion: str
    detail: str
    basis: Literal["observado", "inferido", "sintetico"]
    confirmed: bool
    confirmed_by: list[str] = Field(description="Identificadores de incidente o direcciones del primer contacto")


class AttackPath(BaseModel):
    path_id: str
    asset: str
    criticality: int
    criteria: list[str]
    steps_total: int
    steps_confirmed: int
    uses_synthetic: bool
    confirmed_by_incident: bool = Field(description="Si este incidente confirma algún paso de la ruta")
    hosts: list[str]
    steps: list[PathStep]


class IncidentPaths(BaseModel):
    incident_id: str
    has_graph: bool
    paths: list[AttackPath]


class CoverageGroup(BaseModel):
    coverage: float
    incidents: int


class Overview(BaseModel):
    events: int = Field(description="Eventos guardados; los de las capturas atómicas no se guardaron")
    alerts: int
    alerts_in_incidents: int = Field(description="Alertas distintas que son evidencia de algún incidente")
    incidents: int
    incidents_with_graph: int
    attack_groups: int
    datasets: int
    by_pattern: dict[str, int]
    by_severity: dict[str, int]
    by_coverage: list[CoverageGroup]
    scored_at: datetime | None


class Health(BaseModel):
    status: Literal["ok", "degraded", "down"]
    clickhouse: bool
    neo4j: bool
