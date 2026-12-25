# Zenit · F7 · Consolidación del 24 de diciembre de 2026

[Protocolo](evaluation-protocol.md) · [Resultados completos](../eval/resultados/consolidacion.json) · [Comando](../eval/run_evaluation.py)

## Qué indican las 110 capturas comunes

La versión 2 identifica correctamente el patrón en **43 de 58 campañas** frente a 36 de 55 en v1.
En las mismas capturas quedan **4.017 unidades de revisión** frente a 2.405 en v1, contando una unidad
por campaña y una por alerta suelta. Se mantienen los mismos datos de entrada de F3, aunque cambian
tanto la evaluación de Sigma como la correlación. La v2 se ajustó con estas capturas.

| Medida | F3 v1 | F3 v2 | Cambio en puntos porcentuales e IC 95 % |
|---|---:|---:|---:|
| Precisión estricta | 36/55 (65,45 %) | 43/58 (74,14 %) | +8,68 [3,53 a 15,00] |
| Pares captura–patrón esperados con una campaña correcta | 29/66 (43,94 %) | 34/66 (51,52 %) | +7,58 [1,59 a 14,71] |
| Reducción global | 335/2.740 (12,23 %) | 345/4.362 (7,91 %) | −4,32 [−11,52 a −0,26] |
| Reducción sobre evidencia | 335/390 (85,90 %) | 345/403 (85,61 %) | −0,29 [−1,53 a 0,86] |

Los intervalos de las diferencias remuestrean juntas las dos versiones por captura, 10.000 veces.
Describen esta muestra y sus etiquetas actuales. El ajuste sobre el mismo material limita la generalización.
Con coincidencia bruta, sin exigir que el patrón sea correcto, salen 30 y 35 de 66.
La diferencia de una captura en cada versión se debe a la revisión de `LSASS_campaign_01`.

### Por qué baja la reducción global

La comprobación exploratoria por identificador conserva las 2.740 alertas originales. De las 1.622 añadidas,
1.605 corresponden a *Relevant Anti-Virus Signature Keywords In Application Log* y ninguna se usa como
evidencia de campaña. Las otras 17 corresponden a *Mimikatz Use* y las 17 aparecen en campañas.
El cambio de evaluación de palabras clave se documentó en [F3](ROADMAP.md). Sus cifras históricas
incluían también el día 2, que aquí queda fuera de las 110 capturas comunes.

Esto explica el cambio de denominador. La correlación ahorra diez unidades más y deja muchas más alertas sueltas.
La utilidad de agrupar repeticiones por regla y equipo se evaluará aparte en P9. Una unidad de revisión
puede exigir tiempos distintos según su contenido.

## Todas las capturas de v2

Este corte de las tablas incluye también las ampliaciones de FA y los dos fragmentos del piloto de COMISET.
Se reproduce para cotejar las cifras de F6. No debe compararse directamente con v1 sobre F3.

| Patrón | Campañas correctas | Patrón equivocado | Ruido | Pares esperados con detección correcta |
|---|---:|---:|---:|---:|
| P1, credenciales | 32/41 | 8 | 1 | 24/30 |
| P2, movimiento lateral | 9/9 | 0 | 0 | 7/31 |
| P3, escalada | 12/19 | 3 | 4 | 7/9 |
| Total | **53/69** | **11** | **5** | **38/70** |

- La precisión estricta es **76,81 %** [66,13 a 86,75]. La proporción con actividad maliciosa es
  **64/69, 92,75 %** [85,71 a 98,46]. Los once errores de patrón permanecen en la evaluación principal.
- P2 acierta las nueve campañas emitidas y solo cubre siete de los 31 pares esperados. Hay capturas
  donde solo se ve un extremo de la comunicación. Véase la [revisión de F3](../detection/evaluation/f3_revision_fp.md).
- Las 609 alertas distintas de evidencia se convierten en 69 campañas. Quedan 6.318 alertas sueltas.
  Son 6.387 unidades frente a 6.927, una reducción global del **7,80 %** [4,61 a 12,61].
- Se han recuperado las etiquetas previas. En v2 hay 27 revisiones individuales y 42 casos
  asumidos por ficha. Siete revisiones siguen pendientes de confirmación. Al invertir las tres dudosas
  quedan 52/69. En F3, invertir la fila 13 de v1 deja 35/55. La revisión a ciegas aún no se ha realizado.
- Las fichas ampliadas tienen niveles de detalle distintos. No se infiere que toda ausencia de etiqueta
  sea un negativo. Las horas de un equipo pueden estar relacionadas, especialmente en las ampliaciones.
  El remuestreo por captura no elimina esa dependencia.

## Comprobaciones de los demás componentes

| Pregunta | Procedimiento | Resultado y límite |
|---|---|---|
| P3 | Recalcular por equipo los 106 fragmentos v2 con origen `fa_benigno`, excluyendo el piloto | 15 equipos, 50,61 horas observadas, 48 alertas de 7 reglas, 3 altas o críticas y 0 campañas. 0,948 alertas por hora de equipo [0,417 a 1,694]. No hay etiquetas suficientes para estimar falsos positivos |
| P5 histórica | Leer la salida de ML-1 | AUC 0,995 frente a 0,941 por volumen en 28 ventanas etiquetadas por Sigma. Mide acuerdo |
| P6 | Leer las dos validaciones cruzadas de ML-2 | F1 por frase e informe de 0,518 y 0,700 frente a 0,249 y 0,479 del diccionario |
| P7 | Cruzar los identificadores de campañas de v2 con las cuatro salidas Datalog guardadas | Día 1, ambas versiones del razonador explican 4/4, incluida una con patrón incorrecto. Día 2, 3/6 con v1 y 6/6 tras ajustar v2 con ese día |
| P8 | Leer la evaluación de ML-3 | MRR 0,691 con vecinos frente a 0,610 por popularidad, sobre 202 entidades |
| P9 | Recalcular el orden sobre los dos factores comunes a las 69 campañas y verificar la salida de F6 | AUC 0,649 frente a 0,577 por severidad. Diferencia 0,072 [−0,125 a 0,271]. Precisión a diez de 0,800 frente a 0,902 |
| P9, AIT | Promediar los AUC ajustados de siete escenarios guardados | 0,923 frente a 0,610. Son alertas con contexto retrospectivo |

La consolidación inicial usó resultados guardados, sin volver a entrenar modelos, cargar datos, ejecutar reglas ni medir latencia.
El [siguiente corte de F7](f7-subpasos.md) mide P4 y documenta el contraste técnico de las etiquetas.
El [paso 4](f7-presupuestos.md) mide P5 con etiquetas independientes de Sigma y P9 por presupuesto de filas.
El [paso 5](f7-rendimiento.md) mide capacidad, latencia, recursos, API y coste de los modelos.
La [prueba independiente de APT3](f7-apt3.md) se publica por separado. Quedan la revisión humana y el informe final.

## APT3 como posible reserva

El [inventario](../eval/check_apt3.py) comprueba las huellas SHA-256 de los dos ficheros de OTRF
`d9d40ef`, descarta en memoria el LF que queda tras el miembro gzip, comprueba el CRC, la longitud TAR
y la lectura de cada línea JSON. Solo inspecciona el formato.

| Escenario | Líneas JSON con marca temporal | Forma principal | Casos que requieren atención |
|---|---:|---|---|
| CALDERA | 101.904 | 101.904 con `winlog` | Ninguna excepción en este control |
| Empire | 121.659 | 121.580 con `event_data` | 54 con `user_data` en su lugar y 25 sin ambos campos |

El inventario inicial conservó las 79 líneas. El [adaptador](../eval/reserve/adapter.py) lee las dos
variantes y registra los rechazos del normalizador. El ROADMAP ya mencionaba el directorio en
`f656cbd`. La hoja de OTRF solo cubre Empire. Los [criterios previos](f7-apt3-metodo.md) detallan
el contraste con CALDERA y la separación respecto a los datos de ajuste.

## Cómo reproducir el corte

Desde la raíz del repositorio en WSL, con el entorno del proyecto y las tablas históricas ya cargadas.

```bash
.venv/bin/python -m pytest -q eval
.venv/bin/python eval/run_evaluation.py --check
.venv/bin/python eval/check_apt3.py
```

Para generar la consolidación se usa `.venv/bin/python eval/run_evaluation.py`. La opción `--check`
vuelve a calcular y compara entradas, resultados y huella de la versión guardada sin reescribirla.
El comando comprueba las cifras de referencia y falla ante campañas sin justificar, identificadores
duplicados, fichas incompatibles o resultados históricos inconsistentes.

- Se necesita ClickHouse en lectura con `tfg.verdad_datasets`, `events`, `alerts`, `alerts_v2`,
  `campaigns` y `campaigns_v2`. Se admiten `CH_HOST`, `CH_PORT`, `CH_USER` y `CH_PASSWORD`.
- El [CSV de v1](../eval/revision_v1.csv) transcribe los 22 casos numerados y tres excepciones de
  la revisión de F3. V2 conserva el [CSV de F6](../detection/evaluation/revision_campanas_v2.csv).
- El JSON enumera las huellas de las consultas y ficheros usados. Las salidas locales de `data/ml2`,
  `data/ml3` y `data/graph` se conservan fuera de Git. Un clon sin ellas permite leer el informe y
  ejecutar las pruebas unitarias, pero no recalcular este corte.
- `base_commit` identifica el HEAD de partida. Las huellas del código incluyen los cambios locales
  de la evaluación. Fecha, máquina y versión de Python quedan fuera de la huella reproducible.
  Un intervalo nulo indica ausencia de denominador o variación insuficiente, y no certeza absoluta.
