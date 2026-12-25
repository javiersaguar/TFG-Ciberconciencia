-- Catálogo de las reglas Sigma que carga el detector: qué busca cada una, sus falsos positivos conocidos y su autoría.
-- Lo escribe detection/cargar_reglas.py y lo lee la API para explicar las evidencias y la cobertura.
--
-- Las reglas son de SigmaHQ y se publican con la Detection Rule License 1.1, que pide conservar a sus autores: por eso
-- `author` viaja siempre con la regla.
CREATE TABLE IF NOT EXISTS tfg.rules
(
    rule_id          String,
    title            String,
    level            LowCardinality(String),
    status           LowCardinality(String),
    description      String,
    false_positives  Array(String),         -- los que declara su autor; vacío si no declara ninguno
    author           String,
    technique_ids    Array(LowCardinality(String)),
    tactic_ids       Array(LowCardinality(String)),
    path             String,                -- dentro del repositorio de SigmaHQ
    source_revision  String,                -- commit de SigmaHQ del que se han leído
    loaded_at        DateTime64(3)
)
-- Consultar con FINAL: la deduplicación ocurre en las fusiones, no en la inserción.
ENGINE = ReplacingMergeTree(loaded_at)
ORDER BY rule_id;
