# Modelo de puntuación (Pilar C)

Fecha: 19-12-2026. Diseño de F6 (ROADMAP). **Decisiones D1–D5 cerradas el 19-12-2026**, aceptadas por Javier tal como
se propusieron y antes de escribir `score.py`.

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
| `path_proximity` | 1 / (1 + pasos sin confirmar de la ruta con más evidencia hasta el activo más crítico del escenario) | rutas derivadas (`graph/datalog`) | 10 | derivado | sí |
| `exploitability` | mayor EPSS de las vulnerabilidades de sus equipos o explotables desde ellos | `graph/seed/` (cifras reales, asignación sintética) | 10 | **sintético** | sí |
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
- **`exploitability` incluye las vulnerabilidades de los propios equipos**, además de las explotables desde ellos. Sin
  eso, la campaña del controlador de dominio se quedaba sin dato y no se podía comparar con las demás.
- **`path_proximity` es igual para todas las campañas de un mismo ataque:** mide hasta dónde ha llegado el ataque, no
  cada etapa. Separa el día 1 del día 2, pero no ordena dentro de cada uno.
- **`exploitability` y `path_proximity` se solapan** cuando el paso que falta es una vulnerabilidad. La
  correlación entre los dos se informa.

## Decisiones cerradas (19-12-2026)

| # | Pregunta | Decisión | Alternativa descartada |
|---|---|---|---|
| D1 | ¿Qué es un incidente? | **Una campaña**, más un campo `attack_group` que agrupa las que confirman la misma ruta. El portal ya usa una campaña por incidente | Un incidente por ataque: mejor para el analista, pero solo habría dos con grafo |
| D2 | ¿Qué pasa si falta un factor? | Se reparte su peso entre los presentes y se publica `coverage` (peso disponible). **Nunca se pone un 0**, porque diría «sin riesgo» cuando es «no se sabe». Solo se comparan campañas con la misma cobertura | Valor neutro de 0,5: más simple, pero inventa un dato |
| D3 | ¿Qué pesos? | **Iguales**, como línea base del ROADMAP (F6.2), y análisis de sensibilidad de ±30 % | Pesos a mano: habría que justificarlos con una fuente |
| D4 | ¿ML-4 entra en el MVP? | **No: pasa a extra.** Solo hay 10 campañas con todos los factores. Además, la gravedad prevista en el ROADMAP (etapa y criticidad) sale de los mismos factores: el modelo aprendería su propia entrada | Etiquetar a ciegas con el plan de emulación, sin ver la puntuación |
| D5 | ¿Cómo se sabe si el orden es bueno? | **¿Quedan las campañas reales por encima de las falsas?** (precision@K y MRR, frente a B3). La etiqueta no sale de los factores | Solo el caso de estudio de APT29 |

## Protocolo de la evaluación

Escrito el 19-12-2026 **antes de calcular ninguna puntuación**.

**Etiquetas.** Una campaña es real si su patrón se esperaba en su dataset (`verdad_datasets.csv`), salvo que una
revisión manual diga otra cosa. La revisión está en `detection/evaluation/revision_campanas_v2.csv`, con las categorías
de F3: V (real), M (ataque real, patrón equivocado) y R (ruido). Solo V cuenta como real.

- Salen **53 reales y 16 falsas** (9 de P1 y 7 de P3). *Hasta el 20-12-2026 eran 54 y 15: se marcó como falsa la P1 de
  NASHUA, después de medir. El motivo está en `scoring/mejoras.md`.*
- 19 filas heredan la revisión de F3. **Otras 7 son nuevas y las tiene que confirmar Javier** (fuente
  «revision 19-12-2026»).
- Hay 3 dudosas. Las métricas se repiten cambiándolas de lado.
- «Falsa» significa casi siempre «patrón equivocado sobre un ataque real»: las capturas son todas ataques.

**Qué se compara**, sobre las 69 campañas y solo con los dos factores que tienen todas (`confidence` y
`tactic_progress`):

| Orden | Qué es |
|---|---|
| B3 | Severidad de la campaña |
| Solo confianza | El primer factor, por separado |
| Solo avance táctico | El segundo factor, por separado |
| Pesos iguales | La puntuación de este pilar |

**Métricas.** Los empates se resuelven con el valor esperado al ordenar al azar dentro de cada empate; si no, el
resultado dependería del orden de la tabla.

- **Principal: AUC**, la probabilidad de que una campaña real quede por encima de una falsa (0,5 es azar). Con un
  intervalo del 95 % por remuestreo de datasets, no de campañas: las de un mismo dataset no son independientes.
- **Precision@10 y precision@20.** La referencia es 53/69 = 0,77, lo que da un orden al azar.
- **MRR.** Se informa porque lo pedía el ROADMAP, pero hay una sola lista y la mayoría de campañas son reales, así que
  estará cerca de 1 y no distingue nada.

**Qué no puede demostrar.** De las 10 campañas con grafo, 9 son reales. Los tres factores de contexto (criticidad, ruta
y explotabilidad) **no se pueden validar con estas etiquetas**: para ellos solo hay sensibilidad y caso de estudio.

## Análisis de sensibilidad

El ROADMAP pedía la estabilidad del top-10. Con 10 campañas completas, el top-10 es siempre el mismo conjunto. Se
mide así:

- **69 campañas, factores comunes:** solapamiento del top-10 y tau-b de Kendall al variar cada peso ±30 %.
- **10 campañas con grafo, todos los factores:** tau-b de Kendall y cambio del primer puesto, por
  escenario, con cada peso a 0,7, 1 y 1,3 veces su valor en todas las combinaciones (243).

## Resultados (19-12-2026, recalculados el 20-12-2026)

Salen de `python -m scoring.evaluar`, que los deja en `scoring/resultados.json`.

El recálculo solo cambia la etiqueta de NASHUA. **Empeora las cifras propias:** el AUC de la puntuación baja de 0,68 a 0,65 y
el de la severidad se queda en 0,58.

### ¿Quedan las campañas reales por encima de las falsas?

69 campañas (53 reales y 16 falsas), con los dos factores que tienen todas:

| Orden | AUC [IC 95 %] | Diferencia con B3 [IC 95 %] | P@10 | P@20 | Valores distintos |
|---|---|---|---:|---:|---:|
| B3: severidad | 0,58 [0,48–0,69] | — | 0,90 | 0,83 | 4 |
| Solo confianza | 0,63 [0,51–0,75] | +0,05 [−0,13, 0,23] | 0,90 | 0,85 | 11 |
| Solo avance táctico | 0,59 [0,44–0,74] | +0,01 [−0,19, 0,21] | 0,80 | 0,83 | 7 |
| **Pesos iguales** | **0,65 [0,51–0,80]** | **+0,07 [−0,13, 0,27]** | 0,80 | 0,80 | 26 |

Al azar, el AUC es 0,5 y la precisión, 0,77. El MRR es 1 en los cuatro: no distingue nada, como se esperaba.

Lectura:

- **No se demuestra que mejore a la severidad.** El AUC es mayor, pero el intervalo de la diferencia incluye el cero.
- **En los 10 primeros puestos es peor que B3** (0,80 frente a 0,90). Las dos falsas que se cuelan son las campañas P3 de
  Empire con PsExec y SMBExec: ataques reales con el patrón equivocado, con confianza alta y táctica avanzada.
- **Lo que sí mejora es el desempate:** 26 valores distintos frente a 4. Con la severidad, 57 campañas empatan.
- **Funciona en P1 y no en P3.** AUC de 0,76 en P1 y de 0,47 en P3, peor que al azar: las P3 falsas son movimientos
  laterales, y esa táctica puntúa más que la escalada. P2 no tiene falsas. Son pocas: 9 falsas en P1 y 7 en P3.
- Con las 3 dudosas cambiadas de lado, el AUC baja a 0,59 (B3, 0,50).

### Sensibilidad a los pesos (±30 %)

| Conjunto | Campañas | Tau-b mínima | Tau-b mediana | Cambia el primero |
|---|---:|---:|---:|---|
| Factores comunes | 69 | 0,84 | 0,95 | en 1 de 7 combinaciones |
| APT29 día 1, todos los factores | 4 | 1 | 1 | nunca (241 combinaciones) |
| APT29 día 2, todos los factores | 6 | 0,87 | 1 | nunca (241 combinaciones) |

El top-10 de las 69 conserva al menos 8 de sus 10 campañas. **El orden depende poco de los pesos exactos**, lo que
apoya dejarlos iguales.

### Caso de estudio: APT29

- **Día 2:** los dos primeros puestos son el robo de credenciales en el controlador de dominio (0,90) y el salto lateral
  que lleva hasta él (0,89). Son las dos campañas que tocan el activo más crítico.
- **Día 1:** el primero es el salto de SCRANTON a NASHUA (0,71). El día 2 puntúa más porque allí la ruta al dominio está
  confirmada entera, y en el día 1 faltan dos pasos.
  **El segundo puesto es la campaña falsa de NASHUA** (0,67), por encima de las dos reales de SCRANTON (0,66 y 0,64): la
  puntuación no corrige una detección equivocada.
- **Por severidad no se verían:** 9 de las 10 campañas son «alta», y el robo en el controlador empata con 56 más.

### Qué aporta cada factor de contexto

- **`exploitability` no ordena nada:** va de 0,9939 a 0,9981. Suma lo mismo a todas las campañas.
- **`path_proximity` separa los dos ataques,** no las campañas de cada uno.
- **`asset_criticality` sí separa** las campañas del controlador de dominio de las de los puestos.
- Ninguno de los tres se puede validar con estas etiquetas: solo una de las 10 campañas con grafo es falsa.

### Por qué el resultado es flojo

11 de las 16 falsas son ataques reales leídos con el patrón equivocado: la prueba mide la confusión entre patrones, no si
el ataque queda por encima de la actividad normal. El diagnóstico y las opciones están en `scoring/mejoras.md`.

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
  "missing_reasons": {"anomaly": "el detector de anomalías no publica sus puntuaciones"},
  "rank": 1,
  "narrative": "Frase construida con plantillas a partir de los factores",
  "weights_version": "v1"
}
```

`rank` es el puesto entre los incidentes con la misma cobertura; los empates lo comparten.

Reglas que comprueban los tests:

1. La suma de `contribution` es exactamente `score`.
2. Un factor ausente va en `missing`, nunca como 0.
3. Todo factor sintético lleva `origin: sintetico`, y la narrativa lo dice.
4. La misma entrada da siempre la misma salida.
5. La narrativa no contiene ninguna cifra que no esté en `factors`.

## Lista de alertas

Las alertas de la misma regla en el mismo equipo, sin huecos de más de una hora, se ven como **una fila**. Se guardan en
`tfg.alert_rows` y las sirve `GET /api/alerts`.

- **Orden:** `order=variety` (por defecto) u `order=severity`. Cada uno desempata con el otro.
- **Filtros:** `dataset`, `level` e `incident`, con `limit` y `offset`. `GET /api/alerts/datasets` da las capturas.
- **En el portal:** sección Alertas, que se abre por captura.
- **Cada fila explica su puesto:** `variety` es el valor y `nearby_rules`, las cinco reglas más cercanas que lo explican.
  `nearby_total` dice cuántas hay en total.
- **Qué está validado:** la variedad ordena mejor que la severidad alerta a alerta en Linux (`protocolo-ataque-normal.md`).
  Por filas y en Windows solo hay una exploración (`protocolo-filas-windows.md`).
- **Límite:** la variedad dice **qué equipo y qué momento** mirar primero. Entre las filas de un mismo equipo casi empata.

La puntuación de los incidentes no usa la variedad.

## Pasos

| Paso | Qué | Hecho cuando |
|---|---|---|
| 1 | Cerrar D1–D5 | ✅ Anotadas aquí y en `BITACORA.md` §2 |
| 2 | `scoring/factors.py`: factores puros a partir de la campaña y el grafo | ✅ Tests con las 10 de APT29 |
| 3 | `scoring/score.py`: puntuación, cobertura y narrativa | ✅ Las 5 reglas en verde |
| 4 | Tabla `tfg.incidents` y carga de las 69 | ✅ Repetir la carga no duplica |
| 5 | Sensibilidad y comparación con B3 | ✅ Tablas de «Resultados» |
| 6 | `api/`: `/api/incidents`, `/api/incidents/{id}`, `/api/incidents/{id}/path`, `/api/stats/overview` y `/api/health` | ✅ Tests y OpenAPI |
| 7 | Lista de alertas: `tfg.alert_rows` y `/api/alerts` | ✅ 6.927 alertas en 1.040 filas, en los dos órdenes |

El topic `enr.incidents`, el WebSocket, `/graph/subgraph` y `/attack/coverage` quedan como extra tras el MVP.

## Uso

```bash
./scripts/up.sh graph                                            # Neo4j
docker compose -f infra/docker-compose.yml --profile store up -d clickhouse
.venv/bin/python -m scoring.comprobar                            # solo lee: dice si está todo
.venv/bin/python -m scoring.cargar                               # puntúa y rellena tfg.incidents
.venv/bin/python -m scoring.cargar_alertas                       # agrupa las alertas y rellena tfg.alert_rows
.venv/bin/python -m scoring.evaluar                              # escribe scoring/resultados.json
.venv/bin/python -m uvicorn api.main:app --port 8000             # documentación en /api/docs
.venv/bin/python -m pytest scoring api
```
