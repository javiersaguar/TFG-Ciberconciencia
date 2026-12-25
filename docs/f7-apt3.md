# F7 · Prueba independiente de Zenit con APT3

25 de diciembre de 2026 · [Criterios previos](f7-apt3-metodo.md) · [Resultados](../eval/resultados/apt3/resumen.json) · [Detalle por subpaso](../eval/resultados/apt3/subpasos.csv)

**Zenit alertó sobre 10 de 23 acciones documentadas en CALDERA y 15 de 45 en Empire.**
Ninguna de esas acciones aparece entre las evidencias de las campañas publicadas. El recorrido
de CALDERA quedó interrumpido en la emisión de P1 por el tamaño del mensaje. Repetir esa emisión
con más capacidad tampoco recuperó vínculos con las acciones anotadas. Es un resultado de cobertura
parcial sobre dos capturas históricas. No hay una etiqueta de referencia para clasificar cada campaña.

## Qué se mantuvo independiente

Se evaluó Zenit en `5e3dd18`. El [corte 0648f4d](https://github.com/javiersaguar/TFG-Ciberconciencia/commit/0648f4dc27f4b761fd439501d87cc021e8c6322c)
fijó los criterios, las líneas de evidencia, el adaptador y las huellas antes de ejecutar el detector.
Se conocían el directorio y el formato. Las anotaciones se hicieron a partir de los planes y registros
originales, con una única revisión técnica. Se favorecen acciones que dejan rastros concretos.
No se utilizó APT3 para ajustar Zenit ni sus resultados para retocar la referencia.

- El [control histórico](../eval/resultados/apt3/historico.json) encuentra cero menciones en 245 fichas.
  Los eventos de 143 conjuntos de `tfg.events FINAL` empiezan el 30 de abril de 2020.
- Se contrastó además la [entrada de ML-1](../eval/resultados/apt3/entrada-ml1.json) de
  [features.py](../ml/anomaly/features.py). Es otra tabla, `tfg.events_dedup`. Sus 105 identificadores
  no incluyen estas capturas y su primer evento data del 5 de diciembre de 2019. Ambas capturas
  terminan antes. Este control describe las tablas conservadas. No reconstruye entrenamientos perdidos.
  ML-1, ML-2 y ML-3 quedan fuera del ensayo.
- En los 2.403 YAML de Windows de Sigma, la búsqueda de referencias explícitas a la ronda y las
  capturas dio cero coincidencias. Se [compilaron 2.093 reglas](../eval/resultados/apt3/compiladas.txt).
  No hay una variante sin reglas específicas que comparar. Los autores de reglas públicas podrían
  conocer el ejercicio. Las dos capturas comparten laboratorio.
- Los resultados se mantienen separados de APT29. A partir de aquí APT3 queda consumida como
  reserva para v2. Si se usa para diseñar cambios, su repetición servirá como regresión.

## De los planes a la alerta

El [inventario](../eval/resultados/apt3/planes.csv) contiene 136 pares de identificador y técnica
de MITRE que representan **104 subpasos distintos**. Se añade una fila de OTRF, 14.B.1, fuera del
denominador. En CALDERA hay 25 menciones directas, 13 por intervalo y seis sin correspondencia en
la versión localizada del plan. En Empire hay 60 identificadores comunes. El [método](f7-apt3-metodo.md)
detalla las discrepancias, la versión de cada fuente y los criterios para aceptar una acción o intento.

| Medida | CALDERA | Empire |
|---|---:|---:|
| Subpasos MITRE | 44 | 60 |
| Con respaldo del plan | 38 | 60 |
| Con plan, sin evidencia directa anotada | 15 | 15 |
| Con acción documentada | 23 | 45 |
| Con al menos una evidencia normalizada | 23 | 45 |
| Con toda la evidencia normalizada | 22 | 44 |
| Sin alerta sobre los registros anotados | 13 | 30 |
| **Con alerta exacta** | **10/23 (43,5 %)** | **15/45 (33,3 %)** |
| Con técnica padre coincidente entre los comparables | 4/23 | 7/44 |
| Con evidencia en una campaña publicada | 0/23 | 0/45 |

Los [130 registros](../eval/resultados/apt3/evidencias.csv) proceden de 79 anclas y 51 registros
complementarios de creación de proceso. Se cruzan por captura, línea, huella del evento normalizado,
equipo, instante, canal y tipo de evento. Una alerta de la misma técnica en otra línea queda fuera.
Los [vínculos](../eval/resultados/apt3/vinculos.csv) identifican 26 alertas en CALDERA y 51 en Empire.
Solo cuentan una vez por subpaso. En 11.A.1 de Empire, T1064 carece de padre vigente en el resolutor.
Una etiqueta de técnica distinta mantiene el vínculo con la actividad y pierde la concordancia.

**Sensibilidad.** Al exigir mención directa en el plan de CALDERA, se detectan 9 de 19 acciones
documentadas y tres concuerdan en técnica. En Empire se mantienen las 45. Al exigir al menos un
registro normalizado, las tasas principales se conservan. Si se exige conservar todos, quedan 9/22 y
14/44. Se pierden parcialmente 7.C.1 (Security 4698) y 16.I.1 (System 7045 y Security 4697).
Ambos tenían alertas por otras evidencias. La falta de anotación no demuestra falta de ejecución.

## Volumen y prioridad

| Medida | CALDERA | Empire |
|---|---:|---:|
| Equipos y líneas originales | 5 · 101.904 | 4 · 121.659 |
| Normalizadas en 8 clases OCSF | 78.632 | 120.196 |
| Sin mapeador | 23.272 | 1.463 |
| Evidencias normalizadas | 44/45 | 83/85 |
| Alertas y eventos distintos con alerta | 36.695 · 18.415 | 662 · 200 |
| Reglas que alertan y filas agrupadas | 32 · 32 | 27 · 36 |
| Subpasos visibles en las primeras 5 / 10 / 20 / 50 filas | 0 / 0 / 5 / 10 | 0 / 5 / 11 / 15 |

[Referencia y motivos de descarte](../eval/resultados/apt3/referencia.json). Se leyó cada línea,
incluidas las 54 con `user_data` y las 25 sin carga estructurada de Empire. Se conservó la preferencia
del normalizador por `UtcTime` frente a `@timestamp` cuando procede. En UTC, CALDERA va del
20 de octubre de 2019 a las 20:11:06.937 hasta las 20:23:18.546. Empire abarca desde el 3 de mayo
a las 13:44:44.529 hasta el 14 de mayo de 2019 a las 23:47:44.206. Hay 246 registros con fecha
del exportador anterior al día de Empire. No se recortó la captura.

La cola usa la agrupación de F6 por captura y equipo. Se ordena por variedad, severidad y último
instante descendentes, con identificador de fila ascendente para desempatar. Se mide la primera
fila que contiene una alerta vinculada. En CALDERA la primera llega en la posición 19 y en Empire
en la 7. Es un orden retrospectivo. El reloj de detección se igualó al del evento para repetir la
serialización. Este ensayo no mide anticipación, latencia ni capacidad.

### Dos reglas concentran el 98,96 % de CALDERA

El [desglose por regla y origen](../eval/resultados/apt3/reglas.csv) muestra 18.163 coincidencias
de *Relevant Anti-Virus Signature Keywords In Application Log* y 18.150 de *Mimikatz Use*. Cada
regla aporta 9.154 sobre Windows PowerShell 800 y 8.984 sobre PowerShell Operational 4103.
La [primera regla](https://github.com/SigmaHQ/sigma/blob/4faa9d9d378f726638eb1284e6efd53f1990ee82/rules/windows/builtin/application/Other/win_av_relevant_match.yml)
declara `service: application`. Ninguna de sus coincidencias procede de ese canal.
[CompiledRule.applies_to](../detection/evaluator.py) filtra por categoría y deja pasar la regla
cuando carece de ella. Conviene probar el filtrado por servicio con ejemplos de canales distintos
antes de cambiar el evaluador. El volumen restante carece de etiquetas exhaustivas de benignidad.
Contarlo como falsos positivos daría una estimación injustificada.

## Campañas y límite de transporte

Se ejecutaron los seis trabajos SQL originales de v2 por escenario y serie. Se verificaron los
contadores de entrada y el origen de cada evidencia. Las tres etapas intermedias de P1, P2 y P3
produjeron respectivamente 18.154, 18.167 y 438 filas en CALDERA, y 6, 387 y 363 en Empire.

- **CALDERA.** La primera ejecución exploratoria se detuvo en `p1_08_emision` con
  `RecordTooLargeException`. En las dos series se registró el fallo, se continuó con P2 y P3 y
  se leyó el resultado antes de cualquier intervención. El productor rechazó un mensaje de
  3.306.151 bytes con límite de 1.048.576. No se publicó ninguna campaña. P1 queda incompleto.
- **Control añadido tras el fallo.** Se elevaron a 8 MiB `max.request.size` del productor y
  `max.message.bytes` del tema de destino únicamente en el entorno efímero. Se repitió solo la
  emisión de P1 sobre el mismo flujo. Apareció una campaña con las 18.150 alertas de *Mimikatz Use*
  y cuatro de *HackTool - Mimikatz Execution*. Ninguna enlaza con las líneas de referencia.
  La sección `transport_only` queda fuera de las cifras principales. Una mejora futura sería
  publicar referencias paginadas a las evidencias y verificar que se pueden recuperar todas.
- **Empire.** Se publicó una campaña P1 con dos alertas de *Suspicious SYSTEM User Process Creation*.
  Ninguna corresponde a las líneas anotadas. La coincidencia de equipo o de hora no basta para
  adjudicar el patrón. P2 y P3 no publicaron campañas.

La medida termina en la salida de Flink validada con el esquema del consumidor. No se han cargado
las campañas en ClickHouse ni se han evaluado grafo o mitigaciones. La segunda ejecución comprueba
la reproducibilidad, sin aumentar la muestra.

## Reproducción

Trabajar desde la raíz de este corte del repositorio en Linux o WSL2, con Python 3.14.4.
Las dependencias directas son las [de P10](../eval/perf/requirements.txt).

```bash
python3.14 -m venv .venv
.venv/bin/python -m pip install -r eval/perf/requirements.txt
.venv/bin/python -m eval.reserve.report --check
.venv/bin/python -m pytest -q eval/test_reserve.py
```

**Verificación sin servicios ni capturas.** El [paquete](../eval/resultados/apt3/mediciones.json.gz)
contiene los identificadores, huellas, atributos mínimos de las alertas, campañas y recuentos.
Se comparan las huellas lógicas de las dos series y se conserva una copia común. El verificador
recalcula el resumen, las reglas compiladas, la distribución, los subpasos y los vínculos. También
comprueba las huellas del código usado en este corte. Esta comprobación no vuelve a ejecutar Sigma.
La reproducción completa permite contrastar los resultados contra las fuentes originales.

**Reproducción completa.** En un clon nuevo, preparar las entradas que se guardan fuera de Git.
Los dos repositorios externos se pueden preparar con una extracción parcial. Omitir los pasos de
preparación si ya están en las revisiones fijadas. El banco nunca cambia las revisiones locales.

```bash
set -euo pipefail
mkdir -p data/cti/attack infra/flink/lib
git clone --filter=blob:none --no-checkout https://github.com/OTRF/Security-Datasets.git data/Security-Datasets
git -C data/Security-Datasets sparse-checkout set datasets/compound/windows/apt3
git -C data/Security-Datasets checkout --detach d9d40ef123d2c87d5d3df28c96bcab4f0faccc87
git clone --filter=blob:none --no-checkout https://github.com/SigmaHQ/sigma.git data/sigma
git -C data/sigma sparse-checkout set rules/windows
git -C data/sigma checkout --detach 4faa9d9d378f726638eb1284e6efd53f1990ee82
stix=enterprise-attack-19.2.json
curl -fLsS "https://raw.githubusercontent.com/mitre-attack/attack-stix-data/master/enterprise-attack/$stix" -o "data/cti/attack/$stix"
jar=flink-sql-connector-kafka-5.0.0-2.2.jar
curl -fLsS "https://repo.maven.apache.org/maven2/org/apache/flink/flink-sql-connector-kafka/5.0.0-2.2/$jar" -o "infra/flink/lib/$jar"
bash eval/reserve/run.sh
```

[El lanzador](../eval/reserve/run.sh) comprueba el conector, descarga las dos referencias de MITRE
por revisión si faltan, verifica las huellas, el CRC y el inventario, y procesa las dos capturas dos
veces. Compara los resultados entre sí y con el paquete publicado, sin regenerar las tablas versionadas.
Se requiere Docker Compose (probado con v5.3.1), el puerto libre `127.0.0.1:49103`, espacio para
las imágenes y unos 1,1 GiB adicionales por ensayo doble. La entrada se lee como datos pasivos.
Se usaron estas imágenes del [Compose de D1](../demo/compose.d1.yaml).

| Imagen | SHA-256 del manifiesto |
|---|---|
| apache/flink:2.2.1-java17 | `5e4ea98e0da116cba49f485db61060f785f47f330ae80bc5bc43658a51781835` |
| redpandadata/redpanda:v25.2.1 | `218469e5d088757bb2c3ff4c5e272f7eebdc4e94c933e6e15aff10b845cbcd07` |

Cada captura se procesa en su propio proyecto temporal de Compose con cierre de contenedores
y volúmenes al terminar. Las entradas intermedias y registros de ejecución permanecen en
`data/f7/apt3/<serie>`, con permisos privados. Pueden contener datos originales y no se publican.
Para este corte se usaron los siguientes comandos por etapas, con 12 y 10 procesos de Sigma.
El lanzador emplea etiquetas nuevas y ocho procesos por defecto, ajustables con `WORKERS`.

```bash
export PYTHONHASHSEED=0
umask 077
py=.venv/bin/python
"$py" -m eval.reserve.reference --download --check
"$py" -m eval.reserve.detect first --workers 12
"$py" -m eval.reserve.detect second --workers 10
"$py" -m eval.reserve.correlate first
"$py" -m eval.reserve.correlate second
"$py" -m eval.reserve.report --compare first second
```

Las etiquetas deben estar libres. Para regenerar los ficheros de publicación en una copia de trabajo
se usa `--series first second` en lugar de `--compare first second`. La comparación se hace sobre
el contenido descomprimido. Las marcas de ejecución y el orden interno de las evidencias de Flink
quedan fuera. Para repetir además las consultas de procedencia sobre la base histórica del corte,
usar `python -m eval.reserve.history --check` y `python -m eval.reserve.training --check` dentro
del entorno. Son consultas de lectura opcionales. Un cambio posterior del corpus puede invalidar
esa comparación sin cambiar la medición congelada.

### Comprobaciones del corte

Las dos series produjeron archivos de eventos, alertas y resultados de correlación idénticos por captura.
La huella SHA-256 común de las mediciones reducidas fue
`d18e4fa0ec39213a6975cbc7ee5b3f1f9cf7c7191e0b1db649f09fa7e09ef13c`.
Se comprobó `--compare first second` y se ejecutaron `--check` y las nueve pruebas de APT3
en una exportación de Git sin `data/`. Las comprobaciones de referencia, histórico, entrada
de ML-1, P4, P5/P9 y P10 también pasaron. La suite de Python del corte superó 352 pruebas y 67
subpruebas, con avisos de obsolescencia de dependencias.

```bash
.venv/bin/python -m pytest -q $(git ls-files '*test_*.py')
```
