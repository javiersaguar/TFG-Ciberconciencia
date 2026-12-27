# E5.2c · Reproducción concurrente en Kubernetes

[Plan de E5.2](e5-2-generador-carga.md) · [Entradas y emisor](e5-2-ejecucion.md) · [Referencia E5.1](kubernetes.md) · [Lanzador](../infra/k8s/load.sh) · [Resultados reproducibles](../eval/resultados/e52c.json)

**Resultado del 27-12-2026.** APT29 reproduce las 742 alertas y cuatro campañas de D1 en ambas corridas a 2×. Las dos huellas SHA-256 coinciden con la [referencia](kubernetes.md#resultado-del-ensayo-local). El fondo muestreado aporta cero alertas y cero campañas. Esto describe esos tramos y esas reglas. No establece una tasa general de falsos positivos.

## Qué comprueba

Se ejecuta el motor v2 con APT29 día 1 en solitario y con registros reales de COMISET. El criterio es conservar las identidades de la captura, las 742 alertas y las cuatro campañas de D1. La comparación incluye la campaña P1 que se descartó en la revisión manual. Es una prueba de integración sobre datos de desarrollo. La eficacia y la capacidad sostenida son preguntas distintas.

| Escenario | Calendario antes de acelerar | Ritmo | Entradas |
|---|---|---:|---:|
| `pilot` | Segundos [600, 610) de la hora 06, con ambas fuentes | 1× | 14.165 |
| `control` | Segundos [600, 2700), APT29 completa | 2× | 196.081 |
| `mixed` | Mismo control y dos primeros segundos de cada uno de los 33 minutos que comienzan entre 600 y 2520 | 2× | 285.972 |

El fondo son 89.891 registros de las 13 series de COMISET REAL del 6 de julio de 2022 a las 06 UTC. Se toman tramos contiguos para que los picos de esos dos segundos sigan presentes. La selección sistemática por minuto introduce sesgo. Los huecos se mantienen y los documentos conservan su hora original. La mezcla de 1.050 segundos comprueba interferencias entre orígenes, orden y cierre. La hora íntegra a 1×, las repeticiones y los perfiles de más equipos quedan para E5.2d. [Fuentes, licencias y preparación](e5-2-ejecucion.md#e52a--de-los-documentos-a-las-series).

## Repetición desde la raíz del proyecto

Usar Ubuntu en WSL2 con Docker Linux, Python 3.14 y las [entradas de E5.1](kubernetes.md#preparar-las-entradas-en-una-copia-limpia). Si se parte de otra copia, definir `ZENIT_INPUTS` como en esa guía. Para preparar los binarios e imágenes locales basta con los dos primeros comandos. Si ya están preparados se pueden omitir. El clúster de E5.1 puede seguir en marcha.

```bash
set -euo pipefail
bash infra/k8s/tools.sh
bash infra/k8s/lab.sh build
```

Completar [E5.2a y E5.2b](e5-2-ejecucion.md#ejecución-desde-la-raíz-del-repositorio) hasta comprobar las dos preparaciones. Se usa `/mnt/d/TFG-datos/external/comiset/e52/ready-a/manifest.json`. Mantener el disco montado durante la reproducción.

```bash
set -euo pipefail
export PATH="$PWD/data/e5/bin:$PWD/data/e52/venv/bin:$PATH"
python -m unittest eval.load.test_load infra.k8s.test_load
helm lint --strict infra/k8s/zenit
helm lint --strict infra/k8s/zenit -f infra/k8s/values-load.yaml
bash infra/k8s/load.sh up
bash infra/k8s/load.sh suite serie01
bash infra/k8s/load.sh status
```

Cada serie necesita un identificador nuevo. `suite` ejecuta piloto, control y mezcla en ese orden y compara el resumen con el JSON de referencia mediante `cmp`. Para ejecutar las etapas por separado, elegir otros identificadores. El último argumento de control y mezcla identifica el piloto que dimensiona sus volúmenes.

```bash
bash infra/k8s/load.sh run pilot p02
bash infra/k8s/load.sh run control c02 p02
bash infra/k8s/load.sh run mixed m02 p02
python3 infra/k8s/summary.py data/e52c/{p02,c02,m02} > data/e52c/serie02.json
cmp data/e52c/serie02.json eval/resultados/e52c.json
```

Al terminar la inspección, `bash infra/k8s/load.sh down` retira el nodo privado con sus volúmenes y conserva los informes en `data/e52c/`. El lanzador comprueba el identificador de Docker y el UID de `kube-system`. Cada corrida usa una carpeta y un espacio de nombres nuevos. Si falla, conservar las evidencias y repetir desde un nombre nuevo. No reanudar sobre particiones ya escritas.

## Cómo se delimita el lote

- El [perfil de carga](../infra/k8s/values-load.yaml) levanta Redpanda, ClickHouse y los dos servicios de Flink en `kind-zenit-load`. La carpeta de ventanas se monta en solo lectura en el nodo y únicamente en el contenedor emisor. El perfil por lotes de E5.1 sigue siendo el predeterminado. El perfil de carga omite API, portal, Neo4j y Dagster. Así se evita introducir la mezcla en la importación de cuatro campañas de E5.1.
- La preparación crea el esquema y nueve topics vacíos. La retención temporal está deshabilitada (`retention.ms=-1`) para conservar registros históricos hasta retirar el laboratorio. El [emisor](../infra/k8s/zenit/load/sender.py) espera asignaciones explícitas del normalizador, seis procesos de Sigma con 2.093 reglas cada uno y los escritores de eventos y alertas. También espera al observador y valida el broker. El escritor de campañas se inicia tras los SQL.
- [Los consumidores](../infra/k8s/zenit/load/worker.py) confirman posiciones después de insertar o de recibir todas las confirmaciones de publicación del lote. Cada etapa espera las marcas de cierre de todos sus productores y entonces fija el extremo de cada partición. Exige continuidad desde cero, incluye particiones vacías y cierra al alcanzar todos los extremos. Un sondeo vacío permite comprobar las barreras. Los silencios del calendario pueden durar más de diez segundos.
- El origen explícito y el conjunto deben concordar. COMISET pasa por su [adaptador](../pipeline/normalize/comiset.py). APT29 conserva el normalizador Windows y la serialización anterior porque el detector calcula la identidad a partir de esos bytes. La trazabilidad viaja en las cabeceras `dataset_id`, `line_no` y `source`.
- El [auditor](../infra/k8s/zenit/load/audit.py) contrasta la relectura independiente de la entrada, los offsets por grupo y los rechazos con su motivo. Por conjunto compara cardinalidad y suma modular de SHA-256 de ordinales o claves, acumulable entre particiones. Comprueba las identidades que llegaron a los detectores y escritores y las guardadas antes y después de `FINAL`, con unicidad exacta. La suma es una comprobación de integridad probabilística. Las dos huellas de D1 se calculan aparte sobre las listas ordenadas de APT29. Los hallazgos del fondo se contabilizan por separado.
- Tras el drenaje, [el lanzador](../infra/k8s/load-run.sh) ejecuta en serie los seis SQL acotados de Flink y exige confirmación de cada sentencia. El piloto corto termina sin correlación. Cada SQL tiene un límite de cinco minutos. El ensayo concurrente dispone de 30 minutos y de hasta 20 minutos de drenaje tras completar el trabajo emisor. El observador mide cada cinco segundos y comprueba la cola final vacía. Se aplica el criterio de [P10](f7-p10-metodo.md) por partición, con cuatro extremos crecientes separados por un minuto y sin ceros en las 37 muestras.

## Espacio y evidencias

El piloto usa 6 GiB para Redpanda y 5 GiB para ClickHouse. [El cálculo](../infra/k8s/size.py) toma el máximo de los tres valores de `du -sk` (antes, al drenar y al terminar), resta la medida inicial y redondea hacia arriba los bytes por entrada. Cada volumen posterior solicita 2 GiB de base más el doble del crecimiento estimado redondeado a GiB completos. Se usan 196.081 entradas para control y una cota conservadora de 400.000 para mezcla. El nodo local comparte disco. Las solicitudes de los volúmenes no garantizan una cuota física. Se comprueba la disponibilidad inicial de ambas reservas más 10 GiB y se vigila ese margen durante la emisión y drenaje.

Cada directorio en `data/e52c/` guarda `report.json`, muestras de offsets, logs de emisión y auditoría, lecturas de disco, tamaños y, cuando procede, duración y salida por SQL. El resumen versionado omite medidas variables de máquina, tiempos y documentos originales. El manifiesto de entrada debe ser el mismo para las tres corridas. Se comprueban las huellas lógicas del calendario y de las particiones en cada repetición.

## Registro de ejecución del 27 de diciembre de 2026

El primer piloto confirmó las 14.165 entradas y la huella de E5.2b. Al repetirlo con el observador activo se obtuvo la misma huella y un retraso p99 de 33,62 ms. El crecimiento medido fue de 7.112 bytes por entrada en Redpanda y 1.818 en ClickHouse. El control pide 5 y 3 GiB, respectivamente. La mezcla pide 8 y 4 GiB. Las reservas se calcularon para estas pruebas cortas y habrá que volver a estimarlas para una hora completa.

**Intento descartado a 6×.** El primer control emitió las 196.081 entradas en 350,09 s. El retraso p99 de 469,6264 ms superó el límite de 250 ms, aunque el máximo de 500,173 ms quedó por debajo de un segundo. La auditoría rechazó el intento. Se observaron 194.829 eventos únicos, 742 alertas únicas y cuatro campañas. Esos recuentos se conservan para diagnóstico. Se eligió repetir ambos escenarios a 2× con los mismos límites de emisión.

El muestreo es cada cinco segundos y el informe exige un intervalo máximo de 7,5 s para evitar interpretar un hueco largo como una sucesión de muestras regulares. El drenaje observado va desde la primera muestra tras confirmar todos los envíos hasta la marca de cierre del último lector. Tiene la resolución del muestreo e incluye la espera de barreras. Los tiempos SQL se miden desde el cliente, una vez comprobado el cierre de los lectores.

### Corridas a 2×

| Medida | APT29 sola | APT29 con fondo |
|---|---:|---:|
| Entradas confirmadas y releídas | 196.081 | 285.972 |
| Retraso de envío p99 | 103,75 ms | 38,63 ms |
| Retraso de envío máximo | 183,37 ms | 120,49 ms |
| Pico observado de pendientes en Sigma, suma simultánea de las seis particiones | 38.134 | 33.516 |
| Silencio final observado antes del cierre | 60,00 s | 55,00 s |
| Drenaje observado al acabar la emisión | 5,00 s | 5,00 s |
| Cola final | 0 | 0 |
| Seis SQL de Flink después del drenaje | 144,411 s | 113,202 s |

El calendario incluye un tramo sin eventos al final, durante el que los detectores pueden seguir procesando. Por eso el drenaje de unos cinco segundos después de la emisión solo describe el final de este calendario. Las 215 muestras de cada corrida no registraron ventanas de crecimiento sostenido de tres minutos. Las diferencias de p99 y cola entre estas dos ejecuciones aisladas no permiten atribuir al fondo una mejora de rendimiento.

En COMISET se almacenaron 89.862 eventos de 13 equipos. Se conservaron en la cola de rechazos 29 registros de Sysmon sin mapeador, repartidos entre los tipos 17 (6), 22 (3) y 26 (20). En APT29 se almacenaron 194.829 eventos y se rechazaron 1.252 por 137 combinaciones de canal y tipo. El JSON conserva el recuento por motivo. Ningún rechazo se cuenta como detección.

El total de la mezcla se descompone en 284.691 eventos únicos y 1.281 rechazos. Los recuentos e identificadores por origen coinciden antes y después de `FINAL` en eventos, alertas y campañas. Los seis detectores cerraron sus particiones con cero errores de evaluación. El informe de E5.1 se volvió a obtener en modo lectura y coincidió byte a byte con el previo. La plantilla predeterminada de Helm coincidió con la de `1510e49` tras sustituir el valor aleatorio de la contraseña en ambas salidas. Se ejecutaron 21 pruebas locales y los dos perfiles superaron `helm lint --strict`.
