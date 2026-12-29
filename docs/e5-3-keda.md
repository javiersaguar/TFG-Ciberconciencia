# E5.3a y E5.3b · Particiones y cola del detector v4

**28 de diciembre de 2026 · Comprobación funcional en Kubernetes.** ¿Se puede repartir la entrada de Windows entre varios lectores de Zenit y observar desde KEDA cuánto trabajo queda pendiente?

La [matriz de E5.2d](e5-2d-resultados.md) mostró que Sigma acumulaba cola a 1×. Aquella medición corresponde a la v2. Aquí se prepara un experimento separado con el servicio de Windows de la v4. Cambian el motor, la entrada y la unidad de trabajo. Para atribuir una mejora al escalado habrá que comparar **la misma v4** con réplicas fijas y con KEDA.

## Qué se comprobó

| Ejecución | Particiones de entrada y memoria | Lectores y reparto | Posición confirmada por partición | Eventos únicos | Rechazos |
|---|---:|---|---:|---:|---:|
| E5.3a fija | 3 | 2 lectores, con 2 y 1 particiones | 16 | 48 | 0 |
| E5.3b con KEDA | 6 | 1 lector con las 6 particiones | 8 | 48 | 0 |

El grupo quedó estable en ambos casos. Cada partición tuvo exactamente un propietario. Las salidas confirmadas coincidieron evento por evento con los envíos, sin pérdidas ni duplicados. Los dos perfiles usan la misma imagen. Los [resultados compactos](../eval/resultados/e53.json) incluyen las cuatro huellas SHA-256 de los manifiestos.

KEDA publicó la métrica externa `s0-kafka-raw-host-windows` con **48 pendientes antes de consumir y 0 al terminar**. Creó el controlador horizontal de réplicas (HPA) sobre `StatefulSet/servicio`, con mínimo 1, máximo 6 y objetivo medio 100. El objetivo se eligió por encima del lote para comprobar la lectura sin provocar un cambio de réplicas. El ensayo posterior de [E5.3c](e5-3c-politica.md) verificó la subida y la bajada de réplicas. La capacidad y la latencia quedan para E5.3d. Los perfiles de 12 y 24 particiones solo se validaron con Helm y el generador local.

## E5.3a · Cómo se reparte el trabajo

- [Plantillas Helm](../infra/k8s/e53/chart) independientes de E5.1 y E5.2. Un Redpanda efímero por espacio de nombres, con creación automática de temas desactivada. Un trabajo crea la entrada y llama al código de producción de la v4 para preparar sus salidas y su memoria.
- La clave de entrada es el equipo. Se comprueba que `raw.host.windows` y `det.memory.v4` tengan el mismo número de particiones antes de arrancar cada lector. El motor guarda la memoria en la partición de origen. Se crea un entorno vacío para cambiar el número de particiones, evitando reasignar claves con estado previo.
- El nombre estable de cada pod identifica a su productor transaccional. La comprobación espera al grupo `zenit-v4` en estado estable y valida el reparto. Durante el arranque puede faltar el coordinador. Tras observar ese caso en el primer intento, se añadieron reintentos acotados solo para errores transitorios de coordinación.
- El [control de la prueba](../infra/k8s/e53/chart/control.py) envía 48 registros ficticios de Windows Security 4656, distribuidos uniformemente por CRC32. Compara los offsets confirmados, comprueba la única partición de `dlq.v4` y lee las seis de `norm.events.v4` con `read_committed`. Compara las multiplicidades de cada par (equipo, número de registro). Este lote comprueba el transporte y la normalización. La conservación de alertas, campañas y estado durante un cambio de lectores requiere otro ensayo.

| Parámetro del [perfil](../infra/k8s/e53/chart/values.yaml) | Valores |
|---|---|
| `partitions` | 3, 6, 12 o 24. Solo entrada y memoria |
| `replicas` | Fijas entre 1 y las particiones, o mínimo de KEDA estrictamente inferior al máximo. En E5.3c se permite fijar un máximo inferior a las particiones |
| `resources.requests` / `limits` | Por lector. CPU entera entre comillas o en milinúcleos, memoria en Mi o Gi. Cada petición debe caber en su límite |
| Predeterminado | 200m y 256Mi solicitados, límite de 2 CPU y 2Gi |
| [Perfil de dos lectores](../infra/k8s/e53/small.yaml) | 250m y 192Mi solicitados, límite de 1 CPU y 1Gi por lector |

## E5.3b · Qué mide KEDA

KEDA se habilita expresamente. El [ScaledObject](../infra/k8s/e53/chart/templates/detector.yaml) observa el grupo `zenit-v4` en **la entrada** `raw.host.windows`. La distancia entre el final del tema y las posiciones confirmadas mide registros pendientes. Por sí sola no indica segundos de retraso. El broker anuncia el nombre DNS completo de su servicio para que el operador pueda resolverlo desde otro espacio de nombres.

Se configura `offsetResetPolicy=earliest` para observar la precarga antes del primer commit, `allowIdleConsumers=false` y un máximo que por defecto coincide con las particiones. Con KEDA se omite `spec.replicas` en el StatefulSet para dejar el control al HPA. El intervalo de consulta de KEDA es 5 s. La frecuencia de actuación del HPA se gobierna por separado. Véanse el [escalador Kafka](https://keda.sh/docs/2.18/scalers/apache-kafka/) y la [especificación de ScaledObject](https://keda.sh/docs/2.18/reference/scaledobject-spec/).

Solo en la prueba corta con KEDA, un contenedor de inicio espera a que la API de métricas externas devuelva 48. Tras abrir la barrera se verifica la salida y se espera el valor 0. Un error de la API o una respuesta vacía hacen fallar la comprobación.

## Reproducción desde la raíz del repositorio

Linux x86_64 o WSL2. Se necesitan Bash, Git, curl, tar, Python 3.14 con PyYAML 6.0.3 y, para el ensayo en vivo, Docker con soporte de `docker image save --platform linux/amd64`, acceso a los registros de imágenes y espacio para un clúster kind. Desde un entorno virtual limpio se puede instalar PyYAML con `python3 -m pip install PyYAML==6.0.3`.

### 1. Comprobaciones sin clúster

```bash
bash infra/k8s/tools.sh
export PATH="$PWD/data/e5/bin:$PATH"
python3 -m unittest -v infra.k8s.e53.test_scale
helm lint infra/k8s/e53/chart -n e53-test --strict
helm lint infra/k8s/e53/chart -n e53-test --strict -f infra/k8s/e53/small.yaml --set replicas=2,smoke=true
helm lint infra/k8s/e53/chart -n e53-test --strict --set keda.enabled=true,smoke=true,partitions=6
```

Las ocho pruebas comprueban perfiles válidos e inválidos, recursos, destino de KEDA, claves, reparto, lectura de métricas, memoria y coincidencia de las huellas de los manifiestos. No reproducen la ejecución de Kubernetes. Las herramientas de [tools.sh](../infra/k8s/tools.sh) quedan en el repositorio local con sus huellas verificadas.

### 2. Construir la imagen aislada

La rama de E5.2d y el servicio de la v4 tienen historias distintas. [build.sh](../infra/k8s/e53/build.sh) exporta con `git archive` exclusivamente `detection` y `pipeline` de [f48c890](https://github.com/javiersaguar/TFG-Ciberconciencia/commit/f48c890329c3922fdaf76353946c1f10b785d9fc). No hace checkout ni incorpora cambios de otros directorios de trabajo. La revisión debe estar disponible en el clon.

```bash
set -euo pipefail
rev=f48c890329c3922fdaf76353946c1f10b785d9fc
git cat-file -e "$rev^{commit}" 2>/dev/null || git fetch origin "$rev"
if [ ! -d data/sigma-7e5653f ]; then
  mkdir -p data/sigma-7e5653f
  curl -fsSL https://github.com/SigmaHQ/sigma/archive/7e5653f48a85fd2e12f79f2ead7451776e49dce0.tar.gz |
    tar -xz --strip-components=1 -C data/sigma-7e5653f
fi
bash infra/k8s/e53/build.sh
```

Si ya existe una copia local de esa revisión de Sigma, se puede indicar su carpeta con `ZENIT_SIGMA` al ejecutar el script. Se verifica la huella conjunta de las rutas y contenidos de las reglas y se exige que el motor cargue 2.871 reglas. La [imagen](../infra/k8s/e53/Dockerfile) fija Python 3.14.4 por digest y las [versiones de sus dependencias](../infra/k8s/e53/requirements.txt).

### 3. Repetir solo las dos comprobaciones cortas

```bash
bash infra/k8s/e53/smoke.sh
```

El [guion](../infra/k8s/e53/smoke.sh) agrupa los pasos ejecutados durante la validación. Crea `zenit-scale`, ejecuta el perfil fijo, instala KEDA, prueba la métrica, compara el informe con la referencia y elimina el clúster al salir tras un arranque correcto. Cada repetición reserva una carpeta nueva `data/e53/series-*`. Conserva los YAML, las huellas, la identidad de la imagen, el reparto, las posiciones, las lecturas y el HPA. Para comprobar un informe guardado basta con ejecutar `python3 infra/k8s/e53/report.py RUTA_DE_LA_SERIE` y comparar con `eval/resultados/e53.json`. Los identificadores efímeros y las marcas de tiempo quedan fuera de la comparación.

El [laboratorio](../infra/k8s/e53/lab.sh) usa kind 0.30.0, Kubernetes y kubectl 1.34.0, Helm 3.19.0, Redpanda 25.2.1 y KEDA 2.18.3. Verifica las imágenes auxiliares y el paquete de KEDA mediante SHA-256. Usa su propio kubeconfig, valida el identificador del contenedor y el UID de `kube-system` y rechaza reutilizar un clúster existente. El almacenamiento de Redpanda es `emptyDir`. Los datos del bus desaparecen al retirar el laboratorio.

Para inspección manual, en lugar del guion anterior, estos comandos dejan el bus vacío y el lector activo hasta ejecutar `down`. Cada identificador debe ser nuevo.

```bash
lab=infra/k8s/e53/lab.sh
bash "$lab" up
bash "$lab" operator
bash "$lab" start keda manual1 6 1
bash "$lab" lag manual1
bash "$lab" down
```

En WSL, con otros dos clústeres activos, se agotaron las instancias de inotify. Durante la comprobación se elevó temporalmente `fs.inotify.max_user_instances` de 128 a 512. Tras eliminar exclusivamente `zenit-scale` se verificó la restauración a 128. Los scripts no alteran parámetros del sistema. Si ocurre en otro equipo, comprobar `sysctl fs.inotify.max_user_instances` y los registros de kind antes de repetir en un entorno con margen.

## Continuación

1. **[E5.3c](e5-3c-politica.md).** Se fijó un perfil candidato y se comprobó la continuidad de seis secuencias al aumentar y reducir los lectores con el mínimo reducido. El comando para repetir solo ese ciclo es `bash infra/k8s/e53/smoke.sh cycle`.
2. **[E5.3d](e5-3d-comparacion.md).** El piloto de diez segundos por condición ya verifica el recorrido hasta ClickHouse. Queda comparar con hardware prestado la v4 fija y automática con la misma mezcla, semilla, recursos y particiones (6, 12 y 24), incluyendo una distribución desigual por equipo. Establecer primero las huellas de APT29 sola en esa misma v4. Medir pendientes por partición, latencia, recuperación, recursos y réplicas. Exigir las mismas alertas y campañas de referencia, sin pérdidas ni duplicados y con cola final vacía.
3. Reservar la rampa, el pico, la hora sostenida y los fallos para E5.4. No reabrir la [serie d02](e5-2-resumen.md) para validar la integración.
