-- Alertas agrupadas en filas: misma regla y mismo equipo, sin huecos de más de una hora.
-- Las escribe scoring/cargar_alertas.py y las sirve la API. Definición: scoring/protocolo-filas-windows.md.
--
-- En una instalación nueva se crea sola (init). En una existente la crea scoring/cargar_alertas.py, que lee este
-- mismo fichero: la definición está en un único sitio.
CREATE TABLE IF NOT EXISTS tfg.alert_rows
(
    -- md5(captura | equipo | regla | primera alerta): repetir la carga da el mismo identificador.
    row_id           String,

    dataset_id       LowCardinality(String),
    device_hostname  LowCardinality(String),
    rule_id          String,
    rule_title       LowCardinality(String),
    rule_level       LowCardinality(String),
    severity_id      UInt8,                 -- el nivel en la escala de OCSF: de 1 (informativa) a 5 (crítica)

    -- Reglas distintas en el mismo equipo a menos de 30 minutos, con más peso cuanto más cerca. La mayor de la fila.
    variety          Float64,
    peak_at          DateTime64(3),         -- la alerta de la fila con esa variedad
    nearby_rules     Array(String),         -- las otras reglas que la explican, de más a menos cercana a peak_at

    alert_count      UInt32,
    first_seen       DateTime64(3),
    last_seen        DateTime64(3),
    technique_ids    Array(LowCardinality(String)),
    alert_ids        Array(String),
    incident_ids     Array(String),         -- incidentes que usan alguna de sus alertas como evidencia

    scored_at        DateTime64(3)
)
-- Consultar con FINAL: la deduplicación ocurre en las fusiones, no en la inserción.
ENGINE = ReplacingMergeTree(scored_at)
ORDER BY row_id;
