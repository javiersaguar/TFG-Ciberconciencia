# Zenit · F7 · ¿Qué se gana con el mismo presupuesto de revisión?

**P5 y P9 · Paso 4, 24 de diciembre de 2026.** [Método](f7-presupuestos-metodo.md) ·
[Protocolo previo](evaluation-protocol.md) · [Referencia de P4](f7-subpasos.md) ·
[Resultados y huellas](../eval/resultados/presupuestos.json)

**P5.** Al combinar Sigma con ML-1 se avisó en las mismas cuatro ventanas de prueba del laboratorio.
Con el nivel medio, la carga sobre las 65 ventanas de referencia subió de **3 a 58**. Ningún corte
de ML-1 añadió una ventana positiva sin exceder el coste de referencia en la prueba externa.

**P9.** La severidad mostró más hitos en seis de las ocho comparaciones de APT29. La variedad
destacó en el primer día al revisar 50 filas, donde recuperó los seis hitos frente a tres por severidad.
Con cinco filas la variedad dejó fuera todos los hitos conocidos de ambos días.

La evidencia aconseja mantener ML-1 como señal experimental y conservar la severidad como referencia
para revisiones cortas. Siguen disponibles los dos órdenes del portal. Este paso solo evalúa las
salidas existentes. No se han modificado el detector, los umbrales de producción ni el portal.

## P5 · ML-1 frente a Sigma y al control de volumen

### Qué se contó

| Muestra | Ventanas de cinco minutos por equipo | Uso |
|---|---:|---|
| COMISET REAL v2 | 440 de 15 equipos y 106 fragmentos | Entrenamiento y calibración dejando fuera un equipo cada vez |
| Laboratorio, sesión de pruebas | 4 con 29 pruebas y 11 excluidas | Las 4 positivas proceden del manifiesto UTC |
| Laboratorio, línea base | 65 de referencia y 1 excluida | Se retira el reinicio de las 10:50 por restos de una prueba |
| APT29 día 1 | 6 confirmadas y 22 indeterminadas | 33 subpasos con evidencia directa |
| APT29 día 2 | 7 confirmadas y 25 indeterminadas | 18 subpasos con evidencia directa |

Las etiquetas de evaluación se obtuvieron sin usar las alertas de Sigma. En los dos días de APT29
se partió de los registros originales de P4, incluidos los que no llegaron a normalizarse.
Los días intervinieron en el diseño o ajuste de Zenit. Son resultados retrospectivos.
Las 47 ventanas indeterminadas quedan fuera de precisión y falsos positivos.

### Resultado principal en los dos presupuestos

Se fijaron los umbrales en COMISET sin mirar la respuesta del laboratorio. El tope es el número de
ventanas que avisa Sigma al nivel elegido. Si dos métodos coinciden, solo se paga una ventana.
La tabla conserva en cada combinación el nivel de Sigma que define ese presupuesto.

| Nivel y detector | COMISET / 440 | Pruebas VM / 4 | Referencia VM / 65 | Precisión VM | Día 1 / 6 | Día 2 / 7 |
|---|---:|---:|---:|---:|---:|---:|
| Medio · Sigma | 14 | 4 | 3 | 57,14 % | 6 | 7 |
| Medio · Sigma + ML-1 | 14 | 4 | 58 | 6,45 % | 6 | 7 |
| Medio · Sigma + volumen | 14 | 4 | 3 | 57,14 % | 6 | 7 |
| Alto · Sigma | 3 | 4 | 1 | 80,00 % | 6 | 5 |
| Alto · Sigma + ML-1 | 3 | 4 | 57 | 6,56 % | 6 | 7 |
| Alto · Sigma + volumen | 3 | 4 | 1 | 80,00 % | 6 | 5 |

![Ventanas de referencia marcadas por cada combinación](../eval/resultados/p5-carga.png)

- **Calibración.** Las tasas de ventanas marcadas son 14/440 (3,18 %, intervalo del 95 % de 2,50 %
  a 3,86 %) y 3/440 (0,68 %, intervalo de 0 a 1,45 %). Se remuestrearon equipos completos 10.000
  veces con semilla 20261224. Los intervalos describen decisiones ya calibradas, sin reentrenar en
  cada remuestreo. COMISET se considera sin ataque conocido y las alertas siguen pendientes de revisión.
- **Prueba externa.** Las seis alternativas de la tabla tienen sensibilidad 4/4 por ventana. En el
  nivel alto, ML-1 gana dos ventanas confirmadas del día 2, UTICA a las 08:00 y SCRANTON a las 08:15.
  A la vez marca 56 ventanas más de referencia en la VM. Entre las indeterminadas de ambos días pasa de
  3 a 38 avisos. Con nivel medio pasa de 16 a 38. No se sostiene una mejora a igual coste.
- **Transferencia del umbral.** Con el ajuste principal, el sexto voto mediano de ML-1 fue 0,362 en
  calibración y 0,754 en la línea base externa. El umbral para la combinación de nivel medio fue
  0,7365561488751579. La mediana de eventos por ventana pasó de 2.183 a 46. La diferencia es compatible
  con un cambio de entorno. Estas mediciones no aíslan cuál de las variables lo causa.
- **Sensibilidad al filtro de F2.** Al excluir del ajuste las ventanas con indicios históricos quedan
  solo 36 de 11 equipos. Se sigue evaluando a los 15. Con el mismo corte de Sigma y ML-1 la carga de
  referencia baja a 4 ventanas en nivel medio y 2 en alto. Ambas cifras aún superan las de Sigma.
  Con el presupuesto medio y Sigma en nivel alto, el ajuste filtrado iguala las 3 ventanas de
  referencia y conserva las mismas 4, 6 y 7 positivas. No se seleccionó a posteriori esta combinación.
- **Fuentes comunes.** La prueba usa procesos, archivos y red. Con todas sus fuentes, Sigma en nivel
  alto también marca UTICA a las 08:00 y alcanza 6/7 en el segundo día. La diferencia de cobertura
  depende en parte de qué telemetría se permita utilizar.

### Por qué 4/4 no equivale a detectar las cuatro técnicas

En la ventana de las **08:15 UTC**, los tres intentos de T1055 quedaron bloqueados. El último
terminó a las 08:16:22,749. La primera alerta de nivel medio o superior fue a las 08:17:02,876,
40,127 segundos después. Las tres alertas de esa ventana llevaban T1685. El recuento por ventana
les da crédito temporal, pero no permite atribuir detección de T1055 a Sigma ni a ML-1.

Como comprobación posterior se cruzaron los intervalos exactos del manifiesto con las técnicas
padre de las alertas de nivel medio o superior. Las columnas de alertas cuentan avisos individuales.
Varios pueden corresponder a una sola prueba.

| Técnica del manifiesto | Pruebas | Alertas en 5 min | Dentro de los intervalos | Además coinciden en técnica padre |
|---|---:|---:|---:|---:|
| T1547.001 | 19 | 51 | 51 | 34 |
| T1070 | 2 | 2 | 2 | 2 |
| T1055, bloqueada | 3 | 3 | 0 | 0 |
| T1003.001 | 5 | 25 | 17 | 12 |

### Curvas y decisiones

En las 69 ventanas etiquetadas de la VM, la precisión media (AP) fue 0,800 para la severidad
máxima de Sigma, 0,540 para ML-1 aislado y 0,041 para el control aislado de volumen.
Las áreas ROC respectivas fueron 0,992, 0,669 y 0,140. Solo hay cuatro ventanas positivas de
una máquina. El 0,995 anterior de ML-1 medía acuerdo con las reglas en otra muestra y sigue
identificado aparte en la [consolidación](f7-consolidacion.md).

- [Cortes de Sigma y combinaciones](../eval/resultados/p5-cortes.csv). Incluye los niveles
  informativo, bajo, medio, alto, crítico y desactivado. `cap` y `cal` dan presupuesto y coste de
  calibración. Cuando las reglas solas exceden el tope, `admissible` vale 0 y se omiten las
  combinaciones inviables. `within_test_cost` comprueba además la carga de referencia de la VM.
  `gained` y `lost` enumeran ventanas positivas respecto a Sigma del presupuesto. `base_added`
  y `base_removed` hacen lo mismo para las de referencia.
- [Puntuaciones y votos](../eval/resultados/p5-votos.csv). Cada fila identifica una ventana, un
  ajuste y un modelo. Los códigos de COMISET son seudónimos locales al corte. Las columnas
  `votes_presupuesto_corte` guardan diez bits, ordenados por semilla. Leerlas como texto para
  conservar los ceros iniciales. `sigma` y `sigma_full` indican la severidad máxima desde 0
  (sin alerta) a 5 (crítica). `complete` usa COMISET completo y `filtered` añade el filtro de F2.
- [Curvas de precisión y exhaustividad](../eval/resultados/presupuestos.json). La sección
  `p5.curves` contiene todos los valores de corte observados y sus métricas. La sección
  `p5.interval_check` conserva la auditoría de tiempos. No se han usado esos resultados para
  elegir los umbrales.

## P9 · Variedad frente a severidad en la cola de alertas

La cola del primer día contiene 742 alertas en 67 filas. Ocho alertas de siete filas están vinculadas
a seis hitos. El segundo día hay 360 alertas en 74 filas y 15 alertas de 15 filas vinculadas a siete
hitos. Se usan **13 subpasos con alerta atribuible**. El subpaso 4.B.1 llega directamente a campaña
por PowerShell y no dispone de una alerta que pueda ordenarse.

![Hitos visibles en las primeras filas de cada día](../eval/resultados/p9-hitos.png)

Cada celda de resultados muestra **variedad / severidad**. Las cifras fraccionarias son esperanzas
al resolver uniformemente los empates. El coste fijo es el número de filas consultadas. Dentro
de cada fila puede haber muchas alertas.

| Día | Primeras filas | Hitos distintos | Alertas subyacentes | Filas sin hito conocido |
|---|---:|---:|---:|---:|
| 1 | 5 | 0 / 0,71 | 318 / 62,86 | 5 / 4,29 |
| 1 | 10 | 2 / 1,43 | 363 / 125,71 | 9 / 8,57 |
| 1 | 20 | 2 / 2,86 | 429 / 251,43 | 19 / 17,14 |
| 1 | 50 | 6 / 3 | 634 / 606,20 | 43 / 46,17 |
| 2 | 5 | 0 / 1,20 | 15 / 36,25 | 5 / 3,75 |
| 2 | 10 | 0 / 2,26 | 32 / 72,50 | 10 / 7,50 |
| 2 | 20 | 1 / 4 | 91 / 145 | 17 / 15 |
| 2 | 50 | 5 / 6,52 | 311 / 273,37 | 39 / 38,72 |

**Lectura para la defensa.** En el primer día, las cinco primeras filas por variedad agrupan
318 alertas sin recuperar un hito confirmado de P4. Al pasar a diez, una sola fila aporta
1.B.2 y 4.A.2. En el segundo día, con veinte filas, la severidad presenta cuatro hitos y la
variedad uno. Las otras filas pueden contener actividad relevante sin etiquetar. No se pueden
contar como falsas alarmas.

Los 21 avisos agrupados de mayor severidad del primer día empatan. Con diez puestos, cada uno de
tres hitos aparece en una fila distinta del empate y aporta 10/21. La esperanza es 30/21, o 1,43.
Los empates se resuelven matemáticamente para medir cada factor de manera aislada. El portal usa
otros campos para ordenar filas con igual puntuación. Los cuatro presupuestos de cada día se solapan.
No se tratan como ocho experimentos independientes ni se mide la rapidez de detección.

[Tabla completa de P9](../eval/resultados/p9-filas.csv) · [Probabilidad de cada hito en cada corte](../eval/resultados/presupuestos.json).
Los resultados de las 69 campañas y del estudio externo AIT se mantienen en el
[informe anterior](f7-consolidacion.md#comprobaciones-de-los-demás-componentes).

## Reproducción y comprobaciones

Desde la raíz del código en WSL. Se necesita el entorno del proyecto, las tablas históricas de
ClickHouse en lectura y los [originales y trazas de P4](f7-subpasos.md#reproducción-desde-la-raíz-en-wsl).
Para la VM se lee `data/emulation-lab/manifest.csv`. El comando usa `CH_HOST`, `CH_PORT`, `CH_USER`
y `CH_PASSWORD` si están definidos. No inicia servicios.

```bash
.venv/bin/python -m pytest -q eval
.venv/bin/python -m eval.budgets --check
```

Para regenerar los seis archivos de salida, ejecutar `.venv/bin/python -m eval.budgets`.
La opción `--workers` controla el paralelismo entre ajustes. Cada bosque usa un solo proceso.
Se ajustan 640 bosques entre los dos modelos, las dos variantes, las diez semillas y los quince
equipos dejados fuera más el entrenamiento final. La opción `--check` repite todo sin escribir.

Se ejecutó el cálculo tres veces con cinco, cuatro y seis procesos. Coincidieron los CSV, las imágenes y
el JSON. La variación entre ejecuciones fue cero. Las tres ejecuciones usan las mismas diez semillas. La huella del informe es `cdd54cd1ec0522c20d37b834b9f3c00a8f5e4107038247d87aaac6c68f47b9e4`.
El JSON fija versiones, entradas, código, tamaños de entrenamiento y huellas de las salidas. En otra
versión de las bibliotecas pueden cambiar la puntuación o el renderizado de las figuras.
Las pruebas reconstruyen la unión desde los diez votos por ventana y contrastan la fórmula de
empates con la enumeración exhaustiva de un ejemplo pequeño.
