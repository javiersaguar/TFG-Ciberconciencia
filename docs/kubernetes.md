# E5.1 · Zenit en Kubernetes

[Plan de extras](plan-extras.md#e5--kubernetes-y-organizaciones-grandes) · [Chart de Helm](../infra/k8s/zenit) · [Lanzador](../infra/k8s/lab.sh) · [Referencia D1](demo/d1.md)

## Pregunta y criterio de aceptación

¿Se conserva el resultado del motor v2 al trasladar el ensayo D1 a Kubernetes? Se usa el día 1 de APT29, un lote de desarrollo ya conocido. El criterio principal es la igualdad de los identificadores de alerta y de las campañas completas con las referencias del TFG. Se exige además que los consumidores hayan llegado al final y que el portal sirva las prioridades y las rutas.

- [P10](../eval/resultados/p10.json) proporciona la huella de los identificadores ordenados de alerta en `inputs["1"].alert_hash`.
- [D1](../demo/report.py) define los recuentos, los cuatro identificadores de campaña y su proyección a JSON. Para reproducir la huella de campañas a partir de una sesión validada, aplicar `hashlib.sha256(json.dumps(json.load(open("campaigns.json")), sort_keys=True).encode()).hexdigest()` en Python con `json` y `hashlib`. Incluye equipos, etapas, tiempos, confianza e identificadores de evidencia. Se excluyen los tiempos de ingestión.
- [La comprobación](../infra/k8s/zenit/tasks/verify.py) compara el inicio y final de cada partición con los desplazamientos confirmados por el normalizador, los seis detectores y los tres procesos de escritura. Las colas de descartes se conservan para auditoría. Flink usa lecturas acotadas y síncronas, por lo que su finalización se comprueba por sentencia y por sus resultados.

## Reproducir en Linux x86-64 o Ubuntu en WSL2

Usar Bash, Git, curl, tar, utilidades GNU y Docker para Linux con `docker image save --platform`. El ensayo usa Docker Engine 29.6.2. El [instalador local](../infra/k8s/tools.sh) verifica SHA-256 de [kind 0.30.0](https://github.com/kubernetes-sigs/kind/releases/tag/v0.30.0), kubectl 1.34.0 y [Helm 3.19.0](https://helm.sh/docs/intro/install/). Consultar la [guía de kind en WSL2](https://kind.sigs.k8s.io/docs/user/using-wsl2/) si Docker no responde desde Linux.

Desde la raíz de la copia que contiene el chart, si los datos de D1 ya existen en el repositorio principal, basta con lo siguiente.

```bash
export ZENIT_INPUTS="$HOME/proyectos/tfg-ciberconciencia"
bash infra/k8s/lab.sh run
bash infra/k8s/lab.sh portal
```

Abrir [Zenit](http://127.0.0.1:18080/) o [el estado de la API](http://127.0.0.1:18080/api/health). Ctrl+C cierra el túnel. Los servicios siguen en Kubernetes. Si los datos están en la propia copia se puede omitir la variable.

### Preparar las entradas en una copia limpia

Solo se necesita el ZIP de APT29 día 1, Git con la revisión de Sigma y el conector de Flink. El siguiente ejemplo usa una carpeta nueva y no cambia los repositorios de datos existentes.

```bash
set -euo pipefail
export ZENIT_INPUTS="$(mktemp -d)"
(
  cd "$ZENIT_INPUTS"
  base=datasets/compound/apt29/day1
  mkdir -p "data/Security-Datasets/$base" infra/flink/lib
  zip="$base/apt29_evals_day1_manual.zip"
  curl -fsSL "https://raw.githubusercontent.com/OTRF/Security-Datasets/d9d40ef123d2c87d5d3df28c96bcab4f0faccc87/$zip" -o "data/Security-Datasets/$zip"
  git clone --no-checkout --filter=blob:none https://github.com/SigmaHQ/sigma.git data/sigma
  jar=flink-sql-connector-kafka-5.0.0-2.2.jar
  curl -fsSL "https://repo.maven.apache.org/maven2/org/apache/flink/flink-sql-connector-kafka/5.0.0-2.2/$jar" -o "infra/flink/lib/$jar"
)
bash infra/k8s/lab.sh run
```

[El preparador](../infra/k8s/inputs.sh) exporta solo las reglas Windows en la revisión de D1, comprueba sus huellas y copia las entradas a `data/e5/`. La compilación incluye la captura y las reglas en la imagen local. No publicar esas imágenes. La primera preparación requiere red si falta alguna dependencia. Los procesos de detección no consultan servicios externos.

## Operación

| Orden tras `bash infra/k8s/lab.sh` | Efecto |
|---|---|
| `run` | Crea el laboratorio, procesa el lote y valida el resultado |
| `build` | Prepara entradas e imágenes sin crear un clúster |
| `up` | Construye, crea el clúster e instala el chart con los trabajos suspendidos |
| `replay` | Inicia el lote tras `up` y ejecuta la verificación |
| `status` | Muestra pods, trabajos, programación y volúmenes |
| `verify` | Vuelve a comprobar el lote sin emitir eventos |
| `portal` | Abre únicamente el puerto local 18080 |
| `down` | Elimina el clúster de este laboratorio y sus volúmenes. Conserva imágenes, entradas y registros locales |

El clúster `zenit-e5`, el contexto `kind-zenit-e5`, el espacio `zenit` y el kubeconfig privado en `data/e5/kubeconfig` mantienen el ensayo separado de Compose. Se comprueban el identificador del contenedor y el UID de `kube-system` antes de operar sobre un clúster existente. El portal no tiene autenticación. Usar solo en el equipo de desarrollo. ClickHouse mantiene el usuario y la contraseña de D1, y la contraseña de Neo4j se genera al instalar. Todos los servicios son internos.

El marcador `replay-started` impide iniciar un segundo lote en el mismo bus. Cada Job tiene los reintentos automáticos desactivados. Si se interrumpe una ejecución, conservar los registros y usar `down` seguido de `run` para empezar desde cero. Para investigar un error sin cambiar el contexto habitual se puede usar lo siguiente.

```bash
k=(data/e5/bin/kubectl --kubeconfig "$PWD/data/e5/kubeconfig" --context kind-zenit-e5 -n zenit)
"${k[@]}" get events --sort-by=.metadata.creationTimestamp
"${k[@]}" logs -l job-name=detector --max-log-requests=6 --prefix --tail=15
"${k[@]}" logs job/dagster-first --tail=40
```

## Resultado del ensayo local

El 26-12-2026 se ejecutó `run` de principio a fin sobre la base `5ef971b`, con las dependencias de compilación en caché, un clúster recién creado y volúmenes vacíos. Desde el desmontaje del ensayo previo hasta comparar ambos informes transcurrieron 11 min 10 s. Los 19 pods terminaron o quedaron listos con cero reinicios. El JobManager registró un máximo de 2.606.473.216 bytes en `memory.peak`. Se repitió el trabajo de Dagster desde su plantilla y `verify` produjo el mismo JSON sin duplicar incidentes. La ejecución diaria queda programada, pero la prueba se lanzó manualmente.

Se comprobaron también el rechazo de una segunda reproducción en el mismo bus, la detección de particiones pendientes y el acceso al portal desde Windows mediante el túnel local. Los 27 recursos del chart pasaron la validación del servidor en seco y `helm lint --strict`.

| Comprobación | Resultado |
|---|---:|
| Registros emitidos | 196.081 |
| Eventos normalizados, leídos por Sigma y guardados | 194.829 |
| Descartes del normalizador, conservados en su cola | 1.252 |
| Errores de detección | 0 |
| Alertas únicas | 742 |
| Filas de alertas agrupadas | 67 |
| Reglas Sigma cargadas por detector | 2.093 |
| Campañas de Flink | 4 (2 P1, 1 P2, 1 P3) |
| Incidentes con grafo | 4 |
| Rutas distintas | 5 |

Las cuatro campañas son las que emite la v2, incluida la P1 de NASHUA que se descartó en la revisión de D1. Esta prueba evalúa la equivalencia del despliegue. Los descartes de normalización están contabilizados por separado.

El resultado de `verify` queda en `data/e5/result.json`. Se comparan las huellas SHA-256 de las alertas (`df4491bb5256b7ab5f78926c3ac9ebedd6a8c82d872822de5513e80830721d9e`) y las campañas (`a93f180a391652dd1467aa0d03448fc7c6c6ae7ec661efb7c4fe8b678a34d1fc`). Las consultas pasan por Caddy y comprueban también la política de seguridad de la página, el estado, el mapa, la actividad, los cuadros, la cobertura y las alertas agrupadas.

## Componentes y alcance

Redpanda, ClickHouse y Neo4j tienen un volumen cada uno. Antes de servir peticiones, la API prepara el esquema de ClickHouse y las vistas de red lateral que usa el mapa. Su sonda consulta `/api/health`. El normalizador lee tras terminar la emisión. Los eventos se guardan en paralelo con el detector, un Job indexado de seis pods con una partición por índice. Al cerrar el lote de alertas, el JobManager de Flink envía los seis SQL v2 al TaskManager. El último consumidor guarda las campañas.

La primera actualización del grafo se lanza desde la plantilla del CronJob de Dagster. Importa de `eval/portal/attack-catalogo-v19.json` las técnicas citadas por las campañas para que cada relación `EVIDENCES` tenga destino. Una referencia desconocida hace fallar el trabajo. Una vez completada, se activa su programación diaria a las 06:00 de Madrid, sin solapar ejecuciones. Calcula inventario, capa sintética, hechos, rutas con Soufflé y situación temporal, y publica prioridades, filas de alertas y reglas. El portal de Caddy reenvía `/api/*` a FastAPI. No se despliegan los servidores de Dagster, OpenCTI, MLflow ni el complemento GDS.

El [chart](../infra/k8s/zenit/values.yaml) fija un límite de 5 GiB para el JobManager porque comparte contenedor con el cliente SQL. En la primera prueba el límite de 2 GiB provocó un `OOMKilled` durante la emisión de P2. Tras verificar que solo se habían publicado las dos campañas P1 se repitió la etapa afectada y se completó el diagnóstico. Para validar el lanzador se partió después de otro clúster vacío.

El ensayo usa un solo nodo y un lote cerrado. No mide capacidad sostenida, recuperación, eficacia de detección en datos nuevos ni escalado entre máquinas. El generador de carga, KEDA, los experimentos de estrés y el filtrado en origen corresponden a E5.2–E5.5.
