# E5.3c · Política de escalado y continuidad de la detección

**Protocolo del 28 de diciembre de 2026, fijado antes del ensayo.** ¿Puede Zenit incorporar y retirar un lector por el trabajo pendiente sin olvidar una secuencia que empezó en otro lector?

## Política candidata para E5.3d

La [medición de ajuste de la v4](https://github.com/javiersaguar/TFG-Ciberconciencia/blob/93de01cbbad1f95cb9efc17306d1438c31fa6d6a/docs/e5-v4.md) observó un máximo agregado de 4.886 registros pendientes con tres lectores. La cola se vació sola. El [servicio](https://github.com/javiersaguar/TFG-Ciberconciencia/blob/f48c890329c3922fdaf76353946c1f10b785d9fc/detection/v4/servicio.py) trabaja con lotes de hasta 1.000 registros. Redondeamos 4.886 / 3 al siguiente lote completo y fijamos **2.000 registros por lector**. Es una heurística que evita dimensionar la ampliación por debajo de ese pico transitorio. La media puede ocultar una partición caliente. No estima la capacidad máxima ni el tiempo de respuesta.

| Parámetro del [perfil](../infra/k8s/e53/policy.yaml) | Decisión |
|---|---|
| Entrada y memoria | 6 particiones. Para 12 o 24 se mantiene el presupuesto |
| Grupo y objetivo | `zenit-v4` en `raw.host.windows`, objetivo medio de 2.000 registros |
| Mínimo y máximo | 3 y 6 lectores. El máximo nunca supera las particiones |
| Recursos del detector | Por lector, solicitud de 200m y 256Mi, límite de 2 CPU y 2Gi. Seis lectores suman un límite de 12 CPU y 12Gi. El bus y los demás componentes van aparte |
| Subida | Sin ventana de estabilización. Como máximo un lector adicional cada 15 s |
| Bajada | Ventana de estabilización de 30 s. Como máximo se retira un lector cada 30 s |
| Consulta | 5 s en KEDA. El HPA tiene su propio ciclo de control |

Antes de aplicar límites, tolerancia y estabilización, la referencia es el techo de la división de pendientes entre 2.000. El HPA decide los cambios efectivos. Limitar los saltos reduce las incorporaciones simultáneas y deja margen para reasignar particiones. La ventana de bajada conserva recomendaciones recientes para evitar retirar lectores tras un vacío breve. Véanse la [configuración en KEDA](https://keda.sh/docs/2.18/reference/scaledobject-spec/#horizontalpodautoscalerconfig) y el [comportamiento del HPA](https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/#configurable-scaling-behavior).

## Criterios de la prueba corta

1. Bajar solo el mínimo a uno para limitar el uso del portátil. Preparar seis particiones y un equipo ficticio por partición. Enviar el primer registro de una secuencia Sysmon por equipo. Exigir estado 1 en las seis particiones y cola cero.
2. Mantener abierta una transacción de entrada con 3.000 registros sintéticos, 500 por partición. Incluye el segundo registro de cada secuencia. El detector lee únicamente transacciones confirmadas. La separación permite observar la cola sin saturar el equipo. Comprobar la métrica externa y la subida real de uno a dos lectores. No modificar el número de réplicas manualmente.
3. Confirmar la transacción con ambos lectores activos y enviar un registro ordinario por partición tras la marca de confirmación. Exigir estado 2 en los seis equipos y la cola vacía. Esperar a que el HPA vuelva a un lector.
4. Enviar el último registro por equipo. Exigir que cada secuencia termine con una sola alerta de la regla esperada y que los **3.018 eventos** normalizados coincidan con los enviados. Comprobar offsets, cero rechazos, cero reinicios observados y cola final vacía.

La transacción retenida es un mecanismo de prueba. Su duración no representa trabajo de detección. El ensayo no mide rendimiento ni sustituye la comparación de la v4 bajo carga con hardware prestado.

## Evidencia de ajuste y sensibilidad

El [CSV de ajuste](../eval/resultados/e53c-ajuste.csv) conserva las 60 muestras de entrada recogidas durante el envío de `ajuste1`. Proceden de la ejecución de cinco minutos, con tres particiones, tres lectores y 481.641 registros. Se excluyeron las muestras de preparación y cierre y las colas de salida. El informe original indica `con_cambios=true` sobre `b2b60e7`. Los ficheros sin versionar que recoge su inventario corresponden al laboratorio de Kubernetes. El código de `detection/v4` y `pipeline` coincide entre aquella revisión y la usada en E5.3c. El [extractor](../infra/k8s/e53/calibrate.py) comprueba el SHA-256 del archivo original.

| Objetivo por lector | Objetivo conjunto con tres lectores | Muestras por encima del objetivo conjunto |
|---:|---:|---:|
| 100 (instrumentación de E5.3b) | 300 | 38 de 60 |
| 1.000 | 3.000 | 1 de 60 |
| **2.000** | **6.000** | **0 de 60** |
| 3.000 | 9.000 | 0 de 60 |

Los recuentos se calculan sobre la serie fija. No equivalen al número de cambios que habría ordenado Kubernetes. En aquella ejecución ya había tantos lectores como particiones. Cada muestra refleja un instante, con un intervalo de unos cinco segundos entre lecturas.

En el máximo, a los 145,1 s del observador, las particiones tenían 520, 2.374 y 1.992 posiciones pendientes. Una superaba el objetivo de 2.000 mientras la suma quedaba por debajo de 6.000. **E5.3d debe registrar el máximo por partición y cuánto dura el desequilibrio**, además de la suma, porque la clave por equipo impide repartir una sola partición entre varios lectores.

## Resultado del ciclo en Kubernetes

Se utilizó la imagen de [E5.3a y b](e5-3-keda.md), sin cambios en el servicio ni en las reglas. La [sonda](../infra/k8s/e53/probe.py) genera datos en memoria. Los registros Sysmon 11, 1 y 23 representan la creación, ejecución y eliminación de un fichero. No se realizan esas operaciones sobre el portátil. La regla de referencia es [Herramienta que se copia, se ejecuta y se borra](https://github.com/javiersaguar/TFG-Ciberconciencia/blob/f48c890329c3922fdaf76353946c1f10b785d9fc/detection/rules/windows/secuencia_herramienta_escrita_ejecutada_y_borrada.yml).

| Fase observada | Lectores | Cola de KEDA | Posición confirmada por partición | Comprobación |
|---|---:|---:|---:|---|
| Inicio | 1 | 0 | 1 | Seis equipos en el paso 1 |
| Transacción abierta | 2 | 3.006 | 1 | El HPA crea el segundo lector |
| Transacción confirmada y registro de cierre | 2 | 0 | 504 | Tres particiones por lector, seis equipos en el paso 2 |
| Reducción | 1 | 0 | 504 | El lector inicial recupera las seis particiones |
| Final | 1 | 0 | 505 | Los seis equipos alcanzan el paso 3 |

**El primer intento se interrumpió al confundir posiciones con eventos.** Se esperaban 3.000 y KEDA indicó 3.006. Con la transacción abierta se midió una posición final de 502 frente a una confirmada de 1 en cada partición. La diferencia es de 501 para 500 mensajes por partición. En este Redpanda las marcas de control también ocupan posiciones. Tras el cierre de la transacción y un mensaje ordinario por partición se llegó a 504. Con el último mensaje se llegó a 505. Los 3.030 offsets recorridos incluyen 12 posiciones de control. El verificador separa los offsets de los mensajes y comprueba ambas cantidades. El objetivo del HPA se mantuvo en 2.000.

Se repitió en un espacio de nombres vacío. Los dos eventos `SuccessfulRescale` del mismo HPA acreditan la subida a dos lectores y la vuelta a uno. El grupo estable repartió las particiones 3 + 3. Tres cambiaron de propietario y regresaron al lector original. Se verificaron los estados intermedios en `det.memory.v4` y se compararon las multiplicidades de cada par (equipo, número de registro) en la salida confirmada. El [informe](../eval/resultados/e53c.json) recoge 3.018 eventos únicos, cero pérdidas, duplicados y rechazos, y cero reinicios observados en los lectores. La regla de secuencia emitió **una alerta por equipo** al último paso. No se contabilizan aquí las alertas de otras reglas ni se ejecuta la correlación de campañas.

## Reproducción

Desde la raíz, con las [herramientas y la imagen de E5.3](e5-3-keda.md) preparadas. Estos comandos comprueban la calibración, los manifiestos y los casos negativos sin arrancar contenedores.

```bash
export PATH="$PWD/data/e5/bin:$PATH"
python3 infra/k8s/e53/calibrate.py
python3 -m unittest -v infra.k8s.e53.test_scale infra.k8s.e53.test_cycle
helm lint infra/k8s/e53/chart -n e53-policy --strict -f infra/k8s/e53/policy.yaml
helm lint infra/k8s/e53/chart -n e53-ciclo --strict -f infra/k8s/e53/policy.yaml --set replicas=1
```

Si se conserva el archivo original, se puede contrastar la extracción con el CSV incluido. La calibración normal solo depende del CSV.

```bash
set -eo pipefail
python3 infra/k8s/e53/calibrate.py --extract ../tfg-e5-v4/data/e5v4/ajuste1/colas.jsonl |
  diff -u eval/resultados/e53c-ajuste.csv -
```

Para repetir únicamente el ciclo de escalado, el [guion corto](../infra/k8s/e53/smoke.sh) agrupa creación, instalación del operador, comprobación y retirada del clúster aislado. Imprime la carpeta de la serie y contrasta el informe con la referencia. La sonda y el controlador disponen de 150 s desde que el grupo inicial está preparado. No utiliza APT29 ni COMISET.

```bash
bash infra/k8s/e53/smoke.sh cycle
```

En WSL, con otros dos clústeres activos, se amplió temporalmente `fs.inotify.max_user_instances` de 128 a 256 y se verificó la restauración a 128 tras retirar `zenit-scale`. Los scripts no modifican este parámetro.

Para contrastar una serie ya guardada sin repetir la ejecución, se pasa la subcarpeta `ciclo` al [verificador](../infra/k8s/e53/cycle.py). Este ejemplo utiliza la ruta local de la repetición válida. Al reproducirla hay que sustituir el identificador de serie por el que imprime el guion.

```bash
set -eo pipefail
python3 infra/k8s/e53/cycle.py data/e53/series-iPPwZzVb/ciclo |
  diff -u eval/resultados/e53c.json -
```

Las instantáneas locales conservan identificadores, objetos de Kubernetes, estado de los lectores, particiones asignadas y los eventos del HPA. El informe reproducible omite los identificadores efímeros y las horas de reloj. Las huellas de los manifiestos se comprueban también sin clúster.

## Alcance del resultado

Queda verificada la continuidad funcional en una subida y una bajada con seis particiones. El perfil de 3 a 6 lectores se ha validado con Helm. **La eficacia bajo carga sigue abierta.** El [piloto de E5.3d](e5-3d-comparacion.md) ya ha comprobado el recorrido hasta ClickHouse. Para el ensayo largo se reserva la comparación de la misma v4 fija y automática con hardware prestado, manteniendo el mismo techo de recursos y las mismas entradas y contrastando las alertas, las campañas, la latencia y el coste. La transacción retenida no permite estimar cuánto tardaría en reaccionar el sistema ante un pico real.
