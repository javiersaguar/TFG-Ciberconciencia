# E5.2d · Capacidad de Zenit con actividad real de fondo

[Plan y criterios](e5-2-generador-carga.md) · [Integración](e5-2c-kubernetes.md) · [Perfiles](../infra/k8s/zenit/load/profiles.py) · [Ejecución](../infra/k8s/series.py)

**Serie `d02` cerrada el 28-12-2026.** [Resumen y límites](e5-2-resumen.md) · [Mediciones por corrida](e5-2d-resultados.md) · [Manifiestos y métricas](../eval/resultados/e52d.json)

**La v2 conserva la evidencia, pero con seis detectores no mantiene el ritmo de la hora 06.** En las tres mezclas válidas se confirmaron 5.451.551 entradas por corrida, con 5.447.858 eventos normalizados y 3.693 rechazos explicados. Se conservaron las 742 alertas y cuatro campañas de APT29, más las 149 alertas de fondo. La tasa efectiva mediana fue de 1.004,24 eventos normalizados/s frente a 1.513,29 normalizados/s necesarios para completar esa hora en tiempo real. El drenaje posterior añadió entre 27,57 y 52,29 minutos antes del SQL. La cola final vacía demuestra que se recuperó la carga. Durante la emisión sí hubo retrasos importantes.

## Pregunta y alcance

¿Puede la v2, con seis lectores Sigma y 2.093 reglas por lector, mantener el ritmo de trece equipos de COMISET REAL mientras reproduce APT29 día 1? Se verifica la conservación de evidencias independientemente de la velocidad. Toda la prueba se ejecuta en un nodo local de kind. El conjunto de ajuste procede del 6 de julio de 2022 en UTC. Se excluye la reserva del 8 de julio. Se usan exclusivamente las ventanas preparadas en [E5.2a y b](e5-2-ejecucion.md), con las fuentes y licencias allí indicadas.

| Orden | Perfil | Calendario | Registros previstos |
|---|---|---|---:|
| 0 | Pruebas sintéticas locales | Intervalos, cruces de hora, réplicas, silencios y origen | Casos mínimos |
| 1 | `adjust` | [600, 900) de la hora 06, mixto a 1× | 481.641 |
| 2 | `apt` | Solo el control dentro de la hora completa a 1× | 196.081 |
| 3 | `background` | Solo hora 06, 13 equipos a 1× | 5.255.470 |
| 4–6 | `h6` | Hora 06 y APT29 a 1×, tres estados limpios | 5.451.551 por corrida |
| 7 | `h7` | Hora 07 y APT29 a 1× | 4.488.652 |
| 8–9 | `double`, `quad` | Misma mezcla de la hora 06 a 2× y 4× | 5.451.551 por corrida |
| 10 | `copies` | Hora 06 con fondo ampliado a 50 equipos y un control a 1× | 20.554.213 |

El perfil de 50 equipos es sintético. Se conservan 13 series originales y se añaden 37 copias con renombrado y desfases circulares, con semilla 5202. Todos los entornos privados tienen sus propios topics, tablas, grupos, pods y volúmenes. El reloj de la hora incluye los silencios antes y después de APT29. El control de 1× dura una hora aunque no haya mensajes cada segundo.

## Reproducir la matriz

Preparar las herramientas, imágenes y ventanas `ready-a` como en [E5.2c](e5-2c-kubernetes.md#repetición-desde-la-raíz-del-proyecto). La máquina debe permanecer encendida sin suspensión, con el disco montado y Docker disponible. El tiempo total incluye el drenaje de cada corrida. Evitar otras mediciones de rendimiento simultáneas. Desde la raíz de la copia de trabajo en Ubuntu se ejecuta lo siguiente.

```bash
set -euo pipefail
export PATH="$PWD/data/e5/bin:$PWD/data/e52/venv/bin:$PATH"
python -m unittest eval.load.test_load infra.k8s.test_load infra.k8s.test_matrix
helm lint --strict infra/k8s/zenit
helm lint --strict infra/k8s/zenit -f infra/k8s/values-load.yaml
helm lint --strict infra/k8s/zenit -f infra/k8s/values-load.yaml --set load.transport=true
bash infra/k8s/load.sh up
bash infra/k8s/load.sh matrix serie01
```

El comando `up` se ejecuta una vez por laboratorio. La matriz necesita un nombre nuevo de hasta 12 letras minúsculas o dígitos, empezando por letra. Para sesiones largas en WSL con systemd se puede sustituir la última orden por esta ejecución supervisada y consultar el progreso.

```bash
systemd-run --user --unit=zenit-e52d-serie01 --working-directory="$PWD" /bin/bash infra/k8s/load.sh matrix serie01
journalctl --user -u zenit-e52d-serie01 -f
```

La serie se guarda en `data/e52c/serie01-series.json`. Cada corrida deja en su subcarpeta los hashes de ficheros, la revisión de base, los límites, los contadores del nodo, los tamaños de disco, las huellas, la auditoría y los tiempos SQL cuando corresponda. El resumen se regenera tras cada corrida. Se puede reconstruir sin levantar Kubernetes con `python3 -m infra.k8s.analysis_load serie01`. Los ficheros `serie01-summary.md` y `serie01-summary.json` quedan en `data/e52c/`. Los tiempos, los consumos y los nombres de corrida varían entre repeticiones. La verificación se basa en los recuentos, la integridad y las huellas de referencia.

Una serie interrumpida entre corridas puede retomarse repitiendo el mismo comando. Se releen los informes terminados. Se rechazan carpetas incompletas para evitar reenviar datos a un bus parcial. Para repetir toda la matriz desde cero hay que usar otra etiqueta. Para continuar tras una interrupción diagnosticada se aplica el procedimiento de reanudación de la bitácora. El lanzador pone a cero las réplicas de los servicios del espacio propio después de guardar su informe y comprobar el UID. Los volúmenes se conservan hasta desmontar el nodo con `bash infra/k8s/load.sh down`, una vez acabada la serie. E5.1 tiene otro contexto y queda en marcha.

### Comprobar la entrega sin lanzar carga

Desde la raíz, con el entorno indicado arriba, se puede contrastar la tabla con el JSON publicado, comprobar los límites de emisión y verificar contra E5.2c las huellas de APT29. La segunda orden requiere también los registros privados de `d02`. Reconstruye cada resultado desde los registros de auditoría o del emisor y comprueba el resumen y las huellas de los archivos locales.

```bash
python -m unittest infra.k8s.test_e52d_results
ZENIT_CHECK_D02=1 python -m unittest infra.k8s.test_e52d_results
```

Se reconstruyeron sin diferencias los 12 informes cerrados de `d02`. Se ejecutaron 33 pruebas con los registros locales y se validaron los tres perfiles de Helm. El JSON conserva cuatro manifiestos de código porque se corrigieron el lanzador, el seguimiento de disco y la reanudación durante el ensayo, y se ampliaron las pruebas. Cada fila remite a su manifiesto. Los intentos interrumpidos carecen de informe final y se documentan en la bitácora.

## Qué mide cada cifra

- **Fidelidad de emisión.** El reloj monotónico y los histogramas de E5.2b miden la llamada de envío respecto al plazo. Se exige p99 ≤ 250 ms y máximo ≤ 1 s. Un intento fuera de tolerancia se conserva y se excluye de la estimación de capacidad. El circuito completo admite una repetición desde cero si solo falla la fidelidad. Un fallo de integridad detiene la serie.
- **Tasas.** La programada divide entradas por duración prevista. Las tasas enviada y confirmada dividen los envíos y las confirmaciones por el tiempo desde el inicio del calendario hasta la última confirmación, incluidos los silencios. La procesada divide eventos normalizados por el tiempo hasta el cierre del último lector de la fase concurrente. Son medias de corrida. En particular, el control APT29 incluye largos intervalos sin actividad.
- **Alertas.** La cabecera `sent_ns` se toma al entregar al productor. El escritor registra el tiempo al leer cada alerta, antes de insertar. Se incluye el tiempo de cola y de agrupación en lotes. Se utiliza el mismo reloj monotónico del nodo en todos los pods. El tiempo de transporte se excluye del documento OCSF, de los identificadores y de la huella reproducible. Una fuente sin alertas carece de latencia de alerta.
- **Colas.** Se toman posiciones confirmadas y extremos por partición cada cinco segundos. Para 37 muestras seguidas se comprueba que ninguna sea cero y que los valores de los instantes 0, 60, 120 y 180 s crezcan estrictamente. Los intervalos superiores a 7,5 s invalidan el muestreo. Se publican máximos simultáneos por etapa, máximos por partición y número de ventanas solapadas. El drenaje se mide desde el vaciado del productor hasta la última barrera de consumidores. La relectura independiente y la ejecución posterior de los seis SQL de Flink se distinguen de esa medida. El piloto parcial se cierra sin SQL.
- **Recursos.** El lanzador muestrea el cgroup v2 del nodo privado durante la fase concurrente. La CPU media es el incremento de `usage_usec` en segundos dividido por el intervalo real. La memoria máxima muestreada usa `memory.current`, incluye la caché y se acompaña de memoria anónima. Incluye la infraestructura de kind y los servicios del nodo. El resto del portátil puede competir por recursos. Los tamaños físicos de Redpanda y ClickHouse se miden antes, aproximadamente cada minuto, al drenar y al acabar.
- **Límites de seguridad.** El piloto pide 16 GiB por volumen y hasta 3.300 s de drenaje. Después se reservan 4 GiB por volumen más el doble del crecimiento previsto según el piloto, con un mínimo de 1.800 bytes por entrada para Redpanda y 2.600 para ClickHouse. Se exigen otros 20 GiB libres al comenzar y se interrumpe si quedan menos de 10 GiB o se supera un volumen. El límite de drenaje es el mayor entre 1.800 s y el doble del tiempo estimado a la tasa procesada del piloto. El límite global suma el calendario y 900 s de margen. Las mediciones concretas y los límites quedan en cada manifiesto.
- **Integridad.** Cada corrida relee clave, documento, tiempo de evento y cabeceras estables por partición. Los calendarios de las horas 06 y 07 y del control deben coincidir con E5.2b. El circuito completo exige la igualdad de las claves por origen antes y después de `FINAL`, los offsets finales, los motivos de rechazo y las dos huellas D1 de E5.1. Se compara también el fondo de la hora 06 con su ejecución independiente.
- **Parada por saturación.** Las horas completas a 1× mantienen el calendario aunque se forme cola y se espera hasta el drenaje. Si ya hay acumulación sostenida se evita aumentar la presión sobre el circuito completo. Los perfiles extra usan únicamente el emisor, Redpanda, una relectura de control y las marcas de ejecución en ClickHouse. La relectura verifica el contenido al terminar. En ese caso no se atribuyen al detector tasas, alertas, campañas ni tiempos de esos perfiles.

## Bitácora del laboratorio

- **27 de diciembre de 2026.** El intento inicial `d01-adjust` quedó incompleto. Una fusión de ClickHouse retiró una parte temporal durante la medida del tamaño del volumen. Se detuvo el flujo, se guardaron los registros y se añadió un máximo de cinco intentos de lectura por volumen. Una medición que siga fallando detiene la corrida.
- El segundo piloto, `d02-adjust`, completó la auditoría. Al salir del lanzador hubo un error de variable `tag` después de que se modificara el propio script en ejecución. Se regeneró el informe con `python3 -m infra.k8s.size report data/e52c/d02-adjust` y se comprobó la igualdad byte por byte con el informe ya guardado. La matriz reanudó a partir de ese piloto. Las siguientes corridas usan el lanzador estable.
- El piloto confirmó 481.641 entradas y 481.541 eventos normalizados. Hubo 92 rechazos de APT29 y 8 de COMISET. Se recibieron 27 alertas del tramo de APT29. El máximo simultáneo de eventos pendientes en Sigma fue 314.653 y se midieron 422,96 s desde el final de la emisión hasta el cierre del último lector. Las seis particiones registraron acumulación sostenida. La tasa efectiva hasta el cierre fue 665,78 eventos normalizados/s. Esto dimensiona las pruebas posteriores y activa la medición del bus para los perfiles de presión adicional.
- El primer control de una hora, `d02-apt`, conservó 742 alertas y cuatro campañas. El p99 del emisor fue 256,7196 ms y el máximo 412,774178 ms. Se excluyó del análisis de capacidad y se repitió desde cero.
- Durante `d02-apt-retry` se comprobó que el portátil estaba conectado a la red eléctrica. El 27 de diciembre a las 13:26:38 UTC se cambió MSI Center de Equilibrado a Rendimiento extremo y se verificó la selección. Los eventos de APT29 terminan en el segundo 2574 y el cambio ocurrió durante el silencio posterior. Los tiempos de proceso de la captura y los SQL de esa repetición corresponden a condiciones de energía distintas. Desde la prueba de fondo se solicitó mantener Rendimiento extremo. No se modificaron los ajustes avanzados. Una diferencia entre corridas de distinta carga no permite atribuir causalidad al perfil de energía.

- El control repetido de APT29 pasó con p99 de 39,73 ms, máximo de 127,51 ms y las dos huellas esperadas. COMISET sola produjo 149 alertas y cero campañas. Sus 5.253.029 eventos y 2.441 rechazos suman 5.255.470 entradas. Al terminar la emisión necesitó 1.620,60 s para vaciar las colas.
- `d02-h61` se interrumpió a los 21 minutos porque varias fusiones de ClickHouse coincidieron con los cinco intentos de lectura. Se corrigió el seguimiento del espacio. Si solo desaparecen partes del directorio de almacenamiento y hay un total físico numérico, se consulta también el tamaño de las partes del catálogo, incluidas las inactivas. Se usa el mayor de ambos tamaños y se guardan las dos mediciones. Se mantiene la parada ante otros fallos persistentes o falta de espacio.
- `d02-h61-fresh` verificó 5.451.551 entradas, 5.447.858 eventos normalizados y 3.693 rechazos. Coincidieron por origen los identificadores y los resultados de ambos controles. Hubo 742 alertas y 4 campañas de APT29 y 149 alertas de COMISET sin campañas. El p99 del envío fue 26,27 ms. Sigma llegó a acumular 1.812.543 eventos pendientes. El drenaje tardó 1.654,11 s. La latencia mediana de las alertas de APT29 pasó de 0,58 s en solitario a 643,70 s en esta mezcla. Esta observación aislada no permite estimar aún la variabilidad entre repeticiones.
- `d02-h62` conservó el resultado de ambos orígenes, pero el p99 de 789,66 ms y el máximo de 5.197,73 ms incumplieron la tolerancia de emisión. La corrida transcurrió de 18:08 a 20:01 CET. Según el operador, Rocket League se abrió a las 18:22 CET y coincidió con parte de la emisión. La competencia por recursos es una explicación plausible, aunque no hay una prueba causal. El incumplimiento de P10 basta para excluirla con independencia del juego.
- A las 20:56 CET el operador interrumpió manualmente `d02-h62-retry` para usar el portátil. Se guardó la evidencia de interrupción y se detuvieron los servicios del espacio de nombres. Ninguna de estas dos corridas se cuenta como segunda repetición válida.

### Reanudación de esta serie

A las 21:38 CET del 27 de diciembre se retomó la serie con autorización del operador. Se reactivaron con `docker unpause` los dos nodos de kind, ClickHouse, Dagster y Neo4j. Tras verificar `/readyz` y los nodos de ambos clústeres, se inició `zenit-e5-ldmatrix3` como unidad de usuario de systemd. La segunda mezcla se reinició desde cero como `d02-h62-retry-fresh`.

Para retomar una serie interrumpida en la misma copia y con el nodo privado aún presente, el comando de esta serie es `bash infra/k8s/load.sh matrix d02`. El orquestador vuelve a revisar los informes guardados y usa un espacio nuevo para repetir un intento con `incomplete.log` y una marca manual `retired`. No se reutiliza el bus parcial. Antes de reanudar, verificar que ninguna otra sesión esté midiendo o haya retomado la serie. La marca solo se admite una vez por intento. Debe conservarse el motivo y comprobarse antes que los trabajos del intento estén detenidos.

### Repeticiones tras la pausa

- `d02-h62-retry-fresh` terminó el 27 de diciembre a las 23:12 CET con p99 de 26,44 ms y máximo de 107,37 ms. El drenaje duró 1.824,56 s.
- El 27 de diciembre Windows registró un cambio de política energética de MSI Center a las 23:11:50 CET (registro System, UserModePowerService, evento 51), compatible con la selección de Equilibrado comunicada por el operador. Kubernetes registró el final de los detectores de la segunda mezcla a las 23:08:55 CET y el inicio de los de la tercera a las 23:13:00 CET. El cambio ocurrió entre ambas fases de detección, durante el cierre de la segunda corrida. Las tres repeticiones se mantienen por cumplir P10 y se presentan por separado en el [resumen](e5-2-resumen.md).
- `d02-h63` terminó el 28 de diciembre a la 01:09 CET con p99 de 38,15 ms y máximo de 129,62 ms. El drenaje duró 3.137,20 s.
- Las tres mezclas válidas conservaron los mismos recuentos y huellas. Todas acumularon cola en las seis particiones de Sigma. La tasa efectiva mediana fue de 1.004,24 eventos normalizados/s. Las medianas de latencia de las alertas de APT29 fueron 10,73, 12,04 y 18,23 minutos. La variación entre repeticiones impide atribuir una mejora concreta al perfil de energía.

### Contraste y cierre del 28 de diciembre

- La hora 07 ofreció 4.488.652 entradas. Hubo 4.486.984 eventos normalizados y 1.668 rechazos. Se repitieron las dos huellas de APT29 y se sumaron 53 alertas de fondo. Las seis particiones de Sigma acumularon cola. El drenaje duró 1.753,93 s y la mediana de latencia de alerta de APT29 fue 14,76 minutos. Las alertas de fondo no están etiquetadas como falsos positivos.
- Tras la saturación a 1× se midió solo el transporte. A 2× y 4× se confirmaron y releyeron 5.451.551 registros por perfil, a 3.028,36 y 6.056,35 registros/s. Los p99 de envío fueron 32,96 y 53,76 ms.
- `d02-copies` confirmó y releyó 20.554.213 entradas a 5.708,64 registros/s. El máximo de envío fue 814,19 ms y el p99 alcanzó 364,16 ms. Superar el umbral p99 de 250 ms excluye este perfil de las estimaciones de capacidad. La prueba de presión del emisor termina al medir ese límite. La mezcla de 50 equipos cambia también la generación de eventos y su distribución temporal. No se registraron bloqueos por cola llena del productor. Para aislar el coste de las copias conviene comparar la generación en vivo con el mismo calendario preparado en disco y verificar que ambas huellas coinciden.
- A las 04:56 CET terminó la unidad de systemd con éxito. Hubo nueve informes válidos y tres fuera de tolerancia. Los dos intentos interrumpidos de `d02` quedaron aparte. Se comprobaron cero réplicas activas en los despliegues del ensayo y se conservaron sus volúmenes.

## Interpretación de los recursos

El equipo dispone de 16 núcleos físicos y 32 procesadores lógicos, de los que WSL ve 24 y 43 GiB de RAM. En la repetición de APT29 se observaron 2 periodos de limitación de CPU del emisor sobre 11.353 y un pico de memoria del pod de unos 74,5 MiB. La cuota del emisor es de dos CPU y 2 GiB. La lectura corresponde a una instantánea del cgroup del pod durante la fase final de la captura. No establece si alguna ráfaga concreta coincidió con esa limitación.

Durante el control de COMISET, alrededor del segundo 3.685 del observador, cada proceso de Sigma había consumido unos 3.668 segundos de CPU con un límite de dos núcleos. Cada pod registró dos periodos de limitación en más de 36.800 y su memoria máxima individual fue inferior a 180 MiB. El cuello observado es la evaluación en seis procesos. La memoria disponible y la cuota de CPU por proceso no explican por sí solas la acumulación.

Para contrastar el retraso del emisor se puede repetir la misma ventana con los mismos datos, semilla y velocidad, cambiando solo el perfil de energía y anotando periodos de CPU limitada. Para la cola de detección, la unidad de paralelismo es la partición de `norm.events`. Con seis particiones ya se usan seis lectores. Con hardware prestado, E5.3 podría comparar seis y doce particiones con el mismo número de lectores por partición y la misma referencia de integridad. Aumentar memoria por sí solo carece de respaldo en estas medidas.

Referencias de configuración. [Perfiles de MSI Center para portátiles](https://download.msi.com/archive/mnu_exe/nb/Notebook-MSI-Center-User-Guide.pdf#page=20) · [Solicitudes y límites de CPU en Kubernetes](https://kubernetes.io/docs/tasks/configure-pod-container/assign-cpu-resource/).
