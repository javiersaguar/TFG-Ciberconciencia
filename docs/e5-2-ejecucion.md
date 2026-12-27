# E5.2a y E5.2b · Preparar y emitir tráfico de prueba

[Plan y criterios](e5-2-generador-carga.md) · [Laboratorio E5.1](kubernetes.md) · [Método de P10](f7-p10-metodo.md) · [Código](../eval/load)

El objetivo es convertir dos horas de COMISET REAL en un flujo reproducible y superponer el día 1 de APT29 sin cambiar sus evidencias. La salida de esta fase termina en Redpanda. La [integración en Kubernetes de E5.2c](e5-2c-kubernetes.md) comprueba la integridad del control con fondo muestreado. La medida de capacidad con las horas completas queda para E5.2d.

## Entradas y aislamiento

- Ubuntu x86-64 sobre WSL2, AVX2, g++ con C++17 y Python 3.14. El prefiltro nativo se compila en una carpeta temporal. El piloto necesita Docker para Linux y un puerto local libre, el 39152.
- Disco externo montado en `/mnt/d`, con las entradas del [catálogo](datos-en-disco.md). Se comprueba el montaje y el espacio disponible. El extractor exige al menos 20 GiB libres y cada preparación 12 GiB antes de empezar. El volumen normal de trabajo es mucho menor porque los fragmentos se comprimen en flujo.
- El ZIP original `Comiset23_Real_Environment_Dataset.zip` y `real-completo/MANIFEST.json` deben estar en `/mnt/d/TFG-datos/external/comiset/`. El manifiesto de [E0.4](../detection/evaluation/fa_comiset_completo.py) se utiliza para las cuentas de control. Sus registros filtrados omiten la mayoría de los accesos entre procesos.
- El ZIP de APT29 día 1 ya preparado por E5.1 en `data/e5/apt29.zip`. También se admite el original con `--apt29 RUTA` al preparar cada copia. [Instrucciones para obtenerlo](kubernetes.md#preparar-las-entradas-en-una-copia-limpia).
- Los directorios de trabajo son nuevos y están bajo `/mnt/d/TFG-datos/external/comiset/e52/`. Los nombres de los ficheros usan seudónimos. Los fragmentos conservan documentos originales y deben permanecer en el disco externo. Los informes locales van a `data/e52/`, fuera de Git.

## Ejecución desde la raíz del repositorio

Usar nombres nuevos para otra tanda. Estos ejemplos no sobrescriben una extracción, preparación o informe previo. No es necesario levantar Kubernetes, ejecutar otro Compose ni instalar paquetes en el entorno de la aplicación.

```bash
set -euo pipefail
python3 -m venv data/e52/venv
source data/e52/venv/bin/activate
python -m pip install --only-binary=:all: -r eval/load/requirements.txt
python -m unittest eval.load.test_load

# Una sola lectura de la carga útil del ZIP original
python -m eval.load.extract source-v1

# Dos ordenaciones independientes a partir de los mismos fragmentos verificados
python -m eval.load.prepare source-v1 ready-a --workers 2
python -m eval.load.prepare source-v1 ready-b --workers 2
python -m eval.load.check ready-a ready-b data/e52/check
cmp data/e52/check/summary.json eval/resultados/e52.json

# Diez segundos reales a partir del minuto 10 de la hora 06
bash eval/load/pilot.sh ready-a data/e52/pilot.json

# Diez segundos que incluyen el pico de COMISET, sin el control de APT29
bash eval/load/pilot.sh ready-a data/e52/peak.json background 490
```

La primera lectura es el paso más costoso. Se imprimen periódicamente bytes descomprimidos, líneas recorridas y registros seleccionados. Si se corta, la carpeta queda sin `extraction.json` y no se puede utilizar como origen. Para una máquina con poca memoria, usar `--workers 1`. Cada proceso ordena un equipo y una hora en memoria. Una extracción ya validada se puede reutilizar en todas las preparaciones.

Para experimentar con el calendario sin abrir conexiones ni esperar una hora se pueden ejecutar las siguientes órdenes.

```bash
python -m eval.load.run ready-a data/e52/solo.json --mode control
python -m eval.load.run ready-a data/e52/fondo.json --mode background --hour 7
python -m eval.load.run ready-a data/e52/mezcla.json --hour 6 --speed 2
python -m eval.load.run ready-a data/e52/replicas.json --hosts 50 --seed 5202 --start 600 --seconds 10
```

## E5.2a · De los documentos a las series

1. [El extractor](../eval/load/extract.py) recorre el miembro DEFLATE del ZIP64 con ISA-L. Comprueba SHA-256 del archivo, CRC y longitud del miembro, total de líneas y huella del manifiesto. El [prefiltro AVX2](../eval/load/scan.cpp) localiza fechas candidatas. La condición definitiva consulta `_source.event_original_time` y el seudónimo de equipo según E0.4, conservando el ordinal global desde 1. Solo se persisten las series de ajuste del 06-07-2022, horas 06 y 07. Se excluyen el equipo apartado y la parte de comprobación.
2. [La preparación](../eval/load/prepare.py) valida UTC, equipo, tipo, canal, número de registro y recuentos anteriores al filtrado. Contrasta también cuántas líneas habría conservado el filtro de E0.4. Dentro de cada serie, si se repite `_id` o la clave de almacenamiento, solo se admite la copia idéntica en bytes, sin contar el fin de línea. Se conserva el primer ordinal. Una colisión distinta interrumpe la preparación e identifica las líneas afectadas.
3. Los ficheros `.zst` ordenados llevan tiempo relativo en microsegundos, ordinal y documento, separados por tabuladores. Cada minuto ocupado inicia un marco independiente para poder saltar directamente a un tramo. `manifest.json` registra los recuentos, descartes, duplicados, retrocesos de reloj, serie por segundo, posiciones de los marcos, revisión de código y huellas físicas y lógicas.
4. El control de APT29 conserva el documento de cada línea, `dataset_id=SDWIN-200501225525` y `line_no`. Su reloj usa [event_time](../pipeline/normalize/ocsf_common.py), igual que P10. El primer registro se programa a los 600 segundos. El calendario se desplaza, mientras la hora original sigue en la evidencia y en el mensaje.

Fuente de fondo [COMISET REAL](https://zenodo.org/records/15375146), licencia [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Se han seleccionado ventanas, ordenado eventos y preparado réplicas para carga. El control procede de [OTRF Security-Datasets](https://github.com/OTRF/Security-Datasets/tree/d9d40ef123d2c87d5d3df28c96bcab4f0faccc87/datasets/compound/apt29/day1).

## E5.2b · Del calendario a Redpanda

[La mezcla](../eval/load/timeline.py) avanza con un elemento de cada serie, en orden de plazo, identificador de conjunto y ordinal. Los intervalos son semiabiertos. Se conservan las pausas iniciales, intermedias y finales. La ventana predeterminada dura 3.600 segundos. `--start` y `--seconds` recortan el calendario antes de aplicar la velocidad.

Los primeros 13 equipos pertenecen a COMISET. Para llegar a 50 se añaden dos grupos de 13 y un subconjunto de 11. Se ordenan los seudónimos por SHA-256 de `semilla/réplica/seudónimo` y se toman los necesarios. Cada grupo adicional obtiene un desfase circular de 1 a 59 segundos a partir de los primeros ocho bytes de SHA-256 de `semilla/réplica/shift`, interpretados en orden de red, módulo 59 más uno. Dentro del grupo se conserva la posición relativa de los equipos, salvo el cruce del límite de hora. El cuerpo mantiene sus tiempos internos. Se renombran equipos, referencias textuales a nombres completos e identificadores de copia. El conjunto incluye hora y réplica para separar claves de almacenamiento. APT29 se incluye una sola vez.

[El emisor](../eval/load/emit.py) usa una cola de lectura anticipada de ocho lotes acotados. Calcula cada plazo desde un origen monotónico común, incluso cuando el productor requiere reintentos. El reloj virtual mide identidades y plazos teóricos. La duración virtual y las velocidades 2× o 4× en ese modo no acreditan capacidad de procesamiento.

[El piloto](../eval/load/pilot.sh) crea un Redpanda efímero publicado solo en `127.0.0.1:39152` y lo retira al terminar. La imagen se fija por digest. Se utiliza un topic nuevo bajo `raw.e52.`, con tres particiones por CRC32 de la clave del equipo, sin tocar el bus de E5.1. La lectura posterior verifica continuidad, offsets y huella por partición de clave, documento, tiempo y cabeceras. Esta auditoría se ejecuta después de medir.

Los informes distinguen el retraso de envío de la latencia de confirmación de Kafka. Los percentiles interpolan linealmente los tiempos redondeados hacia arriba al microsegundo. Se conservan también el máximo, las esperas por cola local llena y la cantidad de mensajes confirmados. Se aplican al **emisor** los límites de P10, p99 hasta 250 ms y máximo hasta 1 s. Un incumplimiento devuelve un código de error y conserva el informe como `invalid_timing`. Si falla la entrega o la comprobación, el resultado se marca como fallido.

## Cómo contrastar una repetición

[La verificación](../eval/load/check.py) compara los metadatos de ambas preparaciones, comprueba los ficheros y repite el calendario mixto de la hora 06 a 1× y 2×. La huella incluye los tiempos relativos previos a aplicar la velocidad y la identidad y el contenido de cada evento. Los dos calendarios deben producir la misma huella y durar respectivamente 3.600 y 1.800 segundos virtuales. Se comprueba también la hora 07, el control aislado y la repetición con 50 equipos. Los tiempos de máquina y los metadatos de Git se mantienen fuera de las huellas lógicas.

## Resultados del 27-12-2026

El barrido tomó 1.642,1 segundos. Se validaron 202.304.794 líneas, 934.500.576.290 bytes descomprimidos y el SHA-256 del archivo original, `a4d501ce32857c1fb708725091f4d31c27ceafa520489dd3bbdd699321d629c6`. Coincidieron con E0.4 todos los recuentos por equipo y tipo de evento. Las dos ventanas no contienen copias exactas ni colisiones de identidad detectadas, aunque el censo global incluye 226 duplicados.

| Hora UTC del 06-07-2022 | Registros | Sysmon 10 | Pasarían E0.4 | Retrocesos por equipo, sumados | Pico de un segundo |
|---|---:|---:|---:|---:|---:|
| 06 | 5.255.470 | 5.212.528 | 68.107 | 522.318 | 6.068 a las 06:08:13 |
| 07 | 4.292.571 | 4.269.442 | 43.566 | 625.934 | 5.011 a las 07:11:50 |

Se obtuvieron dos preparaciones con el mismo contenido en las 26 series y el control. Se publican solo los [agregados y las huellas lógicas](../eval/resultados/e52.json). Los calendarios mixtos completos sumaron 5.451.551 eventos para la hora 06 y 4.488.652 para la hora 07. La primera hora conservó idéntica huella a doble velocidad. Con 50 equipos y semilla 5202 se generaron 60.200 eventos en el tramo virtual de diez segundos desde el minuto 10. Las dos preparaciones dieron la misma secuencia.

Los dos pilotos usaron brokers recién creados y se ejecutaron mientras se preparaba la segunda copia. Son comprobaciones del emisor y del transporte, con una única repetición por tramo.

| Tramo real a 1× | Confirmados y releídos | Retraso p99 | Retraso máximo | Confirmación p99 |
|---|---:|---:|---:|---:|
| 06:10:00 a 06:10:10, COMISET y APT29 | 14.165 | 2,05 ms | 2,87 ms | 745,92 ms |
| 06:08:10 a 06:08:20, pico de COMISET | 16.571 | 4,47 ms | 5,62 ms | 585,38 ms |

El primer tramo incluyó 14.058 registros de fondo y los 107 primeros de APT29. En ambos pilotos se recuperaron todos los mensajes en las tres particiones, sin esperas por cola local llena ni diferencias de contenido. Las confirmaciones fueron más lentas que el despacho. Antes de medir latencia de detección conviene aislar el arranque en frío del broker y medir también con el servicio ya estabilizado. Estas pruebas no establecen que los detectores sostengan esas tasas.

Para comparar el contenido recibido con el calendario calculado, ejecutar después de los dos pilotos lo siguiente. El tramo del pico se vuelve a calcular a velocidad virtual 4×.

```bash
python -m eval.load.run ready-b data/e52/peak-virtual.json --mode background --start 490 --seconds 10 --speed 4
python - <<'PY'
from pathlib import Path
import json
root = Path("data/e52")
for physical, virtual in [("pilot", "check/pilot"), ("peak", "peak-virtual")]:
    a, b = [json.loads((root / (name + ".json")).read_text()) for name in (physical, virtual)]
    assert a["timing_valid"] and a["readback"]["records"] == b["sends"] == a["ack"]["count"]
    assert a["logical_sha256"] == b["logical_sha256"]
    print(physical, a["sends"], "mensajes verificados")
PY
```
