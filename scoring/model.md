# Modelo de puntuación (Pilar C)

Fecha: 19-12-2026. Preparación de F6 (ROADMAP). Es el diseño de partida: **las decisiones D1–D5 están propuestas,
no tomadas**. Se cierran en la primera sesión de F6, antes de escribir `score.py`.

## Qué hay de verdad (medido el 19-12-2026)

Antes de diseñar se miró `tfg.campaigns_v2`, los ficheros de `data/graph/` y la memoria:

- **69 campañas v2:** 41 de P1, 9 de P2 y 19 de P3.
- **La severidad no ordena nada:** 57 de las 69 (83 %) son «alta». Ordenar por severidad, que es la línea base B3,
  deja un empate enorme. Es el motivo de este pilar.
- **La confianza ordena algo más, pero también empata:** solo toma 11 valores distintos.
- **Solo 10 campañas tienen grafo** (las de APT29: 4 del día 1 y 6 del día 2). Las otras 59 no tienen activo
  crítico, ruta ni vulnerabilidades.
- **Esas 10 campañas son dos ataques, no diez.** El día 2, las 6 confirman la misma ruta. Un orden entre ellas
  ordena las etapas de un ataque, no incidentes independientes.

## Factores

Todos van normalizados a [0, 1]. «Cobertura» es en cuántas de las 69 campañas existe el dato.

| Factor | Cómo se calcula | Fuente | Cobertura | Origen | En el MVP |
|---|---|---|---:|---|---|
| `confidence` | `confidence_score` / 100 | `tfg.campaigns_v2` | 69 | observado | sí |
| `tactic_progress` | posición más avanzada de sus tácticas en la matriz ATT&CK / nº de tácticas | `tactic_names` y `eval/portal/attack-catalogo-v19.json` | 69 | observado | sí |
| `asset_criticality` | mayor criticidad de los activos de sus equipos / 10 | `graph/seed/` | 10 | **sintético** | sí |
| `path_proximity` | 1 / (1 + pasos que faltan hasta el activo crítico) | rutas derivadas (`graph/datalog`) | 10 | derivado | sí |
| `exploitability` | mayor EPSS de las vulnerabilidades explotables desde sus equipos | `graph/seed/` (cifras reales, asignación sintética) | 10 | **sintético** | sí |
| `cti_match` | coincidencia con indicadores o actor conocido | F4 | 0 | — | **no** |
| `anomaly` | puntuación de ML-1 en las ventanas de la campaña | ML-1, sin publicar en `det.anomalies` | 0 | — | **no** (extra) |

Cambios frente a la fórmula del ROADMAP, y por qué:

- **`cti_match` se queda fuera del MVP.** El parecido campaña–actor ya se midió en F4 y no funciona (G0016 queda
  entre los puestos 39 y 85 de 173). Los indicadores tampoco sirven: las IP del corpus son privadas. El campo existe
  en el contrato y se declara «sin dato».
- **La centralidad de GDS no entra en `asset_criticality`.** La red tiene 9 nodos y el controlador ya es el activo de
  criticidad 10: contaría lo mismo dos veces.
- **`tactic_progress` sale del orden de la matriz**, no de una escala propia, para no inventar valores. Es una
  aproximación: la matriz no es una secuencia obligatoria.
- **`exploitability` y `path_proximity` se solapan** cuando el paso que falta es una vulnerabilidad. La
  correlación entre los dos se informa.

## Decisiones que cerrar

| # | Pregunta | Propuesta | Alternativa |
|---|---|---|---|
| D1 | ¿Qué es un incidente? | **Una campaña**, más un campo `attack_group` que agrupa las que confirman la misma ruta. El portal ya usa una campaña por incidente | Un incidente por ataque: mejor para el analista, pero solo habría dos con grafo |
| D2 | ¿Qué pasa si falta un factor? | Se reparte su peso entre los presentes y se publica `coverage` (peso disponible). **Nunca se pone un 0**, porque diría «sin riesgo» cuando es «no se sabe». Solo se comparan campañas con la misma cobertura | Valor neutro de 0,5: más simple, pero inventa un dato |
| D3 | ¿Qué pesos? | **Iguales**, como línea base del ROADMAP (F6.2), y análisis de sensibilidad de ±30 % | Pesos a mano: habría que justificarlos con una fuente |
| D4 | ¿ML-4 entra en el MVP? | **No: pasa a extra.** Solo hay 10 campañas con todos los factores. Además, la gravedad prevista en el ROADMAP (etapa y criticidad) sale de los mismos factores: el modelo aprendería su propia entrada | Etiquetar a ciegas con el plan de emulación, sin ver la puntuación |
| D5 | ¿Cómo se sabe si el orden es bueno? | **¿Quedan las campañas reales por encima de las falsas?** (precision@K y MRR, frente a B3). La etiqueta no sale de los factores | Solo el caso de estudio de APT29 |

La D5 necesita una etiqueta real/falsa por campaña v2. Las de v1 están en `detection/evaluation/f3_revision_fp.md`
y en `verdad_datasets.csv`; falta comprobar cuáles de las 69 quedan sin revisar.

## Análisis de sensibilidad

El ROADMAP pedía la estabilidad del top-10. Con 10 campañas completas, el top-10 es siempre el mismo conjunto. Se
mide así:

- **69 campañas, factores comunes:** solapamiento del top-10 y tau de Kendall al variar cada peso ±30 %.
- **10 campañas con grafo, todos los factores:** tau de Kendall y cambio del primer puesto, por escenario.

## Contrato de salida

Lo que devuelve `scoring/score.py`, se guarda en `tfg.incidents` y sirve la API:

```json
{
  "incident_id": "<campaign_id>",
  "attack_group": "<escenario y ruta>, o null",
  "score": 0.0,
  "coverage": 0.0,
  "factors": [
    {"name": "asset_criticality", "value": 1.0, "weight": 0.2, "contribution": 0.2,
     "origin": "sintetico", "evidence": "Directorio activo del dominio en NEWYORK"}
  ],
  "missing": ["cti_match", "anomaly"],
  "narrative": "Frase construida con plantillas a partir de los factores",
  "weights_version": "v1"
}
```

Reglas que los tests tienen que comprobar:

1. La suma de `contribution` es exactamente `score`.
2. Un factor ausente va en `missing`, nunca como 0.
3. Todo factor sintético lleva `origin: sintetico`, y la narrativa lo dice.
4. La misma entrada da siempre la misma salida.
5. La narrativa no contiene ninguna cifra que no esté en `factors`.

## Pasos

| Paso | Qué | Hecho cuando |
|---|---|---|
| 1 | Cerrar D1–D5 | Anotadas aquí y en `BITACORA.md` §2 |
| 2 | `scoring/factors.py`: factores puros a partir de la campaña y el grafo | Tests con las 10 de APT29 |
| 3 | `scoring/score.py`: puntuación, cobertura y narrativa | Las 5 reglas en verde |
| 4 | Tabla `tfg.incidents` y carga de las 69 | Repetir la carga no duplica |
| 5 | Sensibilidad y comparación con B3 | Tabla para la memoria |
| 6 | `api/`: `/api/incidents`, `/api/incidents/{id}`, `/api/incidents/{id}/path`, `/api/stats/overview` y `/api/health` | Tests y OpenAPI |

El topic `enr.incidents`, el WebSocket, `/graph/subgraph` y `/attack/coverage` quedan como extra tras el MVP.

## Antes de empezar

```bash
./scripts/up.sh graph                                            # Neo4j
docker compose -f infra/docker-compose.yml --profile store up -d clickhouse
.venv/bin/pip install pytest httpx                               # faltan en .venv
.venv/bin/python -m scoring.comprobar                            # solo lee: dice si está todo
```
