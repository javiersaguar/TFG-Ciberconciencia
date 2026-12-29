# E3 · Detección mixta: dos modelos junto al motor

**Plan del 28-12-2026.** Javier ha confirmado el orden y los modelos; quedan [cuatro decisiones](#qué-decide-javier). No se ha descargado ningún
modelo, ni creado ninguna clave, ni enviado ningún dato. La línea principal es la idea de Javier: un modelo rápido vigila lo que el motor no
marca y uno grande investiga lo sospechoso. [Del hueco a la regla](e3-del-hueco-a-la-regla.md) la completa, como trabajo extra: convierte en
reglas lo que esos modelos encuentren. Qué datos y modelos se comparan, cuánto cuestan y qué equipo hace falta está en [datos, modelos y
equipo](e3-datos-y-modelos.md). El primer protocolo queda en el commit `634f1dd`.

## La idea

1. **Motor.** La [v4](v4-sistema.md) sigue igual: da alertas, campañas y señales que no llegan a alerta.
2. **Vigía.** Un modelo rápido, tipo Jev, lee una ficha de cada proceso que hace algo nuevo y dice si merece una segunda mirada.
3. **Analista.** Un modelo grande, tipo GPT-OSS-20B, investiga solo lo que le pasa el vigía. Dice si es un ataque, con qué registros lo prueba y
   qué medida tomaría.
4. **Persona.** Ve el hallazgo aparte de las alertas, con sus pruebas, y decide.

```
             ┌─► 1. Motor v4 ── alertas y campañas ────────────────────────► 4. Persona
 registros ──┤         │ señales                                                  ▲
             │         ▼                                                          │
             └─► lo nuevo ─ficha─► 2. Vigía ─sospecha─► 3. Analista ─hallazgo y medida
                                   décimas de segundo   segundos    │
                                                                    └─ confirmado ─► regla nueva
```

**La pregunta:** ¿cuántos ataques que el motor no ve recuperan dos modelos encendidos a su lado, con cuánto ruido, y cuántos más que un programa
sin modelo?

## ¿Es viable?

**Sí. Caben el volumen, el retraso y el coste. Lo que falta por demostrar es que no haga demasiado ruido.** Medido el 28-12-2026 sin modelos: se
aprende lo normal de los primeros días de cada red y se vigilan los siguientes.

| | COMISET, red real de 13 equipos | DEDALE, red de guiones de 30 | ¿Cabe? |
|---|---|---|---|
| Registros por equipo y hora | Unos 100.000, casi todos accesos entre procesos | Unos 30.000 | No: un modelo no puede leerlo todo |
| Procesos creados por equipo y hora | 19 | 121 | |
| **Fichas por equipo y hora, solo lo nuevo** | **3,7** | **39** | **Sí** |
| Peor minuto de toda la red | 51 fichas | 87 fichas | Sí: a 0,3 segundos cada una, 26 segundos |
| Casos por hora para el analista, en toda la red | 2 | 57 | Sí: a 15 segundos cada uno, 14 minutos |
| Coste de los dos modelos para toda la red | Menos de 1 céntimo de dólar por hora | Como mucho 15 céntimos por hora | Sí |
| **Fichas normales que pueden acabar en aviso** | **1 de cada 61** | **1 de cada 652** | **Es lo que decide el ensayo** |

La última fila sale de no pasar de 0,06 avisos falsos por equipo y hora, el ruido que ya hace la v4 en COMISET. Con 30 equipos y ocho horas
serían unos 14 al día.

- **A los modelos les llegaría la mayor parte de lo que el motor no ve.** De las 13 acciones de APT29 sin alerta, la ficha de **12**. Falta
  `8.C.1`, un inicio de sesión remoto que no deja proceso. De los [ataques de prueba](#qué-se-prueba) en los que el motor ya no avisa de ese
  proceso, entre el **61 % y el 69 %**. Casi todo lo que falta es PowerShell. Es un techo: que le llegue no quiere decir que lo reconozca.
- **Con los errores publicados, en COMISET cabría y en DEDALE no.** El rápido se equivoca en el 4,9 % de lo normal
  ([Jev-IDS](https://arxiv.org/abs/2610.01079)) y el grande quita nueve de cada diez avisos falsos ([Canale](https://arxiv.org/abs/2611.33470),
  en una simulación). Quedarían 0,02 avisos por equipo y hora en COMISET y 0,19 en DEDALE, el triple de lo que cabe.
- **Con esas mismas cifras se recuperaría entre el 25 % y el 36 % de los ataques de prueba.** Orienta, no promete, porque ninguna sale de
  registros de Windows.
- **En APT29 completaría las campañas, no las descubriría.** El motor ya las abre. Lo que hoy pasa entero sin verse son 6 de las 110 capturas de
  ataque. Ahí la ganancia sería más clara, pero son pocas.

## Qué hay parecido

| Trabajo | Qué hace | Qué ha medido | Qué nos enseña |
|---|---|---|---|
| [Microsoft, DTDA](https://arxiv.org/abs/2605.20896), 2026 | **El más cercano.** Un agente siempre en marcha revisa incidentes abiertos, encuentra lo que las alertas no cuentan y propone cómo remediarlo | Acierta el 80,1 % de 1.088 alertas valoradas por clientes. 28 minutos y 2,04 dólares por incidente | Parte de un incidente ya abierto: si nada saltó, no mira |
| [Datadog, Mambark](https://www.datadoghq.com/blog/ai/ai-security-detection-pipeline), 2026 | Un modelo pequeño puntúa cada registro y sube los más raros a un agente | Suben 10.000 de 10.000 millones al día | Por etapas se puede con volúmenes enormes. No lo compara con reglas |
| [Elastic](https://www.elastic.co/security-labs/agentic-soc-alert-triage-alertzero), 2026 | Un agente investiga, enseña lo que las reglas no cubrían y redacta una. La aprueba una persona | No se ha encontrado ninguna medida | Ya existe como producto |
| [Jev-IDS](https://arxiv.org/abs/2610.01079), 2026 | Jev como detector en tráfico de red | F1 de 0,856, frente a 0,880 de un modelo grande, que tarda al menos seis veces más | Propone pasar lo dudoso a otro modelo y lo deja para el futuro |
| [IDS en la nube](https://arxiv.org/abs/2605.15889), 2026 | Un clasificador decide y solo lo dudoso sube a un modelo grande | Sube el 7,4 % de los eventos. F1 de 96,5 en red y de **60,4 en equipos** Linux | En equipos es mucho más difícil que en red |
| [Canale](https://arxiv.org/abs/2611.33470), 2026 | Un modelo filtra las alertas de las reglas, en una red simulada | Quita el 90 % de las falsas, pero **borra entre el 31 % y el 44 % de los ataques** | Los modelos solo pueden sumar |
| [Lin et al.](https://arxiv.org/abs/2404.13402), DSN 2024 | Un modelo entrenado con las órdenes de una empresa | Ve intrusiones que un detector comercial no vio, con un 83 % de acierto | Un modelo puede ver lo que las reglas no. Aprendió de 30 millones de órdenes |
| [SHIELD](https://arxiv.org/abs/2507.10873), 2025, y [ProvAgent](https://arxiv.org/abs/2603.09358), 2026 | Un modelo clásico criba y otro grande investiga | Registros de equipos, sobre todo de DARPA | Las dos etapas funcionan. No llevan al lado un motor de reglas |
| [Hammar et al.](https://arxiv.org/abs/2508.05188), 2025 | Un modelo mediano propone cómo responder a un incidente | Recuperación hasta un 22 % más corta que con modelos mucho mayores | Genera varias medidas y descarta las que parecen inventadas |

Citas, código y datos de cada uno, en [otra tabla](e3-datos-y-modelos.md#qué-publica-cada-trabajo).

**Qué sería nuevo.** Microsoft, Datadog y Elastic lo tienen en producto o en pruebas, con datos que nadie más puede repetir. **No se ha
encontrado** un trabajo que, con registros de Windows y un motor de reglas Sigma en marcha, mida qué añade cada etapa, empiece donde no hay
ninguna alerta, lo repita en otra red y se pueda reproducir. La búsqueda no es exhaustiva: se repite antes de afirmarlo en la memoria.

**Qué ha cambiado en el diseño por haberlos leído:**

- **El analista investiga, no clasifica.** En Microsoft, juzgar fila a fila se queda en un F1 de 0,52. Buscar pruebas llega a 0,78 con el mismo
  modelo.
- **Los modelos solo suman.** Ninguno cierra, baja ni oculta una alerta del motor.
- **Se mide escondiendo ataques.** Microsoft quita las alertas de una fase y mira si el agente las recupera, en 10 incidentes. Aquí hay 234
  casos, de 61 huecos.
- **Las señales del motor se prueban con y sin.** Microsoft le quita las alertas al agente para que no dé por hecho que hay un ataque.
- **La respuesta tiene un formato obligatorio.** En [un ensayo de 2026](https://arxiv.org/abs/2608.19938), GPT-OSS-20B solo contestó bien formado
  en 22 de 75 casos.

## Cómo funciona

### La ficha y el filtro

- **Una ficha por proceso:** quién lo lanzó, su orden, sus conexiones, sus ficheros, sus cambios en el registro y las señales del motor.
- **Solo si trae algo nuevo:** una palabra que esa red no había enseñado. Lo ya preguntado no se repite.
- **Mirar solo el arranque no basta.** Se quedan fuera 10 de las 51 acciones de APT29. Con las conexiones, los ficheros y el registro solo faltan
  dos. Añadir todo lo demás no recupera ninguna.
- **PowerShell necesita ficha propia.** Muchos de sus registros no dicen qué proceso los escribió. Con ella, los ataques de prueba que llegan al
  vigía pasan del 61–69 % al **85–98 %**. Pero ninguna de las dos redes trae PowerShell normal, y los tres conjuntos descargados después apenas
  añaden unos 140 guiones: su ruido solo se podrá medir con una sesión propia.
- **Se puede afinar sin modelos.** En DEDALE, tres de cada cuatro palabras nuevas parecen nombres al azar, casi todos de ficheros temporales del
  navegador. Se cambian por «nombre al azar»: el modelo lo ve, pero no se le pregunta otra vez por cada uno.
- **Nada que delate la respuesta:** ni el título de la regla, ni la técnica, ni el nombre de la captura, del equipo o del usuario, ni campos que
  solo existan en el laboratorio.

### El vigía

- **Una pregunta cerrada,** con su probabilidad: ¿merece una segunda mirada? El corte se fija con COMISET y no se mueve al pasar a DEDALE.
- **Puede hacer falta entrenarlo.** En [un ensayo con registros de Windows](https://arxiv.org/abs/2606.18190), tres modelos pequeños pasaron de
  acertar un 8 % a más del 90 % al afinarlos. Se haría con capturas que no estén en el examen, y solo si sin afinar no llega.

**Candidatos.** Jev 1.16 por API, que paga Javier, frente a modelos abiertos: H2O Lightning, Decider Flash y StartLux, de 4B, en el portátil, y
Decider 27B por API o en un equipo prestado. Primero una clasificatoria fuera del examen, y al examen pasan solo Jev y el mejor abierto. Laya
queda fuera: cambia de respuesta al reordenar las opciones. [Tabla con puntos, licencias, tamaños y
coste](e3-datos-y-modelos.md#el-modelo-rápido-jev-frente-a-los-demás).

### El analista

- **Recibe** la ficha y la media hora anterior de ese equipo. Nada posterior: en directo todavía no existiría. Puede hacer hasta tres consultas
  de lectura para buscar pruebas a favor y en contra.
- **Devuelve** un formulario: ataque, normal o no se sabe; los registros que lo prueban; la técnica, y una medida.
- **La medida sale de una lista cerrada,** la del catálogo de la demo (D4): preservar evidencias, reforzar la supervisión, aislar el puesto,
  separar redes, restringir la cuenta o proteger el servidor. También puede no proponer ninguna. **Nada se ejecuta:** la aprueba una persona.
- **Un programa revisa la respuesta.** Los registros citados existen y son del caso, y la medida está en la lista. Si falla, se pregunta otra
  vez. Si vuelve a fallar, cuenta como fallo y no se enseña.
- **GPT-OSS-20B no cabe en la GPU:** pesa 12 GB. Va por API, con los proveedores de TrazIA-3D: OpenRouter primero y Groq de repuesto
  ([precios](e3-datos-y-modelos.md#el-modelo-grande-por-api)). Si hay equipo prestado, se compara con el mismo modelo en local.

### Cómo se combinan con el motor

- **Del motor a los modelos.** Las señales que no llegan a alerta van en la ficha, y las campañas abiertas, en el caso del analista.
- **De los modelos al motor.** El hallazgo entra como una señal más, con su origen escrito. Puede completar una campaña que el motor ya tiene
  abierta. **Nunca abre una él solo.**
- **El motor no espera.** Los modelos van aparte, con una cola limitada. Si se llena o se caen, el motor da las mismas alertas a la misma
  velocidad.

## Qué se prueba

**Ataques de prueba, la medida principal.** Se apagan las reglas que veían un ataque, y también las demás que avisan en sus mismos registros.
Después se mira si los modelos lo recuperan. Son **83 huecos** en 98 capturas: 486 casos. En 252, el motor sigue avisando de otra cosa en el
mismo proceso, así que una persona ya iría a mirar: se cuentan aparte. **El examen son los otros 234 casos, de 61 huecos** ([cómo se
buscan](v4-marcador.md#los-ataques-de-prueba)). Cuatro de esos huecos, con 38 casos, salen solo de reglas propias, escritas mirando esas mismas
capturas: se dan también por separado.

| Variante | Qué enseña |
|---|---|
| Motor solo | El punto de partida: no avisa de nada que se sepa de ese proceso |
| **Motor y rareza, sin modelos** | **Lo que hay que superar,** con el mismo número de casos |
| Motor y vigía | Si basta con el rápido |
| Motor, rareza y analista | Si hace falta el rápido cuando ya hay uno grande |
| **Motor, vigía y analista** | **La idea completa** |
| La idea completa, sin señales del motor en la ficha | Si el motor ayuda a los modelos o los condiciona |

- **Ataques reales que hoy se escapan:** las 13 acciones de APT29 y 6 capturas enteras. Son pocos: enseñan el beneficio, no lo demuestran. En
  APT29 se dará siempre por separado lo que ve el motor, 38 de 51, y lo que añaden los modelos.
- **Ruido:** COMISET, parte de ajuste, y DEDALE, semanas 1 y 2.
- **Medida propuesta:** Javier fija antes, en una tabla, cuáles valen para cada tipo de ataque. Se cuenta si la propuesta está entre ellas.
- **También se anotan** los segundos desde el registro hasta la propuesta (p50 y p95), el coste, las respuestas válidas, si lo citado prueba lo
  dicho, si contesta igual al repetir y qué habría dicho el analista de los ataques que el vigía descarta.
- **Qué se podrá afirmar.** Los casos de un mismo hueco se parecen, así que cuentan los huecos. Con 61, una proporción del 50 % se conoce, en el
  mejor caso, con unos 13 puntos de margen. Si dos variantes se separan menos, se dirá que no se distinguen.

**Cuándo parar:**

- **La rareza empata con el vigía:** se queda la rareza, y solo se usa el modelo grande.
- **El ruido no baja de 0,06 en DEDALE:** no hay vigilancia en directo. Los modelos se usan solo alrededor de una campaña abierta, como hace
  Microsoft.
- **El analista borra más ataques que ruido:** los casos del vigía van directos a la persona.

## Reglas del ensayo

- **Todo fijado antes de medir:** motor, modelos, instrucciones, casos y medidas. Un resultado malo se publica igual.
- **Las instrucciones se ajustan fuera del examen:** con casos inventados y con capturas que no están entre los 83 huecos.
- **Se guarda cada respuesta** con su modelo, versión y fecha. Las cifras se repiten sin volver a preguntar.
- **Tres repeticiones,** porque un modelo no siempre contesta igual. En el vigía se cambia además el orden de las opciones.
- **Un registro es un dato, no una orden.** Los modelos solo leen. Se prueba con órdenes que llevan instrucciones escondidas: como mucho engañan
  al modelo, nunca borran una alerta del motor.
- **«Sin datos» no es «es normal».** Los modelos pueden abstenerse.

## Orden de trabajo

| Paso | Modelo | Cerrado cuando |
|---|---|---|
| ~~**E0.1** · Fijar la v4 y construir el banco de pruebas~~ | No | **Hecho:** [una sola orden](v4-marcador.md) apaga reglas y mide ataques, ruido y campañas |
| ~~**E1.10** · Órdenes disfrazadas~~ | No | **Hecho:** el motor mira también [la orden limpia](v4-ordenes.md). Siguen todas las campañas correctas y el ruido no sube |
| **E3.0** · Lista de huecos reales | No | Las capturas que nadie ve están revisadas registro a registro |
| **E3.1** · La ficha, el filtro y el punto de acceso a los modelos | Simulado | Cambiar de modelo es cambiar un ajuste, y el protocolo está fijado en el repositorio |
| **E1.5, E1.7 y E1.8** · Rareza, secuencias y riesgo | No | Está medido lo que se consigue sin modelos |
| **E3.2** · El vigía | Sí | Se sabe si gana a la rareza |
| **E3.3** · El analista y sus medidas | Sí | Las seis filas de la tabla, medidas |
| **E3.4** · En directo | Sí | APT29 pasa a su velocidad real y cada hallazgo sale en el portal, aparte de las alertas |
| **E3.5** · [Del hueco a la regla](e3-del-hueco-a-la-regla.md) | Sí | Se sabe cuánto de lo que ven los modelos cabe en reglas |
| **E3.6 y E1.9** · Prueba final | Sí | Hecha una sola vez |

**Fechas.** E3.0 cabe antes del 8 de enero. Enero es de exámenes y de la revisión a ciegas, y el MVP, del 1 al 5 de febrero. Los modelos
empiezan después. Si falta tiempo, se quedan E3.2 y E3.3.

**Un detalle de E3.1.** El evento normalizado no guarda el identificador único del proceso (`ProcessGuid`). En las pruebas se lee del registro
original. Para E3.4 hay que añadirlo a la v4. La v2 no se toca.

**Para la demo.** Un paso del ataque pasa sin alerta. El vigía lo marca, el analista lo explica con sus registros y propone aislar el puesto, y
la persona lo aprueba en el simulador. Con las respuestas guardadas funciona sin conexión.

**Opcional, si sobra tiempo:** ordenar las alertas de otro motor con un modelo, la vía A del primer protocolo.

## Qué no va a demostrar

- **Un ataque de prueba es un ataque que alguien ya sabía ver.** Mide si los modelos suplen a la regla que falta, no si descubren algo que nadie
  conoce.
- **Casi todas las capturas son de laboratorio,** y los modelos pueden haberlas leído: son públicas. Un ataque propio, grabado después, sería la
  mejor prueba.
- **DEDALE son guiones.** Nadie administra equipos ni instala programas, así que su ruido no es el de una empresa.
- **17 de los 83 huecos miran registros sin ejemplos normales,** sobre todo PowerShell. Ahí el filtro lo da todo por nuevo y el ruido no se puede
  medir.

## Qué decide Javier

1. ~~El orden: primero los dos modelos en directo y después las reglas.~~ Confirmado el 28-12-2026. Las reglas van como trabajo extra.
2. **¿Cuánto ruido se acepta?** Recomendado: 0,06 avisos falsos por equipo y hora, lo mismo que hace hoy la v4.
3. ~~Los modelos.~~ Confirmado el 28-12-2026: el grande por API, y el rápido, comparando Jev de pago con otros más baratos o locales. Topes
   propuestos: 15 y 10 dólares.
4. **¿Una sola prueba final para E1 y E3?** Recomendado: sí. Usa DEDALE, semanas 3 y 4, la única campaña larga de Windows sin abrir. Solo se
   puede abrir una vez y no trae PowerShell.
5. ~~Las descargas.~~ Hechas el 28-12-2026: SOCBED, evtx-baseline y ATLASv2 ([qué traen](datos-en-disco.md#los-tres-conjuntos-del-28-12-2026)).
6. **¿Se espera al 5 de febrero** para usar modelos (riesgo R15 del [ROADMAP](ROADMAP.md))? Recomendado: sí. Lo anterior no los necesita.
7. **¿Otra sesión de laboratorio en Windows?** Recomendado: después del MVP, y ahora con más motivo. Daría un ataque que ningún modelo conoce y,
   con unas horas de administración normal, el ruido de PowerShell que no trae ningún conjunto descargado.

## Fuentes

- **Trabajos parecidos.** Los de la tabla. Además, un diseño que coincide en quién decide, sin medidas:
  [HOLDFAST](https://arxiv.org/abs/2612.31458), 2026. El modelo planea, un programa comprueba y una persona aprueba.
- **Cuánto fallan los modelos grandes con registros de equipos.** [HIDBench](https://arxiv.org/abs/2605.21773) y
  [AuditBench](https://arxiv.org/abs/2606.10281), 2026. En el segundo, cinco modelos marcaron por error entre el 8 % y el 80 % de los fragmentos
  normales.
- **Cuánto acierta Jev.** [Evaluación independiente](https://arxiv.org/abs/2609.37647) con 37 conjuntos: sus probabilidades sirven para decidir
  qué sube, pero el corte hay que ajustarlo en cada tarea.
- **Por qué manda el ruido.** Axelsson, ACM TISSEC, 2000 ([10.1145/357830.357849](https://doi.org/10.1145/357830.357849)).
- **Precios y licencias.** Catálogo público de Vercel y fichas de Hugging Face, 28-12-2026. Jev cuesta 0,042 dólares por millón de *tokens*, que
  es lo que usa la tabla, con 1.500 por ficha. La versión 1.16 está a mitad de precio hasta el 31-12-2026. En cada caso del analista se cuentan
  6.000 *tokens* de entrada y 800 de salida, y sube el 4,9 % de las fichas.
- **Los 15 dólares.** Unas 1.200 investigaciones por variante, contando los 486 casos de ataque, con tres variantes y tres repeticiones. Salen
  entre 3 y 14 dólares, según el proveedor.
- **Cómo se ha medido el volumen.** COMISET, 709 horas de equipo desde el 2 de julio de 2022. DEDALE, 300 horas de la segunda semana. Se cuenta
  una ficha por proceso y hora, con todo lo que hace. Si en directo se pregunta al arrancar y otra vez con lo que haga después, serían como mucho
  4,4 y 58,5.
- **Cómo se ha medido lo que llega.** En los 234 casos del examen, el 69 % sale si la red solo conoce COMISET, y el 61 %, si además conoce las
  demás capturas. En los 486 serían el 83 % y el 74 %, las cifras que daba antes este documento: contaban también los casos en los que el motor
  sigue avisando. Lo que se recuperaría, entre el 25 % y el 36 %, multiplica los dos primeros porcentajes por el 74,7 % de ataques nuevos que ve
  Jev-IDS y por el 56–69 % que no borra Canale.
- **Medidas propias.** [Registros y ruido](v4-registros.md) y [sistema](v4-sistema.md). Los ataques de prueba ya se repiten con el
  [marcador](v4-marcador.md). Lo demás son pruebas sueltas: E3.1 las convierte en órdenes.
