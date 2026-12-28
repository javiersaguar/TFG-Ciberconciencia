# E5.2 · Generador de carga reproducible para Zenit

**Estado del 28-12-2026.** [E5.2a y E5.2b implementadas y verificadas](e5-2-ejecucion.md). [E5.2c integrada y verificada](e5-2c-kubernetes.md). [E5.2d completada](e5-2d-matriz.md). [Plan de extras](plan-extras.md#e5--kubernetes-y-organizaciones-grandes) · [Laboratorio E5.1](kubernetes.md) · [Protocolo P10](f7-p10-metodo.md).

## Qué se quiere demostrar

¿Podemos reproducir la actividad simultánea de 13 equipos, conservar las ráfagas y encontrar las mismas evidencias de APT29 al mezclar ambos flujos?

La métrica principal del **generador** será el retraso p99 entre el instante programado y la llamada real al productor. El criterio de **integridad** será la identidad de los eventos, las alertas y las campañas del caso de control. La **capacidad del sistema** se medirá aparte, comparando caudal, cola y tiempo de drenaje. Una cola creciente puede ser un resultado válido de sobrecarga aunque el emisor cumpla su objetivo.

## 1. Elegir el tráfico antes de medir

Usar solo la parte de ajuste de COMISET REAL. El [extractor E0.4](../detection/evaluation/fa_comiset_completo.py) cuenta todos los eventos, pero de Sysmon 10 solo guarda los dirigidos a LSASS. Para la hora elegida conserva apenas el 1,30 % del tráfico. Reproducir esa copia infravaloraría la carga.

| Ventana según el manifiesto | Equipos | Registros originales | Media por segundo | Uso |
|---|---:|---:|---:|---|
| 06-07-2022, hora 06, ajuste | 13 | 5.255.470 | 1.459,85 | Referencia principal a ritmo real |
| 06-07-2022, hora 07, ajuste | 13 | 4.292.571 | 1.192,38 | Repetición con otra distribución |
| 08-07-2022, hora 10, comprobación | 13 | 5.571.003 | 1.547,50 | Excluida del desarrollo y de las pruebas de E5.2 |

Los 1.548 registros/s del plan general son la **media de la hora más cargada de comprobación**. Los picos por segundo se calcularán sobre la secuencia completa. La tabla usa la hora de `event_original_time` tal como la agrupa E0.4. Verificar las zonas horarias al extraer y documentar el intervalo UTC equivalente antes de programar los envíos.

Selección reproducible a partir de los metadatos de E0.4, sin abrir la telemetría de comprobación. SHA-256 del manifiesto consultado el 26-12-2026, `838dc7e17272df0b41c93263a33c6b358c7b78e82fcb0d0eaefd7b02d8590593`.

```bash
python3 - <<'PY'
import collections, json, pathlib
path = pathlib.Path("/mnt/d/TFG-datos/external/comiset/real-completo/MANIFEST.json")
m = json.loads(path.read_bytes())
assert m["completo"] and not m["fallos"]
hours = collections.defaultdict(list)
for c in m["celdas"]:
    if c["parte"] == "ajuste":
        hours[c["dia"], c["hora"]].append(c)
for key, cells in sorted(hours.items(), key=lambda x: -sum(sum(c["tipos"].values()) for c in x[1])):
    if len({c["host"] for c in cells}) == 13:
        n = sum(sum(c["tipos"].values()) for c in cells)
        print(key, n, round(n / 3600, 2), sum(c["copiados"] for c in cells))
PY
```

## 2. Trabajo por entregas

### E5.2a · Preparar las dos ventanas completas

- [x] Crear un extractor específico en `eval/load/`. Leer el ZIP original de COMISET REAL una vez y seleccionar las dos ventanas con el mismo criterio de equipo, fecha y hora de E0.4. Excluir el equipo apartado, la parte de comprobación y cualquier reserva. Conservar Sysmon 10 completo.
- [x] Escribir los fragmentos comprimidos y ordenados en una carpeta nueva del disco externo. Comprobar el montaje y el espacio disponible. No incluir telemetría en Git, imágenes, ConfigMaps ni informes publicados.
- [x] Contrastar primero el recuento bruto por equipo y tipo con el manifiesto. En la hora 06 deben aparecer 5.212.528 registros Sysmon 10 y 68.107 registros que pasarían el filtro de E0.4. Registrar las copias exactas por separado y eliminar solo las confirmadas antes de fijar el recuento de envío. Investigar colisiones de identidad con contenido distinto.
- [x] Guardar revisión de código, origen y licencia, SHA-256 de las entradas y salidas, equipo seudonimizado, ordinal original, zona horaria, histograma de eventos por segundo, desorden temporal y motivos de descarte. Dos preparaciones del mismo origen deben producir idéntica secuencia lógica.

**Salida de control.** Un manifiesto y una secuencia por equipo. Si no cuadran las 13 series originales, detener esta fase antes de probar rendimiento.

### E5.2b · Emitir a ritmo real y mezclar APT29

- [x] Reutilizar el reloj y los controles de [P10](../eval/perf/). Mezclar las series ordenando por instante UTC, origen y línea original. Mantener las pausas, incluidos los silencios al principio y al final de la hora. Preparar una lectura anticipada acotada para separar el coste del disco del envío.
- [x] Programar cada envío con reloj monotónico. El plazo será el inicio del ensayo más el tiempo relativo del evento dividido por la velocidad. Medir el envío y la confirmación del broker por separado. Registrar esperas de productor, reintentos y errores. Evitar que una espera desplace todos los plazos posteriores.
- [x] Superponer APT29 día 1 completo desde el minuto 10 de la hora de fondo, comprobando que cabe. Desplazar solo el calendario de emisión. Conservar el cuerpo, los tiempos internos, `dataset_id` y `line_no` de D1 para mantener sus identificadores. Mantener separado el tiempo de evento del tiempo de reproducción.
- [x] Para repeticiones sintéticas, asignar un identificador de réplica, nombres de equipo y referencias coherentes. Usar semilla inicial `5202` y registrar el algoritmo de desfase. No reutilizar identidades entre réplicas ni modificar APT29. Verificar que la clave de ClickHouse `(dataset_id, device_hostname, source_channel, record_number)` no colapsa eventos diferentes. Registrar el reparto de carga por partición.

**Salida de control.** Una prueba sin Kafka con reloj simulado debe reproducir el mismo orden y los mismos plazos para la misma semilla, incluso con empates, eventos desordenados y pausas largas. A 2× solo cambia el calendario.

### E5.2c · Integrar la reproducción concurrente en Kubernetes

- [x] Añadir un perfil de carga independiente en [el chart](../infra/k8s/zenit). Mantener intactos el modo por lotes de E5.1 y su verificación. Montar las ventanas en solo lectura en el nodo de kind y únicamente en el emisor. Dimensionar los volúmenes del ensayo a partir de un piloto que mida bytes por evento, retención y espacio libre real.
- [x] Encauzar las entradas de COMISET mediante [su adaptador](../pipeline/normalize/comiset.py). El [normalizador actual](../pipeline/jobs/normalize_job.py) espera eventos Windows con `Channel` y `EventID`. Probar la selección por origen explícito, preservar la trazabilidad y comprobar que D1 sigue dando el mismo resultado.
- [x] Arrancar consumidores, seis detectores y escritores **antes** del emisor. Esperar asignaciones, carga de reglas y disponibilidad del broker. Desactivar la salida por inactividad durante el ensayo. Cerrar cada etapa al alcanzar los desplazamientos finales confirmados de su entrada y vaciar sus productores. Una pausa de diez segundos no debe cerrar el lote.
- [x] Separar los datos por origen en la auditoría. Ejecutar los seis SQL acotados de Flink después del drenaje y medir su duración aparte. Comparar únicamente la proyección de APT29 con D1, conservando las alertas y campañas del fondo en su propio informe. El trabajo de Dagster de E5.1 espera exactamente cuatro campañas y no debe recibir el lote mixto sin filtrar.
- [x] Comprobar recuentos en las tablas antes y después de `FINAL`, más offsets, identificadores y motivos de rechazo. Verificar las copias y pérdidas por origen para que dos errores opuestos no se oculten en el total.

**[Salida verificada](e5-2c-kubernetes.md).** La misma captura APT29 produce las mismas 742 alertas y cuatro campañas con v2, tanto sola como bajo carga. Si se ensaya otro motor, congelar primero su referencia en solitario y mostrar por separado cualquier diferencia con v2.

### E5.2d · Ejecutar la matriz y publicar los resultados

| Orden | Ensayo | Objetivo |
|---|---|---|
| 1 | Datos sintéticos mínimos y piloto de 5 minutos de ajuste | Comprobar formato, disco, memoria, orden, desfases y cierre |
| 2 | APT29 sola y COMISET hora 06 sola a 1× | Fijar controles independientes y localizar el coste del emisor |
| 3 | Hora 06 completa con los 13 equipos y APT29 a 1× | Medida principal, tres repeticiones desde estado limpio |
| 4 | Hora 07 con la misma mezcla a 1× | Contrastar otra distribución temporal |
| 5 | Hora 06 a 2× y 4×, después copias hasta 50 equipos a 1× | Separar aceleración temporal de aumento de equipos. Rotular toda réplica como sintética |

En los perfiles de más de 13 equipos se replican grupos completos y se elige con la semilla el subconjunto final. Publicar la tasa realmente ofrecida. Los perfiles de 500 y 5.000 equipos quedan como objetivos de ensayos posteriores. No extrapolar capacidad a partir del número de copias.

## 3. Criterios de aceptación y parada

| Control | Regla propuesta |
|---|---|
| Fidelidad de emisión | Heredar P10. Retraso p99 ≤ 250 ms y máximo ≤ 1 s. Si se incumple, conservar el intento y marcarlo inválido para estimar la capacidad de Zenit |
| Acumulación | Cada 5 s medir el extremo publicado y la posición procesada por partición. Tres minutos consecutivos de crecimiento sin vaciado intermedio indican saturación |
| Integridad | Cero eventos perdidos o duplicados sin explicar, descartes trazables y cola final vacía en cada consumidor. Si falla, detener la serie y conservar evidencias |
| Equivalencia | Comparar las dos huellas de [E5.1](kubernetes.md#resultado-del-ensayo-local) en el subconjunto APT29. Verificar también los 196.081 registros de entrada, 194.829 normalizados y 1.252 descartes esperados |
| Seguridad del ensayo | Fijar antes de cada perfil un límite de disco y un tiempo máximo de drenaje según el piloto. Si se agotan, cancelar la emisión y marcar la ejecución como incompleta |
| Informe | Por repetición, publicar tasa programada, enviada, confirmada y procesada, retrasos p50/p95/p99 y máximo, CPU, memoria, cola máxima y tiempo de drenaje. Separar la latencia hasta alerta del tiempo de correlación por lotes |

La referencia anterior de la v2 fue de 836 registros/s con seis procesos. El criterio de parada de E5.2d exige que, si se acumula cola a 1×, los perfiles de presión adicional se ejecuten únicamente sobre el bus con relectura independiente.

## 4. Cierre de la evaluación local

La [matriz completa](e5-2d-resultados.md) conservó las huellas de APT29 en las horas 06 y 07. Hubo acumulación sostenida en las seis particiones de Sigma en las cuatro mezclas válidas a velocidad real. El bus superó las pruebas de 2× y 4×. Los 20.554.213 registros del perfil de 50 equipos se confirmaron y releyeron, pero la emisión quedó fuera de tolerancia por su p99 de 364,16 ms. La [bitácora](e5-2d-matriz.md) detalla los intentos excluidos y la reproducción.

El [resumen](e5-2-resumen.md) recoge las condiciones de energía y los límites de la comparación. Repetir la matriz es opcional si se dispone de hardware prestado. Antes de escalar, verificar la equivalencia del motor rápido de E1.6 y establecer una referencia en el nuevo equipo.

E5.2 se cierra con un comando reproducible, pruebas automáticas, manifiestos de ejecución, informe agregado en Markdown y una explicación de cualquier intento fallido. El autoescalado con KEDA corresponde a E5.3, las pruebas de resistencia y recuperación a E5.4 y la reducción de Sysmon 10 a E5.5.
