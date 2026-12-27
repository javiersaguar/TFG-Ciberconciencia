-- Lo que guarda la v4, aparte de la v2. Mismas columnas, más la hora en que llega cada fila.
CREATE TABLE IF NOT EXISTS tfg.events_v4 AS tfg.events;
CREATE TABLE IF NOT EXISTS tfg.alerts_v4 AS tfg.alerts;
CREATE TABLE IF NOT EXISTS tfg.signals_v4 AS tfg.alerts;
CREATE TABLE IF NOT EXISTS tfg.campaigns_v4 AS tfg.campaigns;
ALTER TABLE tfg.events_v4 ADD COLUMN IF NOT EXISTS guardada DateTime64(3) DEFAULT now64(3);
ALTER TABLE tfg.alerts_v4 ADD COLUMN IF NOT EXISTS guardada DateTime64(3) DEFAULT now64(3);
ALTER TABLE tfg.signals_v4 ADD COLUMN IF NOT EXISTS guardada DateTime64(3) DEFAULT now64(3);
