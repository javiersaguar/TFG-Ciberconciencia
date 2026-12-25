# Exportaciones para el portal (F8)

Datos **medidos** que enseña el portal cuando la API no está, y algunas exportaciones de octubre que se conservan. El portal
no lee esta carpeta: `frontend/scripts/sincronizar-datos.mjs` copia lo que usa a `frontend/src/api/datos/` con su huella.

## Las que usa el portal

Se generaron el 24-12-2026 y el 25-12-2026 con el mismo código que la API, así que tienen su formato y su orden.

| Fichero | Filas | Qué es | Como la da la API en |
|---|---:|---|---|
| `incidentes.jsonl` | 69 | Los incidentes, con lo que suma cada factor a su prioridad | `/api/incidents` y `/api/incidents/{id}` |
| `evidencias.jsonl` | 69 | Lo que pasó en cada equipo según las pruebas de cada incidente, y la regla que lo vio | `/api/incidents/{id}/evidence` |
| `rutas-incidentes.jsonl` | 10 | Las rutas de ataque de los incidentes con grafo: cinco rutas el día 1 de APT29 y seis el día 2 | `/api/incidents/{id}/path` |
| `escenarios.jsonl` | 2 | Los dos días de APT29: equipos, cuentas, conexiones y cada paso con la hora desde la que se sabe | `/api/scenarios/{id}` |
| `actividad-apt29-day1.json` y `actividad-apt29-day2.json` | 742 y 360 alertas | Las alertas una a una, las conexiones entre equipos y los eventos por minuto | `/api/scenarios/{id}/activity` |
| `filas-alertas.jsonl` | 1.040 | Las alertas agrupadas por captura, equipo y regla. Suman 6.927 | `/api/alerts` |
| `capturas-alertas.json` | 128 | Las capturas con alertas | `/api/alerts/datasets` |
| `cobertura.json` | 292 técnicas | Las técnicas que buscan las 2.093 reglas que carga el detector y las que han saltado | `/api/coverage` |
| `resumen.json` | 1 | Las cifras de toda la detección | `/api/stats/overview` |
| `cuadro-plataforma.json`, `cuadro-calidad.json` y `cuadro-deteccion.json` | 1 | Los cuadros de observabilidad. Las métricas de la plataforma son las de la última medida guardada, y el fichero dice de cuándo | `/api/dashboards/{cuadro}` |
| `amenazas.json` | 173 grupos y 15 informes | Los grupos de ATT&CK con sus técnicas, las técnicas de cada informe y el resumen de los indicadores | `/api/threats` |
| `evaluacion.json` | 1 | Los resultados publicados de la evaluación, reunidos de sus ficheros. No mide nada | No está en la API |
| `attack-catalogo-v19.json` | 15 + 697 | Extracto de ATT&CK Enterprise v19: tácticas en el orden de la matriz y técnicas vigentes. Origen y SHA-256 dentro del fichero | No está en la API |

`evidencias.jsonl` y las actividades llevan texto de los registros. Las direcciones de correo se sustituyen por `[correo]`.

### Cómo se regeneran

Desde la raíz del repositorio, con ClickHouse y Neo4j levantados:

```bash
.venv/bin/python -m api.exportar_portal
.venv/bin/python -m api.exportar_evaluacion          # sin servicios; con --check solo comprueba
cd frontend && npm run sincronizar-datos
```

- Hay que repetirlo tras `scoring.cargar`, `scoring.cargar_alertas` o el ciclo del grafo (`graph.pipeline`), y
  `exportar_evaluacion` cuando cambia un fichero de resultados.
- Las métricas de la plataforma salen de Prometheus. Si está parado, se quedan las que había. Con
  `--medida 2026-12-17T16:50:00Z` se toman las de un momento del histórico.
- La cobertura necesita el catálogo de reglas en ClickHouse: `.venv/bin/python -m detection.cargar_reglas`. Los escenarios
  necesitan la situación en el grafo: `.venv/bin/python -m graph.situacion apt29-day1` y `apt29-day2` (también es un
  paso del ciclo de Dagster).
- El catálogo se extrajo de
  `https://raw.githubusercontent.com/mitre-attack/attack-stix-data/master/enterprise-attack/enterprise-attack-19.0.json`
  (52 MB, no se versiona) quedándose con las tácticas de la matriz Enterprise y los `attack-pattern` sin `revoked` ni
  `x_mitre_deprecated`. Se usa la v19 y no la v20 (publicada el 13-10-2026) porque es la del cargador de reglas.

## Las de octubre

El portal dejó de usarlas el 25-12-2026. Son de la detección del 14-09-2026 (`tfg.alerts FINAL` = 1.184) y se conservan.
El catálogo de la demo lee `p1-campanas.jsonl` (`demo/remote/catalog.py`).

| Fichero | Filas | Qué es |
|---|---:|---|
| `alertas-apt29-day1.jsonl` | 741 | Las alertas Sigma del día 1, una a una. Niveles: medium 413, high 263, low 55, informational 10 |
| `aristas-p2.jsonl` | 17 | Conexiones salientes hacia NASHUA (10.0.1.6) en 135, 445 y 5985 (Sysmon 3), de 03:09:23.801 a 03:17:59.493 |
| `p1-campanas.jsonl` | 11 | Vista `tfg.p1_campanas`: equipo, ventana, alertas absorbidas, etapas y confianza |
| `p2-campanas.jsonl` | 1 | Vista `tfg.p2_campanas`: SCRANTON → NASHUA, 17 aristas, 516 s, confianza 1,0 |
| `tecnicas-observadas.jsonl` | 47 | Técnicas con al menos una alerta entonces |

Hallazgos al generarlas:

- **Confianza de las campañas P1 de apt29**: SCRANTON 02:56 = 0,85; NASHUA = 0,80; SCRANTON 03:10 = 0,65.
- **T1685 verificado**: existe en ATT&CK v19 como *Disable or Modify Tools*, táctica `defense-impairment`; T1685.001 es
  *Disable or Modify Windows Event Log*.
- El alias `dst_ip` de `IPv6NumToString(dst_ip)` sombrea la columna en el `WHERE`: hay que llamarlo de otra forma.

```bash
CH="docker exec clickhouse clickhouse-client --user tfg --password tfg --query"

$CH "SELECT alert_id, event_hash, toString(time) AS hora, rule_title, rule_level, technique_ids, tactic_ids,
     device_hostname, actor_user_name, actor_process_name, src_event_id
     FROM tfg.alerts FINAL WHERE dataset_id = 'SDWIN-200501225525' ORDER BY time FORMAT JSONEachRow" \
  > eval/portal/alertas-apt29-day1.jsonl

$CH "SELECT toString(time) AS hora, device_hostname, actor_process_name, actor_user_name,
     IPv6NumToString(src_ip) AS ip_origen, IPv6NumToString(dst_ip) AS ip_destino, dst_port
     FROM tfg.events FINAL
     WHERE dataset_id = 'SDWIN-200501225525' AND source_event_id = 3 AND direction_id = 2
       AND dst_ip = toIPv6('10.0.1.6') AND dst_port IN (135, 445, 5985)
     ORDER BY time FORMAT JSONEachRow" > eval/portal/aristas-p2.jsonl

$CH "SELECT * EXCEPT (reglas_del_ancla, ids_absorbidos) FROM tfg.p1_campanas ORDER BY dataset, inicio
     FORMAT JSONEachRow" > eval/portal/p1-campanas.jsonl

$CH "SELECT * FROM tfg.p2_campanas ORDER BY dataset, first_seen FORMAT JSONEachRow" > eval/portal/p2-campanas.jsonl

$CH "SELECT t AS technique_id, count() AS alertas, uniqExact(rule_id) AS reglas, groupUniqArray(dataset_id) AS datasets
     FROM (SELECT arrayJoin(technique_ids) AS t, rule_id, dataset_id FROM tfg.alerts FINAL)
     GROUP BY t ORDER BY alertas DESC FORMAT JSONEachRow" > eval/portal/tecnicas-observadas.jsonl
```

Con la detección actual esas consultas dan otras cifras: hoy hay 6.927 alertas y 742 el día 1.
