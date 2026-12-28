-- Lo que guarda la v4, aparte de la v2. Mismas columnas, más la hora en que llega cada fila.
-- La hora entra en la clave: un equipo que vuelve a un estado anterior repite números, y el evento nuevo taparía al antiguo.
CREATE TABLE IF NOT EXISTS tfg.events_v4 AS tfg.events
ENGINE = ReplacingMergeTree
PARTITION BY toYYYYMM(time)
ORDER BY (dataset_id, device_hostname, source_channel, record_number, time);
CREATE TABLE IF NOT EXISTS tfg.alerts_v4 AS tfg.alerts;
CREATE TABLE IF NOT EXISTS tfg.signals_v4 AS tfg.alerts;
CREATE TABLE IF NOT EXISTS tfg.campaigns_v4 AS tfg.campaigns;
ALTER TABLE tfg.events_v4 ADD COLUMN IF NOT EXISTS guardada DateTime64(3) DEFAULT now64(3);
ALTER TABLE tfg.alerts_v4 ADD COLUMN IF NOT EXISTS guardada DateTime64(3) DEFAULT now64(3);
ALTER TABLE tfg.signals_v4 ADD COLUMN IF NOT EXISTS guardada DateTime64(3) DEFAULT now64(3);
