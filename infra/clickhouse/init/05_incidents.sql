-- Incidentes priorizados (salida del Pilar C), una fila por campaña de tfg.campaigns_v2.
-- Los escribe scoring/cargar.py y los sirve la API. Contrato: scoring/model.md.
--
-- En una instalación nueva se crea sola (init). En una existente la crea scoring/cargar.py, que lee este
-- mismo fichero: la definición está en un único sitio.
CREATE TABLE IF NOT EXISTS tfg.incidents
(
    -- El mismo campaign_id: un incidente es una campaña (decisión D1).
    incident_id      String,
    -- Campañas cuyos pasos confirmados se encadenan en el grafo; vacío si no hay grafo.
    attack_group     String,

    -- `rank` solo tiene sentido dentro de la misma cobertura (decisión D2).
    score            Float64,
    coverage         Float64,
    rank             UInt32,

    factors          String CODEC(ZSTD),   -- JSON: name, value, weight, contribution, origin, evidence
    missing_reasons  String,               -- JSON: {factor sin dato: motivo}
    narrative        String,
    weights_version  LowCardinality(String),

    -- Copia de la campaña para listar sin cruzar tablas
    pattern_id       LowCardinality(String),
    dataset_id       LowCardinality(String),
    title            String,
    first_seen       DateTime64(3),
    last_seen        DateTime64(3),
    severity_id      UInt8,
    confidence_score UInt8,
    devices          Array(String),
    technique_ids    Array(LowCardinality(String)),
    tactic_names     Array(LowCardinality(String)),
    stages           Array(LowCardinality(String)),
    -- Alertas y eventos sueltos que son evidencia de la campaña
    evidence_count   UInt32,

    scored_at        DateTime64(3)
)
-- Consultar con FINAL: la deduplicación ocurre en las fusiones, no en la inserción.
ENGINE = ReplacingMergeTree(scored_at)
ORDER BY incident_id;
