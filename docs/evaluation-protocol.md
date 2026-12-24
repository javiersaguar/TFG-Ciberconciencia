# Protocolo de evaluación de F7

**Revisión del 24-12-2026 · En curso.** La [primera versión del 20 de diciembre](https://github.com/javiersaguar/TFG-Ciberconciencia/blob/ae49f2b/docs/evaluation-protocol.md)
se escribió después de las mediciones de F3–F6 y antes de P4, P5 independiente y P10.
Esta revisión fija el análisis antes de ejecutar esas tres pruebas y la comparación por presupuesto.
El primer entregable reúne la evidencia anterior y recalcula P1–P3 y la prioridad de las campañas. [Estado y resultados](f7-consolidacion.md).

## Qué se intenta comprobar

| Bloque | Preguntas conservadas | Resultado principal |
|---|---|---|
| Detección | P3, P4 y P5 | Volumen observado, cobertura por subpaso y aportación de ML-1 al mismo coste |
| Correlación | P1 y P2 | Precisión estricta por campaña, exhaustividad por captura y reducción global |
| Conciencia situacional | P6, P7 y P8 | Campañas explicadas por el grafo, extracción de técnicas y predicción de enlaces por separado |
| Utilidad para el analista | P9 | Hitos distintos que revelan las primeras K filas frente a la severidad |
| Rendimiento | P10 | Capacidad por etapa y latencia hasta una alerta disponible |

La comparación es una autoevaluación. [MITRE](https://medium.com/mitre-attack/attack-apt29-results-released-cd30b3686ad9)
aporta el diseño del ejercicio. [OTRF](https://github.com/OTRF/Security-Datasets/blob/master/datasets/compound/apt29/README.md)
produjo las capturas de laboratorio. No se atribuye una certificación ni una nota oficial.

## Preguntas

| | Pregunta | Estado | Medida principal |
|---|---|---|---|
| P1 | ¿Las campañas detectadas son reales y cuántas se escapan? | Consolidado, revisión pendiente | Precisión por campaña y exhaustividad por captura |
| P2 | ¿Qué gana el analista con las campañas frente a las alertas sueltas? (B1) | Consolidado, revisión pendiente | Reducción sobre la evidencia y global |
| P3 | ¿Qué volumen se observa en COMISET? | Medido | Alertas y campañas por equipo y hora |
| P4 | ¿Qué pasos y técnicas dejan una alerta atribuible? | **Por medir** | Cobertura por paso y coincidencia por técnica |
| P5 | ¿ML-1 ve algo que las reglas no ven? (B2) | **Por medir** | Ventanas marcadas con y sin ataque |
| P6 | ¿Extrae bien las técnicas de los informes? (ML-2) | Medido | F1 por frase |
| P7 | ¿Qué campañas consigue explicar el razonador? | Medido | Campañas explicadas en el día 2 |
| P8 | ¿ML-3 mejora a la popularidad? (B4) | Medido | MRR |
| P9 | ¿Ordena mejor que la severidad? (B3) | Campañas medidas, filas pendientes | AUC y cobertura entre las primeras K filas |
| P10 | ¿Sigue el ritmo real y cuánto tarda en avisar? | **Por medir** | Eventos por segundo y latencia p50, p95 y p99 |

## Qué se sabe antes de escribir

Estas cifras están publicadas en el repositorio. F7 las reúne y contrasta los artefactos disponibles.

| | Resultado conocido | Fuente |
|---|---|---|
| P1 | F3 (v1): 36 campañas reales de 55, precisión 0,65. Versión actual (v2): 53 de 69, 0,77 | `detection/evaluation/f3_revision_fp.md`, `scoring/model.md` |
| P2 | v1: 0,859 sobre la evidencia y 0,122 global. Solo el 14 % de las alertas acaba en una campaña | ROADMAP, F3 |
| P3 | 15 equipos sin ataque conocido, 50,6 h: 0,95 alertas por equipo y hora, 0 campañas | ROADMAP, FA.3 |
| P5 | AUC de 0,995, con 28 ventanas. Solo con el volumen, 0,941 | `ml/anomaly/resultados.json` |
| P6 | Sistema en uso, en validación cruzada: F1 de 0,518 por frase y 0,700 por informe. El diccionario solo, 0,249 y 0,479. El 0,590 y el 0,713 de la memoria son del modelo anterior, en la partición de prueba | ROADMAP, F4.3 |
| P7 | Día 1 (diseño): 4 de 4. Día 2 (validación): **3 de 6** con las reglas v1. La v2 da 6 de 6, pero se ajustó viendo el día 2 | ROADMAP, F5.3 |
| P8 | MRR de 0,691 con vecinos y 0,610 con popularidad. Los modelos aprendidos **no mejoran** a los vecinos | ROADMAP, F5.4 |
| P9 | Campañas: 0,65 frente a 0,58, **sin demostrar** que mejore. Alertas: 0,92 frente a 0,61 en siete escenarios externos | `scoring/model.md`, `scoring/protocolo-ataque-normal.md` |
| P10 | Un detector ha ido a entre 78 y 182 eventos/s y seis a la vez, a unos 630. Nunca se ha medido la latencia | ROADMAP, F2.1; bitácora |

### Tres límites que salen al preparar el protocolo

1. **El 0,995 de ML-1 mide acuerdo con las reglas.** La etiqueta de esa prueba es «la ventana tiene una alerta de Sigma».
   Sirve para saber si los dos detectores coinciden, pero no para saber qué añade uno al otro. P5 necesita otra verdad.
2. **La muestra independiente inicial es pequeña.** El laboratorio propio etiqueta por la hora de cada prueba y no por reglas. Sus 29
   pruebas caen en **4 ventanas de 5 minutos**. P5 será un caso de estudio.
3. **No hay cadena continua hasta la campaña.** Los patrones leen un flujo intermedio que publica un trabajo por lotes, y la v2
   solo existe por lotes. Hoy se puede medir la latencia **hasta la alerta**, no hasta la campaña.

## Reglas comunes

- Congelar antes de las pruebas la versión de normalización, catálogo, reglas compiladas, SQL de Flink, Datalog,
  modelos, umbrales, referencias y código de evaluación. Guardar revisión y huellas con cada ejecución.
  Las tablas existentes son resultados históricos. Una huella del código local no certifica qué código generó esas tablas.
- Separar **diseño**, **calibración**, **evaluación retrospectiva** y **reserva** en los resultados.
  Día 1 y atómicas intervinieron en el diseño. Día 2 fue validación de v1 y se usó al ajustar v2.
  Cualquier ajuste posterior se etiqueta v3, con su fecha y su propia evaluación.
- Conservar los conteos de numerador y denominador. Para los cocientes agrupados, intervalo percentil del 95 %
  con 10.000 remuestreos de capturas completas o de equipos en COMISET, semilla 20261224.
  Remuestrear conjuntamente las dos alternativas sobre los mismos grupos si se estima una diferencia.
  Indicar cuántas muestras tienen denominador válido. Para proporciones independientes usar
  [Wilson](https://doi.org/10.1214/ss/1009213286). Con dos escenarios, un único equipo, o resultados constantes
  sin variación estimable, dar conteos descriptivos y declarar el límite. Un intervalo que incluye el cero
  no demuestra mejora. No interpretar los subpasos de una misma campaña como réplicas independientes.
- Repetir dos veces la consolidación determinista y contrastar las huellas. Para tiempos, al menos tres
  ejecuciones, con valores individuales, media, desviación, mínimo y máximo. Las repeticiones de una captura
  miden variabilidad de la máquina. Publicar también fallos, resultados negativos y desviaciones del plan.
- Proteger la reserva. Si se inspeccionan las detecciones antes de fijar la referencia, el análisis pasa a retrospectivo.
  [TESSERACT](https://www.usenix.org/conference/usenixsecurity19/presentation/pendlebury) motiva controlar los sesgos
  de selección y tiempo.

## Muestras y controles

| Fuente | Uso y alcance |
|---|---|
| F3 | Las mismas 9 capturas de corpus y 101 atómicas para v1 y v2. Seis atómicas con ficha parcial se excluyen solo de P4 por técnica |
| APT29 | Dos días por separado, con planes y cronología de OTRF. Día 1 ya está en F3 |
| COMISET REAL v2 | 106 fragmentos de 15 equipos sin ataque conocido. Separar las 4 capturas del equipo con pruebas y el piloto v1 |
| Laboratorio propio | Ventanas según el manifiesto. Distinguir intentos bloqueados, ejecución y preparación |
| AnnoCTR, ATT&CK y AIT | Pruebas independientes de los componentes P6, P8 y del orden retrospectivo de alertas P9 |
| APT3 | Reserva candidata para cobertura. Requiere superar el control de integridad, compatibilidad e independencia |

### APT3 antes de mirar resultados

[OTRF documenta dos reproducciones](https://github.com/OTRF/Security-Datasets/blob/master/datasets/compound/windows/apt3/README.md).
La hoja de cálculo corresponde al segundo escenario. Para el primero se necesita el plan compatible con CALDERA.
Tratar los 136 subpasos propuestos como inventario provisional. Verificar los identificadores y la correspondencia
por escenario antes de fijar el denominador.

El historial del ROADMAP en `f656cbd` ya menciona una exploración del directorio. No se encontró uso en el ajuste
en las referencias consultadas. Registrar este antecedente y confirmar procedencia, solapamiento de ficheros,
reglas específicas y separación respecto del entrenamiento antes de afirmar independencia.
Para la versión OTRF `d9d40ef`, los dos gzip terminan con un LF adicional tras un miembro válido. Comprobar
integridad y tamaño del miembro sin alterar el original. Hay dos esquemas, uno con `winlog` y otro con
`event_data`. El adaptador solo transforma formato. Exigir recuento de entradas, horas UTC y equipos,
clases cubiertas, errores y descartes explícitos. Fijar criterios de detección con el plan, antes de consultar Sigma.
Si faltan referencias o fuentes, publicar por escenario qué se puede medir y por qué. Mantener fuera del agregado de APT29.

## P1 y P2 · Campañas y reducción frente a B1

- **Principal.** V / campañas. V significa patrón correcto, M actividad maliciosa con patrón equivocado y R
  ruido. **Complementaria.** (V + M) / campañas. M sigue siendo un error de interpretación.
  No es exhaustividad de ataques. La clasificación histórica presupone V para un patrón esperado sin
  revisión en contra. No presentarla como revisión independiente.
- Mostrar por patrón y total, en el conjunto común de F3 y en el ámbito ampliado de v2 por separado.
  Para v1 transcribir la revisión de F3 incluidas las tres correcciones del corpus. Para v2 usar
  `revision_campanas_v2.csv`. Mantener señaladas las siete revisiones del 19-12 pendientes de confirmación y
  repetir la precisión estricta invirtiendo las tres etiquetas dudosas en v2. En v1 invertir la fila 13 de la revisión original.
- **Exhaustividad por captura.** Contar pares captura–patrón esperados por la ficha que tienen al menos
  una V. Incluir capturas sin alertas y publicar también coincidencia bruta del patrón antes de revisión.
  La ficha puede omitir comportamientos. El estimador usa una lista fija para las dos versiones.
- **B1.** Con A alertas distintas, E alertas utilizadas como evidencia y C campañas, quedan A − E + C
  unidades de revisión. Reducción global (E − C) / A y sobre evidencia (E − C) / E. Hacer la unión por
  captura e identificador de alerta. Una referencia compartida se cuenta una vez y un evento sin alerta
  se excluye de E. Por patrón se simula mantener solo ese patrón. Informar por separado cuando cambia A.
  Contar unidades no mide minutos de trabajo.

### Revisión a ciegas

Aleatorizar y seudonimizar las 69 campañas, incluidas las 42 sin revisión individual, y las 48 alertas de
COMISET. Ocultar veredictos anteriores, puntuación, severidad, nombre del escenario y predicciones.
Conservar tiempos relativos, equipos seudonimizados y evidencia contextual suficiente. El revisor describe
primero la actividad y los patrones que respalda. Un evaluador coteja luego la predicción. Para COMISET distinguir
actividad legítima, intento bloqueado, actividad maliciosa, error de regla e indeterminado.
[Yang et al.](https://www.usenix.org/conference/usenixsecurity24/presentation/yang-limin) justifican separar
intentos y actividad legítima. Las dudas se publican con sensibilidad a ambos extremos.
Con dos personas independientes, registrar tabla de desacuerdos, acuerdo simple y kappa de Cohen antes de
adjudicar. Con una, declarar revisión única. El segundo revisor sigue sin confirmar.

## P3 · Volumen en COMISET

Sumar por fragmento y equipo el tiempo entre primer y último evento. Incluir fragmentos sin alertas.
Publicar alertas, alertas altas o críticas y campañas por hora de equipo observada. No asumir que las horas
están completas o que todos los avisos son falsos. Cero campañas observadas no garantiza una tasa nula.

## P4 · Cobertura y pérdida de evidencia

- Usar los 134 subpasos del ejercicio original como inventario candidato. Antes de ver las salidas,
  fijar para cada día el identificador, criterio, fuente independiente, equipo, ventana UTC, señal requerida
  y relaciones admisibles entre eventos. Registrar coincidencias y ambigüedades con referencias reproducibles.
- Diferenciar ejecución confirmada, descartada o desconocida y, en otra columna, rastro disponible o ausente.
  Sin registro ni confirmación externa se informa **sin rastro, ejecución desconocida**. Si consta ejecución
  por otra fuente, la ausencia de telemetría es una pérdida de cobertura completa.
- Seguir el paso hasta evento original, OCSF, alerta, campaña, interpretación y posición. Vincular por captura,
  equipo y evidencia concreta (identificador o huella y ordinal). Permitir varias evidencias por paso y
  varios pasos por evidencia solo con criterios satisfechos. Una etiqueta de técnica aislada no basta.
- Denominadores separados para ejecutados confirmados y ejecutados con evidencia observable.
  Publicar por día las exclusiones, los pasos detectados y la primera pérdida en cada etapa aplicable.
  Comparar la versión íntegra con la que excluye las reglas específicas del ejercicio. Registrar los ID
  realmente compilados, sin suponer que los 17 ficheros citados equivalen a 17 reglas activas.
- Como análisis complementario, conservar la coincidencia por técnica padre en ATT&CK v19 sobre las
  104 capturas con ficha completa. Publicar conteos por táctica y porcentajes por técnica desde tres capturas.
  Es una cota superior por coincidencia dentro de la captura. No estimar precisión o F1 con fichas incompletas.


## P5 · Aportación de ML-1 frente a B2

Una observación es una ventana UTC de cinco minutos por equipo. Congelar Isolation Forest, 200 árboles,
configuración C, y un control idéntico con el número de eventos como única variable. Solo procesos, ficheros
y red. Semillas 0 a 9. Conservar los votos y exigir al menos seis de diez para la alerta del modelo.

1. Calibrar en los 15 equipos de COMISET dejando fuera a cada equipo al puntuarlo. El presupuesto es el número
   de ventanas marcadas por Sigma desde nivel medio. Mantener el nivel alto como segundo presupuesto.
2. Comparar Sigma, Sigma ∪ ML-1 y Sigma ∪ volumen. Contar una sola vez cada ventana marcada por la **unión**.
   Para cada corte de Sigma (incluido sin reglas) fijar el umbral mínimo del modelo que respeta el presupuesto
   en calibración, usando como puntuación el sexto mayor valor de las diez semillas y sin romper empates.
   Permitir desactivar el modelo. Conservar la combinación original de Sigma aunque no deje margen adicional.
   Informar la curva de todos los cortes, sin seleccionar el ganador con las etiquetas de prueba.
3. Reentrenar en COMISET completo, congelar umbrales y publicar carga real en la línea base independiente.
   Si se supera el presupuesto de referencia en prueba, no afirmar mejora a igual ruido.
4. Conservar las 4 ventanas del laboratorio con pruebas, las 11 excluidas por preparación o restos y las 65 de
   referencia tras excluir las 10:50. El intento T1055 fue bloqueado. Con las etiquetas de P4, añadir los dos días
   de APT29 por separado, sin heredar las etiquetas de Sigma. Una ventana sin verdad queda indeterminada.
   Informar sensibilidad, ventanas extra ganadas y perdidas, precisión y curva PR donde haya ambas clases fiables.

Solo interpretar como indicio una ganancia de cobertura a igual o menor volumen en prueba. Si el control de volumen
la iguala, indicarlo. El laboratorio tiene un solo equipo y una herramienta común a las pruebas.

## P6–P9 · Grafo y prioridad

- P6 consolida F1 por frase e informe en validación cruzada de ML-2 y el diccionario. P8 compara MRR de
  ML-3 con popularidad (B4) y vecinos. ML-3 no cambia las rutas de Datalog.
- P7 reproduce las campañas explicadas por Datalog v1 y v2. Mantener aparte las explicaciones de campañas
  mal clasificadas. Una explicación interna no valida por sí sola el recorrido real del ataque. Diez campañas
  con grafo, nueve V, solo permiten descripción. Registrar la criticidad sintética.
- P9 conserva AUC y precisión a 10 y 20 de las 69 campañas, usando sus dos factores comunes y B3 por severidad.
  El análisis de AIT se refiere a alertas, con información anterior y posterior, y se informa aparte.
- Nueva prueba retrospectiva sobre las **67 y 74 filas agrupadas** de los días 1 y 2, respectivamente.
  Comparar variedad de F6.3 con severidad sobre las mismas filas. Para K = 5, 10, 20 y 50 contar hitos distintos
  de P4 con al menos una alerta vinculada en las primeras K filas. Publicar también el número de alertas
  subyacentes y las filas sin hito conocido. Desempatar por valor esperado. Si un hito aún no visto aparece en m
  de las n filas empatadas y se toman k, aporta 1 − C(n−m,k)/C(n,k). Cada hito se cuenta una vez.
- Ampliaciones separadas. Retirar únicamente factores que intervengan en cada orden. Para el margen de
  intervención reconstruir el grafo y las señales solo con evidencia disponible en cada instante. Restar al
  instante del salto lateral confirmado la disponibilidad de la primera alerta válida previa, informar también
  los saltos sin aviso y los avisos tardíos. Los [29 minutos de CrowdStrike](https://www.crowdstrike.com/en-us/press-releases/2026-crowdstrike-global-threat-report/)
  son una media de eCrime en 2025 y no se usan como plazo para APT29.

## P10 · Capacidad y latencia

Referencia de capacidad con APT29 día 1 entero (196.081 eventos, unos 33 minutos), en el portátil del proyecto. Los *topics*, los grupos de
consumo y las tablas son propios de la prueba: los resultados oficiales no se tocan.

**A. Capacidad.** Cada etapa por separado, con su entrada ya llena: publicar, normalizar, detectar, guardar eventos, guardar
alertas y los patrones por lotes. Se mide del primer mensaje al último, sin contar la espera final. La detección, con 1 y con
6 procesos, que son las particiones que tiene.

**B. Latencia a velocidad real.** Se publica cada día por separado a su ritmo original y con 6 detectores. La hora de envío se anota aparte,
sin tocar el evento. Se mide de ese envío a la alerta publicada y a la alerta consultable en ClickHouse: p50, p95 y p99.

**Criterio.** Mantener el ritmo exige reproducir el calendario previsto sin pérdidas o duplicados
inexplicados y sin crecimiento sostenido de la cola. Registrar por partición la serie de retraso, máximo,
cola final, desviación del emisor y tiempo de drenaje tras el último envío. Acordar antes de medir la tolerancia
de calendario y la ventana para detectar acumulación. Un retorno puntual a cero no basta. Usar reloj monotónico
para duraciones y documentar el tratamiento de los retrocesos de hora del evento de [D1](demo/d1.md).
Para cada subpaso registrar también el tiempo desde el inicio hasta la primera alerta válida, incluyendo
los fallos en el denominador de cobertura. Los cortes de 15 y 30 minutos, si se muestran, son descriptivos.

**Carga de referencia.** El día 1 va a 96 eventos/s de media, pero su minuto más cargado llega a 614. Con un solo detector no
debería dar tiempo en ese minuto. Con seis va muy justo, así que seguramente se forme algo de cola.

**C. Recursos.** CPU y memoria de cada proceso y contenedor cada 5 segundos, durante A y B.

**D. API.** 200 peticiones a cada consulta del portal, tras 20 de calentamiento y con un solo cliente: p50, p95 y p99.

**E. Coste de los modelos.** Tiempo de entrenar ML-1 y ML-3, y de analizar un informe con ML-2. ML-2 no se vuelve a entrenar:
se usa lo ya medido, unos 5,5 minutos por entrenamiento.

**Comprobación.** Las alertas de cada repetición tienen que ser las mismas. Si no lo son, se para y se busca el motivo.

**Qué no puede demostrar:** la latencia hasta la campaña, ni el comportamiento con más equipos o en otra máquina.

## Ejecución por pasos

1. Protocolo revisado y registro de decisiones.
2. Consolidación de las cifras existentes. El comando `.venv/bin/python eval/run_evaluation.py` consulta
   en modo de lectura, comprueba los resultados publicados y genera `eval/resultados/consolidacion.json`.
   Las revisiones pendientes siguen abiertas. Ver [reproducción y límites](f7-consolidacion.md).
3. Revisión de etiquetas, reserva APT3 y P4. Fijar primero el inventario independiente, después medir.
4. P5 y P9 por presupuesto, con el inventario cerrado.
5. P10 por etapas y a velocidad real con recursos aislados.
6. Resultados finales, figuras y memoria.

Cada paso se revisa con Javier antes del siguiente. El comando se ampliará a medida que se cierre cada bloque.
El mínimo incluye los pasos 1–6 y APT3 si supera los controles. El margen de intervención, el estudio completo
de componentes y el estrés con pérdidas, duplicados, retrasos o cargas superiores quedan como ampliaciones.

## Fuera del mínimo

Latencia hasta campaña, Log4Shell y GoldenSAML sin normalizador, comparación externa con Wazuh, prioridad
aprendida, validación independiente contra SQL, autoencoder y modelos secuenciales.

## Historial de decisiones

- 20-12-2026. Protocolo original en `ae49f2b`. Fija las preguntas y registra resultados preexistentes.
- 24-12-2026. Se conserva la precisión estricta, se añade la interpretación amplia, se separan poblaciones,
  se controla el coste conjunto de B2, se define la reserva APT3 y el análisis por filas. P10 conserva dos
  pruebas distintas. Las mediciones por paso, ML independiente y rendimiento siguen pendientes.
- 24-12-2026. Tras ver las diferencias de volumen entre v1 y v2 se añade el recuento exploratorio de alertas
  nuevas por regla sobre F3. Se mantienen los denominadores y criterios originales.
