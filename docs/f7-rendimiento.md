# Zenit · F7 · P10 · Capacidad y latencia

**24 de diciembre de 2026** · [Protocolo](evaluation-protocol.md#p10--capacidad-y-latencia) ·
[Condiciones previas](f7-p10-metodo.md) · [Mediciones](../eval/resultados/p10-muestras.json.gz) ·
[Resumen con las tres repeticiones, media, desviación y extremos](../eval/resultados/p10.json)

**Zenit sostuvo las dos capturas de APT29 a su ritmo original en las seis reproducciones.**
La cola de detección llegó a 18.863 registros en una ráfaga y acabó vacía en las seis. El día
más cargado, la mediana hasta poder consultar una alerta fue de 1,94 s y el p99 de 15,71 s,
promediando los percentiles de las tres repeticiones. La alerta individual más lenta tardó 21,10 s.
Esto importa para el portal. Ver una cola vacía al final puede ocultar varios segundos de espera
durante la ráfaga.

El resultado describe estas capturas y este equipo. Las seis ejecuciones repiten dos entradas
conocidas, con seis lectores asignados a particiones fijas. No permiten inferir el límite con
más equipos, una tasa sostenida superior o una caída de un lector. Tampoco se ha medido el
tiempo hasta una campaña, una recomendación o una respuesta automática.

## B · Tiempo real

| Entrada por repetición | Día 1 | Día 2 |
|---|---:|---:|
| Registros publicados | 196.081 | 587.286 |
| Normalizados y guardados | 194.829 | 585.479 |
| Descartados con causa en la cola de normalización | 1.252 | 1.807 |
| Alertas distintas, con la misma huella que la v2 | 742 | 360 |
| Intervalo entre extremos UTC | 32 min 54,132 s | 38 min 34,989 s |
| Registros/s de media | 99,33 | 253,69 |
| Máximo en un segundo UTC | 8.693 | 8.543 |
| Máximo en un minuto UTC | 37.235 | 72.159 |
| Retrocesos entre líneas sucesivas | 41.362 | 137.036 |
| Mayor retroceso | 100,319 s | 205,734 s |

Se usan los extremos de todos los registros antes de filtrar, con los empates en orden de línea.
Por eso el promedio del primer día difiere de la carga aproximada de referencia del protocolo.
Los intervalos de segundo y minuto están alineados a UTC. El minuto con más carga del segundo día
equivale a 1.203 registros/s. Conservar las pausas es decisivo para observar la recuperación.

### Qué tarda una alerta

Se empieza a contar cuando el productor acepta la llamada correspondiente al evento. Se mide hasta
la primera lectura del mensaje de alerta en Redpanda o hasta la primera consulta positiva a ClickHouse
tras insertar el lote. Son cotas superiores observadas, con el coste de lectura o consulta incluido.
El almacén agrupa hasta 500 alertas y también escribe tras un segundo sin mensajes. Una posición de
lectura al día puede coexistir con un lote aún sin guardar. Ambos tiempos parten del mismo envío.

| Cota en segundos · media de tres percentiles | p50 | p95 | p99 | Desviación del p99 |
|---|---:|---:|---:|---:|
| Día 1 · publicada | 0,168 | 1,187 | 9,200 | 0,395 |
| Día 1 · consultable | 1,904 | 7,691 | 10,619 | 0,612 |
| Día 2 · publicada | 0,413 | 11,004 | 14,692 | 1,236 |
| Día 2 · consultable | 1,944 | 12,020 | 15,709 | 1,243 |

| Día y repetición | Emisor p99 / máximo (ms) | Pico de detección | Pendientes de detección al publicar todo | Drenaje (s) | p99 publicada / consultable (s) |
|---|---:|---:|---:|---:|---:|
| 1 · 1 | 6,66 / 18,76 | 15.573 | 1 | 1,010 | 9,18 / 10,43 |
| 1 · 2 | 5,04 / 13,02 | 16.602 | 1 | 1,012 | 8,82 / 10,12 |
| 1 · 3 | 5,52 / 12,72 | 17.661 | 1 | 1,011 | 9,61 / 11,30 |
| 2 · 1 | 13,54 / 40,34 | 14.081 | 7 | 1,014 | 13,28 / 14,29 |
| 2 · 2 | 10,42 / 35,13 | 18.863 | 6 | 1,013 | 15,56 / 16,59 |
| 2 · 3 | 12,98 / 198,45 | 18.061 | 7 | 1,014 | 15,23 / 16,25 |

![Cola de los seis detectores de cada día durante las tres repeticiones](../eval/resultados/p10-colas.svg)

### Qué se verificó

- El retraso del emisor cumplió **p99 ≤ 250 ms y máximo ≤ 1 s** en cada reproducción. Estos
  umbrales se aplican al calendario de publicación, no al tiempo de detección.
- Se contrastaron los desplazamientos consecutivos, las cantidades por partición, las líneas
  rechazadas, el total persistido y las huellas de los identificadores de alerta frente al histórico.
  Los descartes corresponden a eventos sin mapeador. La cola de errores del detector quedó vacía.
  No se observaron pérdidas ni duplicados sin explicar.
- En las [126 series por partición](../eval/resultados/p10-colas.csv) no hubo crecimiento
  en tres intervalos consecutivos de un minuto sin vaciado observado. Se tomaron 395 y 463 muestras
  periódicas por repetición. La separación máxima fue de 5,124 s redondeando hacia arriba.
  El pico conjunto suma las seis particiones en una misma muestra. Los máximos de cada partición
  pueden darse en instantes distintos.
- El extremo de cada tema se consulta una vez por muestra. Si otro lector avanzó durante la
  consulta, su posición podía superar ese extremo. Se conservan las 64 lecturas afectadas
  (62 del guardado de eventos, una de detección y una del observador, hasta 25 registros).
  El cálculo usa cero pendientes respecto al extremo observado y exige que cada posición ya esté
  cubierta por el siguiente extremo. El cierre exige igualdad exacta. Este ajuste se introdujo
  al analizar la primera repetición. Las muestras no son instantáneas y no muestran vaciados
  o picos ocurridos entre dos lecturas. Una prueba adicional trata las 64 lecturas como pendientes.
  Incluso así, ninguna partición alcanza 37 muestras consecutivas sin un cero inequívoco.
- Al terminar de publicar quedaban también nueve registros por normalizar en cada repetición del
  día 2. El drenaje parte del último envío y termina con la última confirmación de los productores,
  el almacenamiento y la observación. Todas las particiones terminaron en cero.

### Qué tarda una acción observable

La [tabla de subpasos](../eval/resultados/p10-subpasos.csv) contiene los 140 subpasos en cada
vuelta. Las 83 ejecuciones desconocidas y las seis omitidas se mantienen separadas. Entre las
51 confirmadas en [P4](f7-subpasos.md), 13 tuvieron alerta sobre la misma evidencia y nueve
coincidieron en técnica padre. **38 de 51 se quedaron sin alerta**. Sus tiempos quedan vacíos.
La unidad de cobertura es el subpaso, aunque se hayan hecho tres reproducciones.

| Desde el primer registro de evidencia hasta la primera alerta exacta | Día 1 | Día 2 |
|---|---:|---:|
| Con alerta / confirmados | 6/33 | 7/18 |
| Con coincidencia de técnica padre / confirmados | 5/33 | 4/18 |
| Mediana de publicación entre detectados, promediada (s) | 0,328 | 0,284 |
| Máximo observado de publicación (s) | 1,321 | 2,618 |
| Máximo observado de consulta (s) | 2,461 | 4,041 |

Una acción puede tener varios registros y generar varias alertas. Se cronometra la primera alerta
válida desde el primer registro observable, que puede ser posterior al inicio real de la acción.
Los tiempos cortos de esas 13 acciones no representan las 1.102 alertas del conjunto.

## A · Capacidad con entrada cerrada

Día 1 completo, un entorno nuevo por repetición. Se precargan las entradas de cada etapa en
orden de fichero. Se mide con reloj monotónico desde la primera lectura hasta la confirmación
de la última entrega o escritura. La publicación empieza en el primer envío con las líneas
en memoria. Para seis lectores se toma el primer inicio y el último fin del grupo. Se excluyen
la carga de reglas y la espera de salida. Las fases se suceden en el mismo orden en las tres
repeticiones, primero seis detectores y después uno. Se reutiliza el tema normalizado y las
salidas se guardan en temas separados. La caché puede influir en la comparación.

| Etapa | Entradas | Duración media (s) | Entradas/s de media | Desviación | Mínimo–máximo |
|---|---:|---:|---:|---:|---:|
| Publicación | 196.081 | 1,307 | 150.147 | 5.175 | 144.924–155.273 |
| Normalización | 196.081 | 7,631 | 25.706 | 629 | 25.290–26.429 |
| Sigma · 1 proceso | 194.829 | 1.092,107 | 178,4 | 1,7 | 177,2–180,4 |
| Sigma · 6 procesos | 194.829 | 233,071 | 836,4 | 24,6 | 809,1–857,1 |
| Escritura de eventos | 194.829 | 7,633 | 25.526 | 332 | 25.251–25.895 |
| Escritura de alertas | 742 | 0,186 | 3.992 | 165 | 3.807–4.127 |

**El cuello de botella observado es Sigma.** La aceleración media por repetición fue de 4,69 veces
(desviación de 0,11). Con uno y seis procesos se obtuvieron las mismas 742 alertas en las tres pruebas.
El minuto más cargado del día 2 superó la tasa media aislada de los seis detectores del día 1.
Es una comparación orientativa, porque la mezcla de eventos y el coste de las reglas pueden cambiar.
La escritura de alertas se mide en un lote pequeño. No se extrapola a una hora de carga continua.

**Flink por lotes.** Los seis ficheros SQL ejecutan nueve trabajos, incluidas las tres consultas
de comprobación. El tiempo acumulado que comunicó Flink fue de 20,61 ± 0,02 s. Desde la invocación
hasta el cierre de cada cliente, la suma fue de 103,64 ± 4,27 s. Incluye arranque, planificación,
ejecución y presentación de resultados. La diferencia no aísla el coste de arrancar la JVM.
Los flujos intermedios P1, P2 y P3 dieron 6, 56 y 61 entradas. Las cuatro campañas de referencia
coincidieron en identificador y patrón. La coincidencia reproduce la salida histórica, incluida
la clasificación errónea de una campaña del primer día.

El primer intento de A se detuvo al procesar las estadísticas del primer SQL. El lector esperaba
un único trabajo e ignoraba la existencia de la consulta de control. Se corrigió para recoger
todos los trabajos terminados por fichero y se reiniciaron las tres repeticiones desde cero.
El intento incompleto se conserva en local y queda fuera de las medias.

## C · Recursos durante A y B

El [CSV por servicio y repetición](../eval/resultados/p10-recursos.csv) resume los contadores
de CPU en segundos y la memoria en MiB. Incluye arranque y muestreo en los límites de las etapas.
Un núcleo equivale a un segundo de CPU por segundo de reloj entre primera y última muestra.
El pico de CPU usa intervalos de al menos un segundo. En dos escrituras breves de alertas solo
hubo una lectura del proceso, por lo que su tasa de CPU queda vacía.

| Máximo observado de memoria (MiB) | A · capacidad | B · día 1 | B · día 2 |
|---|---:|---:|---:|
| Normalizador | 240 | 136 | 147 |
| Mayor proceso entre los seis detectores | 299 | 252 | 293 |
| Detector único | 444 | — | — |
| Escritura de eventos | 542 | 397 | 533 |
| Escritura de alertas | 198 | 196 | 194 |
| Redpanda | 488 | 506 | 739 |
| ClickHouse | 1.443 | 977 | 949 |
| Flink JobManager | 2.391 | — | — |
| Flink TaskManager | 1.916 | — | — |

En A, cada detector ocupó alrededor de un núcleo. En B, la suma de las medias de los seis
procesos osciló entre 0,62 y 0,79 núcleos el primer día y entre 1,40 y 1,48 el segundo.
Los picos muestreados pueden omitir ráfagas cortas. Los procesos informan RSS y los contenedores
el valor de `memory.current` de su grupo de control, que incluye caché. Los máximos de las filas
no se deben sumar como si fueran simultáneos. El orquestador retiene la entrada en memoria y
su máximo de 1.886 MiB en B pertenece al ensayo.

## D · Consultas del portal

Un cliente local HTTP/1.1 en serie, conexión persistente, 20 llamadas de calentamiento y
200 medidas por consulta en cada una de tres repeticiones. Se mide desde el envío de la
petición hasta leer el cuerpo completo. Las verificaciones de contenido y el cálculo de huellas
se hacen fuera del intervalo. Cada modalidad aporta 5.400 peticiones medidas y 540 de calentamiento.
Todas devolvieron HTTP 200 y la misma respuesta por consulta, incluidos los datos del grafo.

| Consulta · milisegundos | TCP p50 | TCP p95 | TCP p99 | Con descriptor p50 | Con descriptor p99 |
|---|---:|---:|---:|---:|---:|
| Salud de los servicios | 4,13 | 4,79 | 5,47 | 47,95 | 54,66 |
| Lista de incidentes, límite 500 | 6,11 | 7,34 | 8,39 | 51,28 | 55,43 |
| Detalle de un incidente P2 | 3,27 | 4,04 | 4,34 | 47,87 | 51,95 |
| Rutas del mismo incidente | 5,23 | 6,61 | 7,38 | 47,90 | 53,28 |
| Capturas con alertas | 7,07 | 8,98 | 10,08 | 51,65 | 55,74 |
| Alertas por variedad, límite 50 | 8,98 | 11,11 | 12,21 | 51,62 | 59,56 |
| Alertas del día 1 por nivel, límite 50 | 9,79 | 12,79 | 14,21 | 51,63 | 59,57 |
| Evidencia del incidente P2 | 8,73 | 11,03 | 12,13 | 51,90 | 59,87 |
| Resumen de situación | 91,02 | 102,15 | 112,99 | 127,96 | 149,28 |

La primera serie reservó un puerto local y pasó el descriptor al proceso de Uvicorn.
Al revisar la concentración de tiempos en torno a 50 ms se observó que Uvicorn 0.51.0 reconstruye
ese descriptor como `AF_UNIX`, aunque se abrió sobre TCP. El bucle asyncio de este entorno
aplica `TCP_NODELAY` de forma automática a sockets TCP reconocidos como tales.
Se añadió un [control posterior](../eval/resultados/p10-tcp.json) con el arranque habitual por
`--host 127.0.0.1 --port 0`, conservando las [mediciones iniciales](../eval/resultados/p10.json).
Se informa de ambas series. El orden fue fijo y el contraste no permite asignar toda la diferencia
a un único mecanismo de red.

Para estimar lo que espera el portal local interesa la columna TCP. El resumen concentró la mayor espera,
con un p99 medio de 113 ms frente a 14,2 ms en la siguiente consulta más lenta. La medida excluye el renderizado del navegador, la red móvil y la concurrencia.

## E · Coste de los modelos

| Operación | Media (ms) | Desviación (ms) | Mínimo–máximo (ms) |
|---|---:|---:|---:|
| ML-1 · escalado y primer bosque | 132,59 | 4,73 | 127,18–135,93 |
| ML-1 · escalado y diez bosques | 1.278,72 | 14,88 | 1.261,65–1.288,95 |
| ML-3 · construcción del recomendador y referencia | 0,420 | 0,038 | 0,392–0,463 |
| ML-2 · análisis de un informe con modelos cargados | 754,12 | 15,74 | 736,94–767,86 |

- **ML-1.** Se usa el ajuste externo de P5 con 440 ventanas, 34 variables, 200 árboles por
  bosque y las semillas 0–9 en serie. Se cronometra el escalado una vez por repetición y el ajuste.
  Quedan fuera la consulta de variables y la validación por equipo.
- **ML-3.** Se usa el recomendador adoptado en F5, vecinos por entidad. Se prepara la referencia
  de popularidad en la misma llamada, excluyendo la familia de APT29. Quedan 224 entidades y
  222 técnicas. Se construyen estructuras en memoria a partir de datos ya cargados. El coste
  de FastRP, de validar alternativas y de consultar las rutas no entra en ese tiempo.
- **ML-2.** Se analizan las 137 frases de análisis del informe MS-2020-12-18 con las tres
  semillas de SecureBERT 2.0 aumentado, umbral mediano y diccionario podado. Las cinco técnicas
  resultantes se repiten con el mismo perfil. Se incluye lectura del HTML, selección, tokenización,
  inferencia, combinación y sincronización de CUDA. Se excluyen la preparación del diccionario,
  la exportación STIX y la escritura en el grafo. En la RTX 5070 Laptop GPU la carga conjunta
  tardó 2,36 s y el primer análisis de calentamiento 1,81 s, ambos medidos una vez.
  El máximo de memoria asignada por PyTorch fue de 2.211 MiB en las tres repeticiones.
- **Entrenamiento histórico de ML-2.** Se conserva el último tiempo acumulado de cada historial
  de F4.3, 360, 354 y 355 s (media de 356,3 s). Las épocas incluyen validación.
  Esos registros sustituyen la estimación inicial de 5,5 minutos para esta variante.
  No se volvió a entrenar la red.

## Cómo verificar y repetir

### Verificar las cifras publicadas

Desde la raíz, en el entorno Python del proyecto y sin levantar servicios, ejecutar

```bash
.venv/bin/python -m eval.perf.report --check
.venv/bin/python -m eval.perf.figure --check
.venv/bin/python -m eval.perf.http_tcp --check
.venv/bin/python -m pytest -q eval/test_perf.py
```

El primer comando lee [las mediciones](../eval/resultados/p10-muestras.json.gz), contrasta las huellas
del método y los subpasos y vuelve a calcular [el resumen](../eval/resultados/p10.json) y los tres CSV.
Compara los bytes con Git. El paquete conserva muestras de consumo y recursos, tiempos individuales
de alertas y HTTP, repeticiones de ajuste e inferencia y los dos estadísticos de orden que rodean
cada percentil del emisor. El máximo también se conserva. Los percentiles usan interpolación lineal.
La desviación típica entre repeticiones es muestral. En las latencias se resume cada repetición antes
de promediar sus percentiles. Los horarios absolutos de envío y la correspondencia privada entre alerta
y línea solo se vuelven a verificar con los datos locales.

Para preparar el entorno principal desde cero, usar Python 3.14.4 y las
[versiones de las dependencias](../eval/perf/requirements.txt) de este corte.

```bash
python3.14 -m venv .venv
.venv/bin/python -m pip install -r eval/perf/requirements.txt
```

### Volver a medir

- Linux con Docker Engine local, Compose, systemd y cgroup v2. El muestreo lee `/proc` y
  `/sys/fs/cgroup/system.slice/docker-*.scope`. En este corte se usó WSL2 con 24 CPU lógicas
  visibles, Ryzen 9 8940HX y unos 43 GiB para Linux. Mantener el equipo despierto, sin otras
  pruebas de carga, y libres los puertos locales 49092 y 48123.
- Preparar las [entradas de P4](f7-subpasos.md) con los dos JSON de OTRF en `data/samples/apt29`
  y las trazas en `data/f7/trazas.json`. Verificar las [ventanas de P5](f7-presupuestos.md).
  Se necesita lectura de ClickHouse histórico, las tablas de F6 y Neo4j con las rutas del portal.
- Usar las imágenes y el conector de [D1](demo/d1.md#requisitos-que-afectan-a-la-repetición),
  las 2.093 reglas activas de la revisión Sigma `4faa9d9d378f726638eb1284e6efd53f1990ee82`
  y la configuración v2. Las versiones y huellas están en `versions` dentro del paquete.
- Para E hacen falta `data/ml3/{attack,resultados}.json`, el informe HTML local de Microsoft
  `MS-2020-12-18`, el corpus AnnoCTR ampliado, el diccionario ATT&CK y los tres directorios
  `data/ml2/modelos/SecureBERT2.0-base-aug-s*/mejor` con sus resultados de F4.3.
  El [entorno de ML-2](../ml/requirements-ml2.txt) usa CUDA y los pesos locales en formato safetensors, sin descargas.
  Los datos, pesos e imágenes de Docker quedan fuera de Git.

Ejecutar en orden, con nombres alfanuméricos nuevos para cada serie. El piloto acelerado solo
comprueba el circuito. Las seis reproducciones consumen por sí solas 3 h 34 min 27 s de reloj.
Los tiempos de una máquina real varían aunque se mantengan las entradas y las salidas.

```bash
set -e
.venv/bin/python -m eval.substeps --check
.venv/bin/python -m eval.perf.inputs
.venv/bin/python -m eval.perf.sequence pilot prueba01 --rounds 1
.venv/bin/python -m eval.perf.sequence live real02
.venv/bin/python -m eval.perf.sequence capacity cap02
.venv/bin/python -m eval.perf.extras ext02
.venv/bin/python -m eval.perf.report --series real02 cap02 ext02 --output data/f7/p10/informe02
.venv/bin/python -m eval.perf.report --check --output data/f7/p10/informe02
.venv/bin/python -m eval.perf.figure --output data/f7/p10/informe02
.venv/bin/python -m eval.perf.figure --check --output data/f7/p10/informe02
.venv/bin/python -m eval.perf.http_tcp --output data/f7/p10/informe02
.venv/bin/python -m eval.perf.http_tcp --check --output data/f7/p10/informe02
```

El modo `--series` sin `--output` publica el corte en `eval/resultados`. Para comparar otra máquina,
conservar la salida separada. Cada serie guarda sus registros privados en `data/f7/p10`.
Los productores solo conectan al broker de ensayo. Cada día y repetición crea y retira su propio
proyecto Compose, sin reutilizar los volúmenes del corpus histórico. Hay un bloqueo de exclusión.
Para reanudar una serie de A o B se omiten los directorios con `complete.json` si las versiones
coinciden. Si queda un directorio incompleto, conservarlo para diagnóstico y elegir una serie nueva.
Después de un corte brusco, identificar el proyecto exacto en `session.json` antes de limpiar sus
recursos. Las pruebas sin cierre y verificación quedan fuera de las estadísticas.

En el primer piloto de 5.000 registros falló la confirmación repetida del último desplazamiento.
Se corrigió el lector de prueba para confirmar posiciones explícitas. El segundo piloto obtuvo
4.934 eventos normalizados, 66 descartes y las cinco alertas esperadas. Ninguno entra en las cifras.

### Comprobaciones del corte

Se verificaron los pasos previos con `eval/run_evaluation.py --check` y `-m eval.substeps --check`.
El conjunto de pruebas Python versionadas dio 296 pruebas superadas y 67 subpruebas, con avisos
de obsolescencia de dependencias. Se repitió la generación desde las series locales `real01`,
`cap02` y `ext01` y se compararon byte a byte el paquete, los CSV, el resumen y el SVG.
Se verificaron también los tres comandos de comprobación y las 13 pruebas de P10 en una copia
limpia del código y los resultados, sin el directorio de datos y con el mismo entorno Python.
La reproducción de las estadísticas es determinista. Volver a medir los tiempos requiere las
entradas y servicios indicados arriba.
