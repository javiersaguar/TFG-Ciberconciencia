# E5.3d · Seis lectores fijos frente a KEDA

**28 de diciembre de 2026. Piloto funcional completado. Matriz de carga pendiente de hardware prestado.**

¿Puede Zenit mantener las detecciones y el tiempo de aviso usando menos recursos cuando el volumen de eventos cambia? Comparamos la misma v4 con seis lectores fijos y con el [perfil de E5.3c](e5-3c-politica.md) de tres a seis lectores. Ambos tienen un techo de 12 CPU y 12 GiB para el detector. El operador de KEDA está presente en las dos condiciones. Solo la automática tiene un `ScaledObject`.

## Lo que sabemos del piloto

Se reprodujeron dos veces los mismos diez segundos de la hora 06, a velocidad real, desde el segundo 600, con semilla 5202. Fueron 14.058 registros de COMISET y 107 de APT29 por condición. Se usaron seis particiones. La huella del calendario coincide con [E5.2c](../eval/resultados/e52c.json) y la relectura de Redpanda coincide partición a partición entre ambas ejecuciones.

| Medida observada | Fija | KEDA |
|---|---:|---:|
| Lectores activos durante el envío | 6 | 3 |
| Eventos guardados en ClickHouse | 14.165 | 14.165 |
| Rechazos | 0 | 0 |
| Retraso p99 del emisor | 11,88 ms | 8,09 ms |
| Mayor cola conjunta muestreada | 1.554 | 1.406 |
| Mayor cola de una partición | 718 | 684 |
| Cola final de entrada | 0 | 0 |
| Tiempo extra hasta el último guardado | 876 ms | 956 ms |
| Segundos de lector estimados | 65,86 | 33,10 |

[Informe y diferencias](../eval/resultados/e53d/comparison.json) · [Eventos y posiciones de la condición fija](../eval/resultados/e53d/pilot-1-fixed/audit.json) · [Condición automática](../eval/resultados/e53d/pilot-1-keda/audit.json).

**El piloto verifica el recorrido hasta ClickHouse.** KEDA se mantuvo en el mínimo. Esta ventana no produjo alertas ni señales. La latencia de alerta queda en `null` y se omitió Flink. El ciclo real de subida y bajada se comprobó por separado en [E5.3c](e5-3c-politica.md). Solo hay una pareja, primero fija y después automática. Durante ambas ejecuciones hubo otros contenedores de Flink y Redpanda en el portátil. Con tan pocas muestras y el equipo compartido, las diferencias de recursos y tiempos no permiten estimar una mejora de rendimiento.

El reparto de los 14.165 registros fue 2.246, 3.407, 1.574, 0, 3.953 y 2.985. Una partición asignada a un lector quedó sin tráfico. El cálculo local sobre las mismas claves para 12 y 24 particiones dio siete y nueve particiones con tráfico, respectivamente. **Solo el perfil de seis se ejecutó en Kubernetes.** Se mantiene la clave por equipo para conservar el orden. Abrir más particiones no divide la actividad de un mismo equipo entre lectores.

## Diseño de la comparación larga

Por cada tamaño de entrada y memoria (6, 12 o 24 particiones) se preparan siete ejecuciones independientes.

1. **Control.** APT29 día 1 sin fondo, con seis lectores fijos. Se valida contra la [referencia congelada de la v4](https://github.com/javiersaguar/TFG-Ciberconciencia/blob/93de01cbbad1f95cb9efc17306d1438c31fa6d6a/infra/k8s/zenit/v4/referencia.json). Se esperan 196.081 entradas, 196.066 eventos normalizados, 2.123 alertas, 1.700 señales y cinco campañas. Son criterios de aceptación previos a E5.3d.
2. **Tres parejas.** APT29 completa mezclada con los 13 equipos de COMISET de la hora 06. Se usa el perfil `short` de la [prueba de la v4](https://github.com/javiersaguar/TFG-Ciberconciencia/blob/93de01cbbad1f95cb9efc17306d1438c31fa6d6a/docs/e5-v4.md). Tanto el control como las mezclas cubren el intervalo [600, 2700) a 2× con 1.050 s programados. Se conservan las ráfagas y la distribución desigual de los equipos. Cada pareja recibe el mismo calendario, contenido y reparto por partición.
3. **Orden alterno.** A significa fija y B significa automática. Para 6 y 24 particiones se ejecutan AB, BA, AB. Para 12 se invierte el orden. Cada ejecución estrena un espacio de nombres con su propio Redpanda, almacén y memoria. Las consultas de Flink se lanzan después del drenaje y quedan fuera de la latencia de aviso.
4. **Análisis.** Para cada medida se calcula KEDA menos fija dentro de cada pareja y después la mediana de las tres diferencias. Se conservan las tres parejas y los cambios del HPA. Un valor menor favorece a KEDA en tiempo y consumo. En eventos por segundo ocurre lo contrario. Si KEDA permanece en su mínimo, solo se podrá comparar ese régimen con seis lectores fijos.

La matriz completa suma 21 ejecuciones. Solo el envío ocupa **6 h 7 min 30 s**, más preparación, drenaje, correlación y auditoría. Es una ampliación reservada para hardware prestado.

### Condiciones de aceptación

- La versión del detector, los límites por lector, las imágenes auxiliares, los datos, el número de CPU disponibles, la memoria y el perfil energético deben mantenerse estables. El informe contrasta identificadores de imágenes, huella del manifiesto, CPU y memoria entre series. Anotar aparte el modelo de hardware, perfil energético y actividad de fondo del equipo prestado.
- El emisor debe confirmar y releer todos los mensajes y cumplir las tolerancias de P10 (p99 ≤ 250 ms y máximo ≤ 1 s). Se comprueba cada huella de partición, incluidas las vacías. La huella lógica de la mezcla queda fijada en el [comparador](../infra/k8s/e53/compare/results.py).
- Cada entrada produce un evento o un rechazo con motivo. La auditoría compara el multiconjunto de claves de eventos publicados con las filas guardadas y verifica los identificadores de alertas y señales. APT29 debe reproducir las huellas de referencia y las del control aislado, incluidas las campañas. El verificador original compara las tres reglas de secuencia por regla, equipo y segundo. Entre condiciones se exige además igualdad de los identificadores de alertas y señales de toda la mezcla. Una discrepancia invalida la comparación y se investiga antes de publicar cifras.
- El grupo debe empezar con reparto completo y la cola de entrada debe quedar vacía al cierre. Un reinicio observado durante la medición, una métrica de escalado inactiva o un envío fuera de tolerancia detienen la serie. Se conservan las pruebas locales del fallo. Repetir con identificador nuevo y consignar la incidencia. No elegir solo las parejas favorables.

### Lectura de las métricas

- **Espera de alerta** desde el envío del registro hasta la primera inserción de su alerta en ClickHouse, p50, p95 y p99 de APT29. La correlación de campañas es posterior.
- **Ritmo y drenaje.** Registros enviados divididos por los segundos desde el comienzo del envío hasta el último guardado o el fin del emisor, el que termine más tarde. El drenaje solo cuenta el tiempo adicional de guardado.
- **Reparto.** Se observan las colas cada cinco segundos aproximadamente. Se guardan el máximo conjunto, los máximos por partición y la mayor duración observada por encima de 2.000 posiciones en muestras consecutivas. Un pico aislado dura cero segundos según esta definición. La medición no detecta todos los picos entre muestras.
- **Coste.** CPU acumulada del nodo kind y segundos de lector en el intervalo de envío y drenaje. Se prorratea la CPU en los intervalos parciales y se usa el número de lectores listos al principio de cada intervalo. El pico de memoria incluye la caché y los extremos de muestreo. El nodo incluye almacén, bus, operador y otros servicios. El tiempo de lector no es ahorro de CPU.

## Cómo verificar lo guardado sin clúster

Desde la raíz, con Python 3.14 y PyYAML 6.0.3. La comparación funciona sin el disco externo ni los repositorios de datos. El [directorio de evidencias](../eval/resultados/e53d) contiene las series de cola y recursos, los informes de auditoría, el reparto inicial y la especificación del HPA. Se ha sustituido su UID efímero por un identificador local. El plan indica que el piloto se ejecutó con cambios locales sobre `f98c6b0`.

```bash
set -eo pipefail
d=infra/k8s/e53/compare
python3 "$d/results.py" eval/resultados/e53d | diff -u eval/resultados/e53d/comparison.json -
```

## Cómo preparar los despliegues sin ejecutar carga

El [generador](../infra/k8s/e53/compare/manifest.py) lee desde Git las plantillas y la auditoría de la revisión `93de01c`. Las combina en una carpeta temporal con el detector y la política de E5.3. No exige cambiar de rama ni editar otra copia de trabajo. El [emisor](../eval/load/emit.py) calcula el destino con CRC32 sobre la clave de equipo y el número de particiones comprobado en el broker. La configuración original de E5.2 sigue usando tres.

```bash
set -euo pipefail
rev=93de01cbbad1f95cb9efc17306d1438c31fa6d6a
git cat-file -e "$rev^{commit}" 2>/dev/null || git fetch origin "$rev"
bash infra/k8s/tools.sh
export PATH="$PWD/data/e5/bin:$PATH"
d=infra/k8s/e53/compare
python3 -m unittest discover -s "$d" -v
for n in 6 12 24; do
  python3 "$d/run.py" plan "plan-$n" --partitions "$n"
done
```

El modo `plan` solo renderiza los manifiestos y el orden de las parejas bajo `data/e53d/runs/`. Cada identificador se usa una sola vez. Las tres configuraciones se han generado y probado sin ejecutar la matriz.

## Cómo repetir el piloto de diez segundos por condición

Preparar la imagen del detector según [E5.3a y b](e5-3-keda.md) y las series `ready-a` según [E5.2](e5-2-ejecucion.md). La [imagen auxiliar](../infra/k8s/e53/compare/Dockerfile) añade el cliente de ClickHouse y las bibliotecas de lectura. El script monta en solo lectura el directorio indicado en `ZENIT_SERIES_DIR` y usa exclusivamente `kind-zenit-scale`. Si ya existe un clúster con ese nombre, se detiene antes de reutilizarlo.

```bash
set -euo pipefail
export ZENIT_SERIES_DIR=/mnt/d/TFG-datos/external/comiset/e52/ready-a
d=infra/k8s/e53/compare
bash "$d/build.sh"
python3 "$d/run.py" pilot piloto-local --partitions 6
python3 "$d/results.py" data/e53d/runs/piloto-local
```

El [controlador](../infra/k8s/e53/compare/run.py) conserva los manifiestos, los registros y el informe en la carpeta de la serie. La preparación del clúster, las imágenes y la auditoría requieren tiempo adicional a los 20 segundos de emisión. En el piloto de WSL se elevó temporalmente `fs.inotify.max_user_instances` de 128 a 256 por coexistir con otros dos clústeres. Se retiró exclusivamente `zenit-scale` y se verificó la restauración a 128. Los scripts no alteran los límites del sistema.

## Ejecución reservada para hardware prestado

Estos comandos **sí lanzan la carga larga**. Requieren Linux x86_64, el entorno anterior, CPU y memoria suficientes para seis lectores y los servicios auxiliares, y espacio para los volúmenes del bus y del almacén. En un equipo dedicado, mantener el mismo perfil de energía y evitar otras cargas. Ejecutar secuencialmente. El guion de construcción comprueba la huella del conector SQL de Flink. Si ya está disponible, se puede indicar el fichero con `ZENIT_KAFKA_JAR`.

```bash
set -euo pipefail
d=infra/k8s/e53/compare
bash "$d/build.sh" full
for n in 6 12 24; do
  python3 "$d/run.py" matrix "prestado-$n" --partitions "$n"
done
python3 "$d/results.py" data/e53d/runs/prestado-{6,12,24} > data/e53d/comparacion.json
```

Se han construido las imágenes y generado los doce ficheros SQL. Queda por verificar el recorrido largo que incluye Flink, la igualdad de las campañas y la respuesta a carga sostenida. No se ha reabierto la matriz de E5.2d.
