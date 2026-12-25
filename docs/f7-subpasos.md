# Zenit · F7 · Cobertura y revisión de etiquetas

**Corte retrospectivo del 24 de diciembre de 2026.** [Protocolo previo](evaluation-protocol.md) ·
[Consolidación](f7-consolidacion.md) · [Inventario](../eval/apt29.csv) ·
[Resultados por subpaso](../eval/resultados/subpasos.csv) · [Cómputos y huellas](../eval/resultados/subpasos.json)

El [paso 4 de F7](f7-presupuestos.md) usa las 51 acciones con evidencia directa para etiquetar ventanas
y los 13 subpasos con alerta atribuible para comparar el orden de las filas.

## Qué detectó Zenit

Se localizaron **51 acciones observables** con evidencia directa en los originales de OTRF.
Zenit generó una alerta sobre el mismo registro en 13 casos (25,5 % de 51). En nueve, al menos
una regla citaba además la técnica padre esperada. Con dos días relacionados solo se dan conteos
y proporciones descriptivas. La siguiente tabla muestra dónde deja de haber evidencia.

| Etapa | Día 1 | Día 2 | Total |
|---|---:|---:|---:|
| Subpasos en la fuente de MITRE | 79 | 61 | 140 |
| Omitidos por MITRE por inconsistencias de ejecución | 0 | 6 | 6 |
| Candidatos | 79 | 55 | 134 |
| Sin sensor suficiente para este criterio | 11 | 3 | 14 |
| Sin rastro que cumpla el criterio | 8 | 11 | 19 |
| Solo indicios | 27 | 23 | 50 |
| Acción observable confirmada en el original | 33 | 18 | **51** |
| También localizada en OCSF | 32 | 17 | 49 |
| Con alerta en el evento exacto | 6 | 7 | **13** |
| Con alerta y coincidencia de técnica padre | 5 | 4 | 9 |
| Con alerta tras retirar las siete reglas específicas | 6 | 7 | 13 |
| En campaña por alerta | 2 | 2 | 4 |
| En campaña por evento directo, sin alerta | 1 | 0 | 1 |

**El primer punto de pérdida que merece atención son los 36 subpasos normalizados sin alerta.**
Otros dos se pierden antes, al normalizar el registro de instalación de servicio 7045 (5.A.1)
y la terna de suscripción WMI de Sysmon 19, 20 y 21 (15.A.2). Para ambos falta el mapeador.
Hay nueve subpasos con alerta que no enlazan con una campaña. Las campañas solo cubren tres
patrones, por lo que este último salto no siempre es exigible.

Las dos vías de correlación se cuentan por separado. El 4.B.1 llega a una campaña por la identidad
del registro de PowerShell. Con él hay **cinco subpasos con campaña**. Los otros cuatro son
3.B.1, 5.B.1, 14.A.1 y 20.B.3. La columna `interpretation` da patrón y etiqueta histórica de la
campaña asociada. Una V a nivel de campaña no demuestra que esa campaña explique cada subpaso.

## Qué se ha comparado

1. **Inventario.** Se toman los pares `SubStep` y `TechniqueId` del [archivo publicado por MITRE](https://github.com/mitre-attack/joystick/blob/1829d7b7284caefda0516c6d57271fa64798e284/data/evaluations/apt29/McAfee.1.APT29.1_Results.json).
   Se conservan las seis omisiones del grupo 19. El archivo corresponde a un participante. Solo
   se usan los identificadores y la indicación de omisión. La medición es una autoevaluación.
2. **Correspondencia local.** Los [datos de OTRF](https://github.com/OTRF/Security-Datasets/tree/d9d40ef123d2c87d5d3df28c96bcab4f0faccc87/datasets/compound/apt29)
   reproducen el ejercicio con diferencias en nombres, horarios y equipos. Las [notas de la comunidad](https://github.com/OTRF/detection-hackathon-apt29/issues/12)
   sirven de orientación. El inventario fija equipo, ventana UTC inclusiva del 02-05-2020,
   canal, identificador y condiciones sobre campos del registro original. El canal se deriva del
   identificador en [apt29_reference.py](../eval/apt29_reference.py). `base` compara nombres de archivo,
   `eq` igualdad y `has` exige todas las cadenas separadas por barra vertical. Se ignoran mayúsculas.
   Los criterios con `+` exigen todos los tipos de evento en la misma ventana y equipo.
3. **Independencia limitada.** El [commit be8b155](https://github.com/javiersaguar/TFG-Ciberconciencia/commit/be8b155)
   fija criterios tras examinar los originales y antes de cruzarlos por subpaso con las salidas.
   Las reglas no definen la referencia. Los criterios son adaptaciones locales y falta validarlos
   con otro revisor. El primer día intervino en el diseño y el segundo en el ajuste de v2.
   La [prueba de APT3](f7-apt3.md) tiene referencia y resultados separados.
4. **Alcance de la confirmación.** En `execution`, «confirmada» significa que se observó la acción
   concreta del criterio. Por ejemplo, crear un archivo en destino demuestra la escritura. Su
   procedencia remota y el éxito del objetivo requieren otras pruebas. Para los siete T1105 se usa
   esa escritura como aproximación. Si se excluyen a posteriori, quedan 12 con alerta de 44.
   Texto de script aislado, acceso a memoria sin extracción demostrada o puertos sin contenido
   pueden quedar como indicios. Los 83 casos restantes siguen con ejecución desconocida.
   No hay una fuente independiente que confirme además acciones sin rastro. Por eso coinciden
   aquí los denominadores de ejecución acreditada y de ejecución con rastro. El cociente 13/134
   mezclaría ausencia de prueba y fallos de detección.
5. **Trazabilidad.** Cada referencia incluye ordinal, milisegundo UTC y huella de la serialización
   OCSF. Se verifica la huella contra `events.raw` y `alerts_v2.event_hash` en la misma captura,
   equipo e instante. Hay 23 alertas distintas para los 13 subpasos. Se unen por identificador con
   las campañas y las 67 y 74 filas del portal. El enlace directo de PowerShell usa equipo, canal y
   registro dentro de la captura. `first_position` empieza en 1 y sigue el orden del portal por
   variedad, severidad, último instante e ID de fila. Es retrospectivo. El detalle se guarda
   localmente en `data/f7/trazas.json`. En el CSV, `raw` y `ocsf` cuentan también las señales parciales.
6. **Reglas específicas.** Hay 17 YAML que citan el ejercicio en [Sigma 4faa9d9](https://github.com/SigmaHQ/sigma/tree/4faa9d9d378f726638eb1284e6efd53f1990ee82).
   Diez pertenecen a Windows y siete a los directorios cargados. Se recompilan y se comprueba su
   presencia en el catálogo. Sus ID están en el JSON. Retirarlas del conjunto de alertas excluye
   20 avisos el primer día y 11 el segundo. El 5.B.1 conserva otra alerta sobre la misma evidencia.
   Se mantienen los 13 y las nueve coincidencias de técnica. No se recalculan campañas ni posiciones
   hipotéticas. La ausencia de una cita explícita no descarta otras dependencias.

## Coincidencia por captura

En las 104 capturas completas del conjunto común se cubren **102 de 190 pares captura y técnica
padre** (53,68 %, intervalo percentil del 95 % de 48,08 % a 61,54 %). Se remuestrean capturas
enteras 10.000 veces, semilla 20261224. Las 14 capturas sin alertas permanecen en la muestra.
Se resuelven sustituciones con ATT&CK 19.2 y se excluye una aparición de T0000 sin correspondencia.
Las técnicas que pertenecen a varias tácticas cuentan en cada una. El JSON da conteos por táctica
y por técnica, con porcentajes por técnica desde tres capturas. Esta medida permite que la etiqueta
aparezca en cualquier evento de la captura. Es una cota amplia sobre otra población y no se compara
directamente con el 25,5 % de los dos días.

## Revisión de etiquetas

### Contraste técnico realizado

Se revisaron primero las observaciones seudonimizadas y después se cruzaron los hallazgos con los
patrones. Ya se conocían los resultados históricos. Este contraste identifica dudas para la revisión
humana y conserva **53/69** como precisión estricta histórica. No hay dos revisores independientes
ni una estimación de acuerdo todavía.

| Etiqueta histórica | Señal compatible | Otro patrón visible | Falta evidencia | Total |
|---|---:|---:|---:|---:|
| V, patrón correcto | 28 | 1 | 24 | 53 |
| M, actividad maliciosa con patrón equivocado | 0 | 6 | 5 | 11 |
| R, ruido | 0 | 0 | 5 | 5 |
| Total | 28 | 7 | 34 | 69 |

En `e29e7a29b5…` la ficha histórica atribuye acceso a credenciales. Se aprecia una sesión remota
y actividad sobre el proceso de sesión. **Examinar la evidencia de ambos patrones**, que pueden
coexistir, antes de adjudicar el caso. Las siete revisiones históricas pendientes siguen pendientes.

Las 48 alertas de COMISET se distribuyen en 28 escrituras de índice y 11 de descriptor en el registro
de tareas, tres cambios de arranque, tres de registro de errores y tres creaciones de proceso.
Concentrar la revisión de contexto en las tareas cubre 39/48. Hace falta conocer autorización y cambios
efectivos para calificarlas. Se mantiene la métrica de volumen observado.

El [contraste](../eval/resultados/revision-tecnica.json) agrupa las 117 fichas en 76 representaciones
distintas. Los [motivos](../eval/revision_tecnica.csv) usan la huella de los campos visibles, sin
clave privada. Hay 711 referencias iniciales, cinco sin resolver en dos campañas y 632 registros
después de agrupar por evento dentro de cada caso. Varias alertas pueden señalar el mismo registro.
Se añadieron 216 filas de contexto de red próximas, entre un minuto antes del primer evento y un
minuto después del último, para los puertos 135, 445, 3389, 5985 y 5986. Los registros atómicos se
recuperaron de los ZIP originales siguiendo los ordinales de carga. El filtro por protocolo y la
minimización de campos limitan la atribución. No se han enviado datos a terceros.

### Revisión humana pendiente

- Entregar a cada persona únicamente el mismo `Zenit-revision.html`, fuera del repositorio. Abrirlo
  en el navegador sin conexión. El orden se aleatoriza al generar el lote. Se ocultan etiquetas,
  regla, escenario, predicción, severidad y puntuación. Equipos y objetos se seudonimizan por caso.
  Las secuencias y los registros individuales se distinguen porque las preguntas son diferentes.
- Describir la actividad, elegir una categoría y marcar todos los patrones respaldados. Si faltan
  pruebas, indicar qué falta. Guardar el JSON y reabrirlo para continuar. No compartir respuestas,
  resultados previos ni la clave hasta cerrar ambas revisiones.
- Comparar los JSON antes de adjudicar. Se considera V si se respalda el patrón predicho en actividad
  maliciosa o intento bloqueado, M si hay tal actividad con otro patrón o sin patrón respaldado,
  R si es legítima o error de regla, y ? en casos indeterminados. La inclusión de intentos bloqueados
  valora la detección del intento. Para alertas individuales se conservan las cinco categorías.
- El programa informa del mínimo y máximo de V y de actividad maliciosa en alertas individuales al
  resolver las dudas en ambos sentidos. Con dos revisiones informa de matrices, acuerdo simple,
  kappa de Cohen y discrepancias. Kappa queda vacío cuando el acuerdo esperado es uno. Los códigos
  de los casos son locales. Guardar los dos originales y documentar por separado la adjudicación.
  Con una sola persona se declara revisión única. El contraste técnico no entra en ese acuerdo.

## Reproducción desde la raíz en WSL

Se necesitan las [tablas y ficheros de la consolidación](f7-consolidacion.md#cómo-reproducir-el-corte),
`rules`, `alert_rows`, los repositorios OTRF y Sigma en las revisiones indicadas, el paquete STIX 19.2
y ambos JSONL manuales de APT29 en `data/samples/apt29/`. Todas las consultas usan lectura exclusiva.

```bash
mkdir -p data/f7
curl -fLsS https://raw.githubusercontent.com/mitre-attack/joystick/1829d7b7284caefda0516c6d57271fa64798e284/data/evaluations/apt29/McAfee.1.APT29.1_Results.json -o data/f7/mitre.json
.venv/bin/python -m pytest -q eval
.venv/bin/python eval/run_evaluation.py --check
.venv/bin/python -m eval.apt29_reference
.venv/bin/python -m eval.substeps
.venv/bin/python -m eval.substeps --check
.venv/bin/python -m eval.technical --check
```

La referencia comprueba las tres huellas de origen y genera `data/f7/originals.json`. El evaluador
comprueba su huella antes del cruce. Las ejecuciones repetidas dieron las mismas huellas para
originales, P4 y contraste. Para regenerar el informe técnico se omite `--check`. Los formularios
son locales y se generan por separado para evitar sustituir una clave en uso.

```bash
# Generar una sola vez. Si el directorio existe se conserva intacto.
.venv/bin/python -m eval.review --folder data/f7/revision-01
# Admitir una valoración completa o dos del mismo lote.
.venv/bin/python -m eval.review --folder data/f7/revision-01 --score persona1.json persona2.json
```

El lote preparado se guarda en `data/f7/revision-01/`. Conservar `privado.json` en ese directorio.
Para repetir la preparación, usar otro nombre de carpeta. Cada lote tiene códigos propios.
El programa rechaza duplicados, expedientes incompletos y mezclas entre lotes.
