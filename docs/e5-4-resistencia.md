# E5.4 · Carga variable y recuperación de Zenit

**29 de diciembre de 2026. Preparado y verificado sin clúster. La validación experimental queda para el hardware prestado.**

¿Conserva Zenit las detecciones de APT29 cuando la entrada cambia de ritmo o se interrumpe un servicio? ¿Cuánto tarda en volver a procesar al día mientras sigue recibiendo datos?

El [controlador](../infra/k8s/e54/run.py) reutiliza el detector de la revisión `f48c890`, el ensayo de la v4 de `93de01c` y la política de [E5.3c](e5-3c-politica.md). La comparación de lectores fijos frente a automáticos sigue en [E5.3d](e5-3d-comparacion.md). Aquí se fijan seis particiones, tres lectores iniciales y un máximo de seis para mantener constante la configuración en las siete ejecuciones. La matriz pendiente de E5.3d podrá justificar otra configuración en una serie nueva.

## Qué se ha podido comprobar

- El [ensayo local](../infra/k8s/e54/check.py) pasa 3.600 registros sintéticos por el emisor con reloj virtual, uno por segundo de captura. Las siete variantes conservan el orden, la cantidad y la huella de esta entrada. El [resultado guardado](../eval/resultados/e54.json) deja `timing_valid` a nulo porque no hay envío real.
- Las pruebas renderizan con Helm los siete despliegues, comprueban los límites entre tramos y simulan errores de identidad, interrupciones, huecos, cambios de huella y pérdidas. El informe anterior de E5.3d se vuelve a obtener sin diferencias.
- Queda pendiente comprobar en Kubernetes la instalación en tres nodos, la carga, las interrupciones y el recorrido hasta ClickHouse y Flink. No se han medido todavía la capacidad, la memoria, la latencia ni la recuperación de E5.4.

## Entradas y calendario

Cada ejecución usa una hora de captura desde el segundo 0. La entrada de control contiene 196.081 registros de APT29. La mezcla añade 5.255.470 de COMISET del 6 de julio de 2022, hora 06, 13 equipos, semilla 5202. Se esperan 5.451.551 en total. Las huellas de referencia se toman de `d02-apt-retry` y `d02-h61-fresh` de [E5.2d](../eval/resultados/e52d.json). Se cambia el plazo de envío respecto al inicio, conservando el tiempo del evento y el orden de entrada. Las velocidades multiplican la actividad original, que varía a lo largo de la captura.

| Perfil | Entrada e intervención prevista | Emisión nominal |
| --- | --- | ---: |
| `control` | APT29 solo a 1× | 60 min |
| `steady` | Mezcla sostenida a 1× | 60 min |
| `ramp` | Mezcla con cuatro escalones de cuatro minutos a 1×, 2×, 4× y 8× | 16 min |
| `spike` | Mezcla a 1× durante 15 min, 8× durante 60 s y vuelta a 1× durante 37 min | 53 min |
| `detector` | Mezcla a 1× y sustitución del pod `servicio-0` | 60 min |
| `node` | Mezcla a 1× y pausa reversible del segundo trabajador durante 60 s | 60 min |
| `bus` | Mezcla a 1× y sustitución del único pod de Redpanda conservando su volumen | 60 min |

Son 6 h 9 min de emisión por vuelta completa, además de arranque, drenaje y auditoría. Cada orden lanza un solo perfil. Los fallos se programan para el segundo 900 desde el inicio registrado por el emisor, con hasta 15 s de margen. Si el servicio está inestable o se pierde la ventana, se conserva la incidencia. No se desplaza el fallo a un momento más conveniente.

## Qué debe demostrar cada ejecución

1. **Entrega e integridad.** El informe comprueba el calendario, las confirmaciones, la relectura por partición y la asignación inicial. El ensayo v4 contrasta eventos y rechazos por origen y la identidad de los eventos publicados con los guardados en ClickHouse. Rechaza identificadores duplicados de avisos y señales. La entrada termina en las seis posiciones esperadas y el observador verifica los últimos mensajes de salida antes de cerrar. Los marcadores de transacción de Redpanda no cuentan como eventos pendientes. El balance por origen por sí solo no descarta que una sustitución compense una pérdida.
2. **APT29.** Se exigen las huellas de alertas, señales y etapas de campaña de la v4, además de 196.066 eventos normalizados, 15 rechazos, 2.123 alertas, 1.700 señales y cinco campañas. Son valores de referencia. Se reproduce el control en la misma máquina y se recalcula cada informe con esa carpeta. `control_match` queda a nulo si falta la comparación. Debe ser verdadero para publicar una comparación con la mezcla.
3. **Ritmo y latencia.** Se conservan las tolerancias de P10 para el desfase del emisor, p99 ≤ 250 ms y máximo ≤ 1 s. Si `timing_valid` es falso, queda constancia de lo sucedido, pero el escenario no acredita el ritmo solicitado. Los percentiles de `alerts_ms` miden del envío al primer guardado de las alertas de APT29. La correlación de campañas se hace después. `records_s` divide las entradas por el tiempo hasta el último guardado o fin de emisión, el posterior. `rates` estima el ritmo publicado entre la primera y última muestra de cada tramo.
4. **Rampa.** Cada cinco segundos se lee la cola. Se buscan tres aumentos consecutivos entre cortes a un minuto, con tolerancia de tres segundos y sin vaciado intermedio dentro del escalón. Los cortes se desplazan a lo largo del tramo. Un hueco superior a 7,5 s o una lectura fallida deja el escalón sin clasificar. Se completa la captura incluso si aparece acumulación para poder contrastar APT29. Si no se alcanza el límite a 8×, solo se informa del rango observado. Los escalones pueden heredar cola y contienen actividad diferente.
5. **Recuperación.** Se mide desde el fin del pico o la orden de interrupción hasta la tercera muestra consecutiva con servicios listos y avance de las posiciones confirmadas, mientras el emisor sigue activo. Se exigen como máximo 6.000 posiciones en conjunto y 2.000 por partición, umbrales de trabajo derivados de tres lectores y del objetivo de KEDA. Las muestras deben distar entre 4 y 7,5 s y tener una observación de salud a 6 s o menos. Primero debe constar la sustitución del pod por otro UID o la reanudación del mismo nodo. `recovered_s` nulo en estas cuatro pruebas significa que no se acreditó la recuperación bajo carga. El vaciado posterior se mide aparte.
6. **Memoria y huecos.** Se suma `memory.current` de los tres contenedores kind, incluida la caché. El máximo es el pico observado. Durante la pausa del nodo se interrumpe el muestreo de memoria del controlador y sigue el observador de colas en el primer trabajador. Consultar `max_memory_gap_ms`, `max_lag_gap_ms` y `lag_gaps`. Un fallo de lectura del bus deja un hueco, nunca una cola cero.

Los tres nodos comparten un host. La pausa reproduce una indisponibilidad transitoria de un trabajador, sin simular la pérdida definitiva de una máquina. El reinicio con volumen persistente prueba la vuelta del broker único. La tolerancia a pérdida de disco, un bus replicado y la disponibilidad entre hosts quedan fuera de esta serie.

## Reproducción local corta y sin servicios

Desde la raíz, con Python 3.14, PyYAML 6.0.3, Git, Helm del entorno de [E5.3d](e5-3d-comparacion.md) y el objeto Git `93de01c` disponible. El modo `plan` escribe únicamente ficheros locales. Usar un identificador nuevo para cada plan.

```bash
set -euo pipefail
export PATH="$PWD/data/e5/bin:$PATH"
python3 -m infra.k8s.e54.check | diff -u eval/resultados/e54.json -
python3 -m unittest -v infra.k8s.e54.test_endurance
python3 -m infra.k8s.e54.run plan spike pico-local
bash -n infra/k8s/e53/lab.sh
python3 infra/k8s/e53/compare/results.py eval/resultados/e53d | diff -u eval/resultados/e53d/comparison.json -
```

## Solo en el equipo prestado

Usar un host Linux x86_64 dedicado y el mismo perfil de energía toda la serie. Preparar las herramientas, la revisión de Sigma y las imágenes según [E5.3](e5-3-keda.md), las series `ready-a` según [E5.2](e5-2-ejecucion.md) y el conector Flink según [E5.3d](e5-3d-comparacion.md). Reservar espacio para los dos volúmenes de 32 GiB y las imágenes. Reconstruir la imagen auxiliar desde esta revisión para incluir el calendario por tramos. Mantener las mismas imágenes y datos entre el control y las mezclas.

```bash
set -euo pipefail
export PATH="$PWD/data/e5/bin:$PATH"
export ZENIT_SERIES_DIR=/mnt/d/TFG-datos/external/comiset/e52/ready-a
bash infra/k8s/e53/build.sh
bash infra/k8s/e53/compare/build.sh full
```

Las dos órdenes siguientes **sí ejecutan pruebas largas**. Empezar por el control, revisar su informe y lanzar la mezcla base. Para los demás perfiles sustituir `steady` por uno de los nombres de la tabla y cambiar el identificador de salida. Conservar también los intentos fallidos.

```bash
python3 -m infra.k8s.e54.run run control serie01-control --hardware-prestado
python3 -m infra.k8s.e54.run run steady serie01-steady --hardware-prestado
```

Para recalcular sin clúster, usar las evidencias locales. El informe generado automáticamente al final de cada ejecución solo compara con la referencia congelada. El segundo comando añade el control medido.

```bash
d=data/e54/runs
python3 -m infra.k8s.e54.results "$d/serie01-steady" | diff -u "$d/serie01-steady/report.json" -
python3 -m infra.k8s.e54.results "$d/serie01-steady" "$d/serie01-control" > "$d/serie01-steady/paired.json"
```

## Aislamiento y fallos de ejecución

El [laboratorio](../infra/k8s/e53/lab.sh) crea `zenit-e54` con configuración privada en `data/e54/lab/` y rechaza reutilizar un clúster existente. El primer trabajador aloja el montaje de entrada de solo lectura, emisor, observador, almacén, bus y Flink. Los detectores se distribuyen en los dos trabajadores. El controlador comprueba la identidad del clúster y el UID del espacio de nombres antes del fallo. Para una pausa verifica además el identificador y las etiquetas de Docker y la presencia de lectores en el segundo trabajador.

Cada intento deja en `data/e54/runs/<id>/` el plan y los manifiestos. Según el punto alcanzado se guardan el reparto, la serie de recursos, las colas, el recibo del fallo, el HPA, las consultas de Flink registradas, la auditoría y el informe. Ante un error se intenta conservar el motivo y los registros de los trabajos antes de retirar el laboratorio. Una ejecución incompleta no acredita recuperación. Los datos brutos permanecen fuera de Git.

La pausa tiene una reanudación en `finally` y el controlador intenta retirar su propio clúster al finalizar. Un apagado, un fallo durante la creación o una terminación forzada pueden dejar restos. Antes de continuar revisar `data/e54/lab/identity` y los nodos de `zenit-e54`. Si se ha confirmado su identidad y ya no hay una prueba activa, `bash infra/k8s/e53/lab.sh down-endurance` retira ese laboratorio con la comprobación de identidad. Evitar la limpieza global de Docker.
