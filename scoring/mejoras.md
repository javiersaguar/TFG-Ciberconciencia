# Cómo mejorar el Pilar C

Fecha: 19-12-2026. **Propuesta sin decidir.** No se ha cambiado la puntuación. Las cifras propias salen de
`python -m scoring.exploracion`, que es una **exploración**: las etiquetas ya se habían visto, así que sirven para elegir
qué probar y no para publicarlas. Las que dependen de las etiquetas se recalcularon el 20-12-2026, tras marcar NASHUA como falsa.

## Por qué los resultados son flojos

**1. La pregunta no es la buena.** Se midió si las campañas reales quedan por encima de las «falsas», pero 11 de las 16
falsas son **ataques reales leídos con el patrón equivocado** y solo 5 son ruido. Un analista tiene que mirar las 11.
Distinguirlas es tarea de los patrones, no de la prioridad.

**2. No hay actividad normal con la que comparar.** Los patrones no abren ninguna campaña en las 50,6 horas normales
de COMISET. Entre campañas, por tanto, no hay «benignas» que dejar abajo.

**3. Hay pocas falsas.** Con 16, una mejora real de 0,10 en el AUC solo se detectaría alrededor de una de cada cinco
veces (simulación). Ningún cambio en la fórmula lo arregla.

**4. El error viene de antes.** Cinco reglas de Sigma están en la evidencia de las 16 falsas:

| Regla | Falsas | Reales |
|---|---:|---:|
| Uncommon Process Access Rights For Target Image | 5 | 2 |
| Suspicious SYSTEM User Process Creation | 4 | 6 |
| HackTool - Generic Process Access | 3 | 3 |
| Dumping of Sensitive Hives Via Reg.EXE | 2 | 8 |
| Remote LSASS Process Access Through Windows Remote Management | 2 | 2 |

## Qué dice la literatura

- **[Uetz et al., 2026](https://arxiv.org/abs/2609.02465)** (prepublicación, enviada a USENIX Security): evalúan la
  priorización por riesgo sobre ocho conjuntos de alertas.
  - Ordenar por severidad da un AUC medio de 0,72. Combinar cinco señales da **0,92**, validando siempre en un conjunto
    no usado para ajustar.
  - La mejor señal es la **variedad**: cuántas reglas distintas saltan en el mismo equipo en una hora. Después, la
    acumulación en un minuto y la severidad.
  - Publican los pesos medios: variedad 0,44; acumulación 0,24; severidad 0,12; rareza 0,10; aperiodicidad 0,10.
  - Su pregunta es **ataque frente a actividad normal**, alerta a alerta.
  - En los tres conjuntos de Windows con Sigma, la variedad supera a la severidad: 0,92 frente a 0,53, 0,96 frente a 0,67
    y 0,87 frente a 0,74.
- **[HOLMES, 2019](https://arxiv.org/abs/1810.01594)**: puntúa una campaña con el producto ponderado de la gravedad de cada
  etapa, y compara con la puntuación más alta de la actividad normal.
- **[Gelman et al., 2023](https://arxiv.org/abs/2302.06648)**: aprenden de 34.279 incidentes etiquetados por analistas. Con 69,
  aprender los pesos no tiene sentido.

## Qué se ha probado ya

**Ataque frente a actividad normal, en la máquina virtual propia.** Es el mismo equipo, con 333 alertas en la ventana de
ataque y 553 en la línea base. La etiqueta es la sesión completa, no cada alerta:

| Orden | AUC |
|---|---:|
| Severidad de la regla | 0,61 |
| Acumulación en 1 min | 0,84 |
| **Variedad en 1 h** | **0,95** |
| Las tres, con los pesos publicados | 0,91 |

Es prometedor y los parámetros no se han ajustado. Pero es una sola sesión, con las pruebas muy seguidas, y 512 de las 553
alertas normales son de dos reglas. Además, etiquetar por sesión puede favorecer a una señal que mide lo que pasa alrededor
en el tiempo.

**Lo que no funciona:**

- **Fiabilidad de cada regla según su historial.** Parecía lo mejor (AUC 0,87 sin la propia captura), pero baja a 0,73 al
  apartar la familia de herramienta y a 0,57 al apartar el mes de la captura. Reconocía capturas hermanas.
- **Las señales publicadas, aplicadas a campañas reales y falsas:** 0,51. Confirma que son dos preguntas distintas.
- **Cambiar la media por un producto o una media geométrica:** 0,61 frente a 0,65.

## Opciones

| | Qué | A favor | En contra |
|---|---|---|---|
| **A** | **Evaluar ataque frente a actividad normal**, con protocolo previo. Datos: los siete escenarios de AIT Alert Data Set que no usó el artículo (ya descargado). La máquina virtual no decide: ya se ha mirado | Es la pregunta del analista, con datos independientes y una referencia publicada | AIT es Linux con Wazuh: valida las señales, no los patrones. En el escenario publicado la severidad llega a 0,99 sin ajustar |
| **B** | **Añadir variedad y acumulación** como factores, con los parámetros publicados | Tienen fuente, se explican en una frase y existen para las 69 campañas | Cambia la fórmula (v2) y obliga a repetir carga, API y memoria |
| **C** | **Arreglar las cinco reglas** en los patrones (v3) | Ataca la causa y sube la precisión de F3 | Se ajusta con datos ya vistos: hacen falta capturas nuevas, como [Splunk Attack Data](https://github.com/splunk/attack_data) (Apache-2.0) |
| **D** | **Gravedad de referencia:** dos personas ordenan los incidentes reales sin ver la puntuación | Mide la otra mitad de priorizar y los factores de contexto | Solo hay 10 con todos los factores. Necesita a otra persona |

**Recomendación inicial: A y después B.** Tras medir A, cambia: ver las opciones del paso 4. C, si sobra tiempo antes de los exámenes. D, si la tutora u otra persona puede ordenar.

Descartado: aprender los pesos (ML-4) y la fiabilidad por regla.

## Pasos, uno a uno

Cada paso termina con un resultado que revisa Javier. No se empieza el siguiente sin su visto bueno.

1. **Protocolo de A:** ✅ `scoring/protocolo-ataque-normal.md`, aprobado el 19-12-2026.
2. **Comprobar las etiquetas y el código** en el escenario que usó el artículo: ✅ 19-12-2026. Se reproducen sus seis
   cifras y la severidad deja margen (0,64 con el AUC ajustado).
3. **Medir** en los siete escenarios nuevos: ✅ 19-12-2026. La variedad gana a la severidad en los siete (0,92 frente a 0,61
   de AUC ajustado). Resultado y fallos en el protocolo.
4. **Decidir dónde se usa:** ✅ 20-12-2026. Javier lo delegó. **Se ordenan las alertas, y la puntuación de campañas se queda
   como está.** Como factor de las campañas no ordena (casi todas tienen el máximo) y el AUC bajaría de 0,65 a 0,62.
5. **Agrupar las repeticiones y validarlo en Windows**, con los pasos de abajo.
6. **Memoria**, con lo que haya salido: ✅ 20-12-2026. Sección «Orden de las alertas» del Pilar C y Anexo J.

## Cómo arreglar los tres fallos del paso 3

Propuesta del 20-12-2026, **por aprobar**. Las cifras salen de `python -m scoring.exploracion` (apartado 5) y son
**exploratorias**: la idea se ha probado con los mismos escenarios que mostraron el fallo.

**Una fila por episodio.** Las alertas de la misma regla y el mismo equipo, sin huecos de más de una hora, se ven como una
sola fila con su número de repeticiones y su duración. La fila toma su momento de mayor variedad.

| Fallo | Qué pasa al agrupar |
|---|---|
| No ve un ataque lento y repetitivo | Las 47.183 alertas de la exfiltración de `harrison` quedan en 2 filas, y una sale entre las primeras de su lista. Igual en `santos` |
| Sin ajustar no hay diferencia | Sí la hay: 0,97 la variedad y 0,62 la severidad, sin ningún ajuste. De media, 280.541 alertas pasan a 218 filas |
| Solo se ha probado en Linux | No lo arregla: hacen falta datos de Windows |

**Lo que no se adopta: mezclar variedad y severidad en un solo orden.** Quedarse con el mejor puesto de las dos sube de 0,95 a
0,98 en AIT, pero en la máquina virtual propia baja de 1,00 a 0,80, porque suben alertas normales de nivel alto. La
severidad se muestra en su columna y se puede filtrar.

**Lo que agrupar no resuelve:** saber si una consulta DNS repetida es maliciosa. La misma regla (dominios `.biz`) salta por
el ataque en `harrison` y por el dominio de la propia empresa en `wheeler`. Para eso hace falta mirar el volumen y la forma
de las consultas, que es el patrón P4, fuera del MVP.

**Datos de Windows.** Los autores del artículo publican tres conjuntos de alertas de Sigma con etiqueta en cada una, 3,3 MB
en total, en [su repositorio](https://github.com/962012d09b/cats):

- **DEDALE:** 27 días, 1.819 alertas y 51 de ataque, sin técnicas ruidosas. Incluye movimiento lateral entre equipos
  Windows, como P2. La [licencia](https://dedale.inria.fr/download.html) permite usarlo y redistribuirlo citándolo.
- **SOCBED** (172 alertas) y **APT29, escenario 2** (13.861). Se usarían solo en local: el repositorio no declara licencia.

Las cifras por alerta ya están publicadas; las filas agrupadas, no. Esa sería la parte nueva.

### Pasos

- **5a.** Protocolo para Windows y las filas agrupadas, antes de medir: ✅ 20-12-2026, en
  `scoring/protocolo-filas-windows.md`.
- **5b.** Descargar los tres conjuntos y medir: **parado sin medir el 20-12-2026.** El código reproduce las nueve cifras
  publicadas, pero DEDALE solo da 3 días de ataque con alertas y hacían falta 6. Por filas, Windows queda sin validar.
  Javier pidió probar los dos órdenes: en DEDALE, como exploración, la variedad da 0,95 y la severidad 0,63, y agrupar no
  esconde ningún ataque.
- **5c.** Las filas en la base de datos y en la API, con los dos órdenes: ✅ 20-12-2026. Detalle abajo.
- **5d.** La lista en el portal, dentro de F8: ✅ 20-12-2026. Detalle abajo.

### Paso 5c: la lista de alertas

**La lista se puede ordenar de las dos formas, y empieza por variedad.**

| Pieza | Qué hace |
|---|---|
| `tfg.alert_rows` | Tabla nueva con una fila por regla, equipo y episodio |
| `scoring/cargar_alertas.py` | La rellena con la misma definición del protocolo. Se puede repetir sin duplicar nada |
| `GET /api/alerts` | Devuelve las filas. `order=variety` (por defecto) u `order=severity` |

- **Filtros:** captura, nivel e incidente, con paginación como en `/api/incidents`.
- **Cada fila trae** la regla, el equipo, el nivel, la variedad, cuántas alertas agrupa, cuándo empieza y acaba, sus
  técnicas, sus incidentes y **las otras reglas que saltaron alrededor**, que son las que explican su puesto.
- **Empates:** por variedad desempata la severidad, y al revés. Hace falta sobre todo en la severidad, que solo tiene 5
  valores para 1.040 filas; la variedad tiene 696.
- **No se toca** la puntuación de incidentes ni sus rutas.

**Lo que se ha visto con las alertas propias:** 6.927 alertas quedan en 1.040 filas, y 196 pertenecen a algún incidente. Sin
filtrar, el 10 % más alto por variedad sale de solo 2 de las 128 capturas: un equipo que ejecutaba pruebas de ataque una tras
otra. Es correcto, pero tapa al resto, así que **el portal debería abrir la lista por captura**.

**Comprobado el 20-12-2026** con la API levantada: las 6.927 alertas están en las 1.040 filas, los dos órdenes coinciden con
el código del protocolo, repetir la carga no duplica nada y pasan las pruebas de `scoring` y `api`.

**Límite visto al usarla: dentro de un equipo, la variedad casi empata.** En la máquina virtual atacada, las primeras filas
van de 30,0 a 29,9, y una regla de nivel medio queda delante del volcado de credenciales por centésimas. La variedad dice qué
equipo y qué momento mirar; para elegir entre sus filas sirve más la severidad. Importa porque 106 de las 128 capturas
tienen un solo equipo.

**Redondear la variedad y desempatar por severidad no lo arregla:** en AIT el AUC por filas baja de 0,97 a 0,90
(`scoring/exploracion.py`, apartado 5). Es mejor resolverlo en cómo se muestra, dentro del paso 5d.

### Paso 5d: la lista en el portal

Sección nueva **Alertas** (`/alertas`), la primera del portal que lee la API.

- **Se abre por captura**, en APT29 día 1, y por variedad. «Todas las capturas» solo sale si se pide.
- **El casi empate se dice.** Si las primeras filas son del mismo equipo y no hay ni una regla de diferencia entre ellas, un
  aviso lo explica y manda a mirar el nivel, que tiene su columna, su filtro y su orden. No se cambia ningún valor.
- **Cada fila explica su puesto** al elegirla: cuántas reglas saltaron en ese equipo a menos de 30 minutos, y las cinco más
  cercanas.
- **Sin la API** enseña una copia de las mismas 1.040 filas, con su fecha y el motivo, y deja volver a probar.
- **Añadido a la API:** `GET /api/alerts/datasets`, las capturas con alertas.

**Comprobado el 20-12-2026:** la copia y la API dan lo mismo en los dos órdenes y con filtros. Pasan las pruebas de la API y
del portal, y el recorrido en navegador a 1280, 1440 y 1920 píxeles.

**Pendiente en F8:** pasar de una fila a su incidente. Hoy solo dice si sus alertas son evidencia de alguno, porque la
sección Incidentes todavía no lee la API.

## NASHUA: campaña falsa

La campaña de robo de credenciales en NASHUA (APT29, día 1, `585dd855…`) **es falsa, categoría M** (ataque real, patrón
equivocado). Decidido el 20-12-2026: Javier delegó la decisión y después aprobó aplicarla. Comprobado en los eventos
originales:

- El plan de emulación no tiene robo de credenciales en ese equipo. La orden que llega por WinRM es
  `Get-Process -IncludeUserName`, para ver qué usuarios tienen sesión (paso 8.A).
- Ese proceso abre **120 procesos en un segundo, una vez cada uno y con el mismo permiso** (`0x1f3fff`). LSASS es uno más.
- La «limpieza» es `Explorer.EXE` borrando `RunMRU` casi cinco minutos después.
- `c3787879…`, ya marcada M en F3, muestra el mismo recorrido por todos los procesos.
- Las dos campañas de P2 que usan la misma alerta siguen siendo reales: el salto por WinRM ocurrió.

**Qué cambia:**

| Cifra | Antes | Ahora |
|---|---:|---:|
| Precisión de F3 por campaña | 0,67 (37 de 55) | 0,65 (36 de 55) |
| AUC de la puntuación de incidentes | 0,68 | 0,65 |
| AUC de la severidad | 0,58 | 0,58 |
| AUC de la puntuación dentro de P1 | 0,85 | 0,76 |

La conclusión de F6 es la misma: no se demuestra que la puntuación ordene mejor que la severidad.

**La transición en los dos sentidos de P1 pierde su argumento.** Se adoptó para recuperar NASHUA. Se ha rehecho P1 sobre
ClickHouse con y sin ella (coincide con las 38 campañas publicadas de v1 y las 41 de v2):

- **Solo añade una campaña en todo el corpus, la de NASHUA.**
- En la máquina virtual propia suma 2 evidencias de 19, y la campaña sale igual sin ellas.
- No hay ningún caso en que haga falta para detectar un robo real.

**El patrón no se toca.** Que la limpieza llegue después del robo es un orden razonable, y quitarla ahora sería ajustar con
datos ya vistos: subiría la precisión a 36 de 54 sin demostrar nada. Se revisará si se hace una v3 (opción C), con capturas
nuevas.
