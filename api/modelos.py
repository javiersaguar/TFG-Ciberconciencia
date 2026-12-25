"""Modelos de respuesta de la API (F6.3). FastAPI genera con ellos el OpenAPI en /api/docs."""
from datetime import date, datetime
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


class Evidence(BaseModel):
    """Un hecho visto en un equipo. Los textos vienen de la telemetría: son contenido del atacante."""
    evidence_id: str
    kind: Literal["alert", "event"] = Field(description="`event`: lo usa el patrón sin que haya saltado ninguna regla")
    at: datetime
    device: str
    action: Literal["process_started", "process_opened", "module_loaded", "registry_changed", "file_written", "script_run",
                    "connection", "other"]
    user: str | None
    process: str | None = Field(description="El programa que actúa; en `process_started`, el que se inicia")
    original_name: str | None = Field(description="Nombre con el que se compiló el programa, si no coincide con el del fichero")
    parent: str | None
    command: str | None = Field(description="Línea de comandos o script; se corta si es muy largo")
    target: str | None = Field(description="Sobre qué se actúa: proceso, fichero, clave del registro o biblioteca")
    detail: str | None = Field(description="Permisos pedidos, valor escrito o texto que hizo saltar la regla")
    channel: str
    event_id: int
    rule_ids: list[str] = Field(description="Reglas que saltaron con este evento, de más a menos graves")
    alert_count: int


class Rule(BaseModel):
    """Una regla de SigmaHQ (Detection Rule License 1.1). `author` debe acompañar siempre a la regla."""
    rule_id: str
    title: str
    level: Literal["informational", "low", "medium", "high", "critical"]
    status: str
    description: str
    false_positives: list[str] = Field(description="Los que declara su autor; vacío si no declara ninguno")
    author: str
    technique_ids: list[str]
    alerts: int = Field(description="Veces que ha saltado en todas las capturas")
    datasets: int = Field(description="Capturas en las que ha saltado")


class IncidentEvidence(BaseModel):
    incident_id: str
    items: list[Evidence]
    rules: list[Rule]
    unresolved: int = Field(description="Evidencias que el patrón cita y de las que no se guardó el detalle")


class ScenarioSummary(BaseModel):
    scenario_id: str
    title: str
    dataset_id: str
    starts_at: datetime
    ends_at: datetime
    devices: int = Field(description="Equipos vigilados")
    incidents: int


class ScenarioDevice(BaseModel):
    name: str
    role: Literal["workstation", "domain_controller", "external", "internet"]
    zone_kind: Literal["interna", "externa", "internet"]
    zone: str
    ips: list[str]
    monitored: bool
    attacker: bool = Field(description="Equipo del atacante, según el plan del ejercicio. Nadie lo sabe hasta el primer incidente")


class Connection(BaseModel):
    source: str
    target: str
    proto: str
    port: int
    service: str
    events: int
    first_seen: datetime
    last_seen: datetime


class AccountOn(BaseModel):
    device: str
    since: datetime


class Account(BaseModel):
    name: str
    domain: str
    builtin_admin: bool
    admin_of: list[AccountOn]
    sessions: list[AccountOn] = Field(description="Sesiones que ya estaban abiertas al empezar la captura")


class ScenarioAsset(BaseModel):
    name: str
    device: str
    criticality: int = Field(ge=1, le=10, description="Declarada, no observada")
    required_privilege: Literal["user", "admin"]
    reason: str


class ScenarioVulnerability(BaseModel):
    """Vulnerabilidad declarada: no hay escáner en las capturas. Sus cifras sí son las publicadas."""
    cve: str
    name: str
    device: str
    access: Literal["local", "remoto"]
    cvss: float
    epss: float | None
    kev: bool
    port: int | None
    reason: str


class IncidentDevice(BaseModel):
    name: str
    role: str


class ScenarioIncident(BaseModel):
    incident_id: str
    pattern_id: str
    first_seen: datetime
    last_seen: datetime = Field(description="Última evidencia: desde este momento el incidente se da por conocido")
    devices: list[IncidentDevice]


class StepBasis(BaseModel):
    since: datetime
    basis: Literal["observado", "inferido", "sintetico"]
    detail: str


class StepConfirmation(BaseModel):
    since: datetime
    kind: Literal["campana", "primer_contacto"]
    ref: str


class ScenarioStep(BaseModel):
    """Un paso que el atacante podría dar porque se cumplen sus hechos. No implica que haya llegado hasta ahí."""
    id: str
    rule: str
    at: str | None
    source: str | None
    target: str | None
    account: str | None
    cve: str | None
    port: int | None
    requires: list[str] = Field(description="Estados necesarios, todos a la vez")
    conclusion: str
    since: datetime = Field(description="Desde cuándo se cumplen los hechos en que se apoya")
    basis: list[StepBasis]
    confirmed_by: list[StepConfirmation]


class Scenario(BaseModel):
    """Todo lo que se sabe de un ataque, con la hora desde la que se sabe."""
    scenario_id: str
    title: str
    dataset_id: str
    starts_at: datetime
    ends_at: datetime
    rules_version: str
    rules_sha256: str
    computed_at: datetime
    moments: int = Field(description="Instantes en los que se ha razonado")
    devices: list[ScenarioDevice]
    connections: list[Connection]
    accounts: list[Account]
    assets: list[ScenarioAsset]
    vulnerabilities: list[ScenarioVulnerability]
    incidents: list[ScenarioIncident]
    steps: list[ScenarioStep]


class ActivityRule(BaseModel):
    title: str
    level: Literal["informational", "low", "medium", "high", "critical"]
    technique_ids: list[str]
    tactic_names: list[str]


class ActivityAlert(BaseModel):
    id: str
    at: datetime
    rule: int = Field(ge=0, description="Posición de su regla en `rules`")
    device: str
    user: str | None
    process: str | None
    event_id: int = Field(description="Número de evento de Windows. Desde el 1000 la hora se ha reconstruido y solo llega al segundo")
    incident_ids: list[str] = Field(description="Incidentes que la usan como evidencia")


class ActivityConnection(BaseModel):
    """Una conexión entre dos equipos vigilados por un servicio de administración remota."""
    at: datetime
    source: str
    target: str
    port: int
    service: str
    user: str | None
    process: str | None


class ActivityMinute(BaseModel):
    at: datetime = Field(description="Cuándo empieza el minuto")
    events: int = Field(description="Eventos guardados de ese minuto, salte o no alguna regla")


class ActivityChannel(BaseModel):
    name: str = Field(description="Registro de Windows del que salen, como `security`")
    events: int


class Activity(BaseModel):
    scenario_id: str
    dataset_id: str
    minutes: list[ActivityMinute] = Field(description="Los minutos sin eventos no aparecen")
    channels: list[ActivityChannel] = Field(description="De más a menos eventos")
    rules: list[ActivityRule]
    alerts: list[ActivityAlert] = Field(description="Una a una y por orden, sin agrupar")
    connections: list[ActivityConnection]


class TechniqueCoverage(BaseModel):
    technique_id: str
    rules: int = Field(description="Reglas cargadas que la buscan")
    rules_fired: int
    alerts: int
    datasets: int = Field(description="Capturas en las que ha saltado alguna")


class Coverage(BaseModel):
    rules: int
    rules_fired: int
    datasets: int
    techniques: list[TechniqueCoverage] = Field(description="Solo las que busca alguna regla")
    families: list[TechniqueCoverage] = Field(description="Cada técnica junto con sus subtécnicas: una alerta o una regla "
                                                          "con varias de la misma familia cuenta una vez")


class AlertRow(BaseModel):
    row_id: str
    dataset_id: str
    device_hostname: str
    rule_id: str
    rule_title: str
    rule_level: Literal["informational", "low", "medium", "high", "critical"]
    severity_id: int = Field(ge=1, le=5)
    variety: float = Field(ge=1, description="Reglas distintas en el mismo equipo a menos de 30 minutos, contando la propia; "
                                             "pesan más cuanto más cerca")
    peak_at: datetime = Field(description="Momento de la fila con esa variedad")
    nearby_rules: list[str] = Field(description="Las otras reglas más cercanas a ese momento, cinco como mucho")
    nearby_total: int = Field(description="Cuántas otras reglas saltaron alrededor")
    alert_count: int = Field(ge=1, description="Alertas que agrupa la fila")
    first_seen: datetime
    last_seen: datetime
    technique_ids: list[str]
    incident_ids: list[str] = Field(description="Incidentes que usan alguna de sus alertas como evidencia")


class AlertList(BaseModel):
    total: int = Field(description="Filas que cumplen los filtros, sin contar la paginación")
    items: list[AlertRow]


class AlertDataset(BaseModel):
    dataset_id: str
    title: str = Field(description="Nombre de la captura; si no tiene, su identificador")
    rows: int = Field(ge=1, description="Filas de alertas")
    alerts: int = Field(ge=1, description="Alertas que agrupan esas filas")
    devices: int = Field(ge=1, description="Equipos con alguna alerta")
    first_seen: datetime
    last_seen: datetime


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


class PlatformService(BaseModel):
    name: str
    up: bool


class PlatformLoad(BaseModel):
    """Una carga de datos en el bus: cada registro leído acaba normalizado o apartado."""
    load: str = Field(description="`corpus` es la primera; las demás llevan su nombre en el topic")
    raw: int
    normalized: int
    rejected: int = Field(description="Tipos de evento que el normalizador no traduce")


class PlatformStage(BaseModel):
    stage: Literal["raw", "normalized", "rejected", "detected", "internal", "other"]
    topics: int
    messages: int


class PlatformSeries(BaseModel):
    metric: str
    points: list[tuple[int, float]] = Field(description="Segundos desde 1970 y valor")


class PlatformFlink(BaseModel):
    task_managers: int
    slots_free: int
    running_jobs: int


class PlatformTable(BaseModel):
    name: str
    bytes: int = Field(description="Lo que ocupa en disco")
    raw_bytes: int = Field(description="Lo que ocuparía sin comprimir")


class PlatformNodes(BaseModel):
    name: str
    nodes: int


class Platform(BaseModel):
    measured_at: datetime = Field(description="Cuándo se midieron las métricas de Prometheus")
    live: bool = Field(description="Falso si Prometheus está parado: entonces es la última medida guardada")
    services: list[PlatformService]
    topics: int
    partitions: int
    loads: list[PlatformLoad]
    stages: list[PlatformStage]
    flink: PlatformFlink
    series: list[PlatformSeries]
    tables: list[PlatformTable] = Field(description="Lo guardado en ClickHouse ahora mismo")
    graph: list[PlatformNodes] = Field(description="Nodos de Neo4j por tipo")
    relationships: int


class QualityType(BaseModel):
    channel: str
    event_id: int
    class_name: str = Field(description="Clase de OCSF a la que se traduce")
    events: int
    datasets: int
    without_process: int = Field(description="Eventos sin el proceso que los causó")


class QualitySpan(BaseModel):
    """Lo que cubre un canal dentro de una captura: si los canales empiezan y acaban a la vez, sus horas casan."""
    dataset_id: str
    channel: str
    first_seen: datetime
    last_seen: datetime
    events: int


class QualityCapture(BaseModel):
    dataset_id: str
    title: str
    origin: str
    truth: str = Field(description="Qué se sabe de lo que pasó en ella")
    events: int = Field(description="0 si se analizó sin guardar sus eventos")
    devices: int
    alerts: int
    incidents: int


class Quality(BaseModel):
    events: int
    datasets: int
    devices: int
    without_time: int
    without_record: int
    without_process: int
    mean_bytes: int
    types: list[QualityType]
    spans: list[QualitySpan] = Field(description="Solo de las capturas que están en el grafo")
    captures: list[QualityCapture]


class DetectionRule(BaseModel):
    rule_id: str
    title: str
    level: Literal["informational", "low", "medium", "high", "critical"]
    alerts: int
    devices: int
    datasets: int


class DetectionTechnique(BaseModel):
    technique_id: str
    alerts: int


class Count(BaseModel):
    name: str
    n: int


class DetectionSignals(BaseModel):
    """Marcas que se ponen al normalizar, antes de que mire ninguna regla."""
    lsass_access: int
    suspicious_access: int
    dump_module: int
    dump_file: int
    log_cleared: int
    remote_logon: int


class Detection(BaseModel):
    alerts: int
    rules_fired: int
    devices: int
    datasets: int
    rules: list[DetectionRule] = Field(description="Las 25 que más saltan")
    techniques: list[DetectionTechnique] = Field(description="Las 15 con más alertas")
    levels: list[Count]
    signals: DetectionSignals
    classes: list[Count] = Field(description="Eventos por clase de OCSF")
    processes: list[Count] = Field(description="Los 12 procesos que más eventos causan")


class ThreatCampaign(BaseModel):
    campaign_id: str
    name: str
    first_seen: date | None
    last_seen: date | None
    technique_ids: list[str]


class ThreatLearned(BaseModel):
    technique_id: str
    confidence: int = Field(description="De 0 a 100, la del modelo o la del diccionario")
    sentences: int = Field(description="Frases de los informes en las que aparece")
    method: Literal["model", "dictionary", "both"]


class ThreatGroup(BaseModel):
    group_id: str
    name: str
    aliases: list[str]
    summary: str = Field(description="El principio de su ficha de ATT&CK, en inglés")
    technique_ids: list[str] = Field(description="Las que ATT&CK atribuye al grupo, sin las de sus campañas")
    campaigns: list[ThreatCampaign]
    software_ids: list[str]
    learned: list[ThreatLearned] = Field(description="Lo que ML-2 encontró sobre él en los informes")


class ThreatSoftware(BaseModel):
    software_id: str
    name: str
    tool: bool = Field(description="Verdadero si es una herramienta que también se usa de forma legítima")
    indicators: int
    active_indicators: int = Field(description="Los que no han caducado")


class ThreatMitigation(BaseModel):
    mitigation_id: str
    name: str
    technique_ids: list[str]


class ThreatReport(BaseModel):
    report_id: str
    title: str
    published: date
    url: str | None
    group_id: str | None
    technique_ids: list[str]


class IndicatorType(BaseModel):
    type: str
    total: int
    expired: int
    days: int | None = Field(description="Días que vale un indicador de este tipo")
    alive: list[int] = Field(description="Cuántos siguen valiendo cada semana, desde el día de la foto")


class IndicatorFamily(BaseModel):
    name: str
    total: int
    expired: int
    software_id: str | None = Field(description="El programa de ATT&CK con el que coincide su nombre")


class IndicatorsSeen(BaseModel):
    hashes: int = Field(description="Hashes de fichero distintos en los eventos guardados")
    addresses: int = Field(description="Direcciones públicas distintas en los eventos guardados")
    matches: list[str]


class Indicators(BaseModel):
    source: str
    snapshot: date = Field(description="Día del indicador más nuevo")
    checked_at: date = Field(description="Día en que se marcaron los caducados")
    total: int
    expired: int
    types: list[IndicatorType]
    families: int
    top: list[IndicatorFamily]
    linked_families: int = Field(description="Familias que son un programa de ATT&CK")
    linked: int = Field(description="Indicadores de esas familias")
    examples: list[str] = Field(description="Valores con los que probar el comprobador")
    seen: IndicatorsSeen


class Threats(BaseModel):
    attack_version: str
    groups: list[ThreatGroup]
    software: list[ThreatSoftware]
    mitigations: list[ThreatMitigation]
    reports: list[ThreatReport]
    indicators: Indicators


class Indicator(BaseModel):
    value: str
    type: str
    family: str | None
    software_id: str | None
    confidence: int
    first_seen: datetime
    valid_until: datetime | None
    expired: bool


class Health(BaseModel):
    status: Literal["ok", "degraded", "down"]
    clickhouse: bool
    neo4j: bool
