# E3 · Detección mixta: del hueco a la regla

**Plan del 28-12-2026, pendiente de Javier.** No se ha descargado ningún modelo ni creado ninguna clave. Sustituye al primer protocolo, que queda
en el commit `634f1dd`, y recoge lo que había que cerrar antes de empezar.

## La idea

1. **Buscar.** Un modelo rápido lee lo que el motor no ha marcado y señala un hueco: una acción de ataque sin alerta.
2. **Escribir.** Un agente escribe una regla Sigma, o una secuencia de varias, para verla la próxima vez.
3. **Juzgar.** El propio motor, la [v4](v4-sistema.md), la prueba. Si falla, le enseña dónde y el agente la corrige.
4. **Aprobar.** Javier la lee y decide si entra.

```
 lo que rodea a una             ┌────────── contraejemplos ─────────┐
 campaña o es raro              ▼                                   │
 ───────► 1. Buscar ──hueco──► 2. Escribir ──regla──► 3. Juzgar ─no─┘
          modelo rápido        agente                 motor v4
                                                          │ sí
                                                          ▼
                                                      4. Aprobar ──► v4
```

**La pregunta:** ¿puede un agente convertir un ataque que el motor no vio en una regla que vea otros ataques que nadie le enseñó, sin hacer ruido
en una red que no conoce? Y, si puede, ¿lo hace mejor que un programa sin modelo?

**Qué cambia.** Antes, el modelo dejaba una opinión en una lista de revisión. Ahora deja una regla, y eso mejora el motor:

- **Cuenta de verdad.** Da alertas y puede completar una campaña, como cualquier otra.
- **El modelo no tiene que estar en marcha.** Ni GPU, ni conexión, ni pago por petición. Y mientras se vigila no hay modelo al que engañar con un
  texto escondido en una orden.
- **Se lee, se corrige y se retira.**
- **Se mide sin esperar a nadie.** El veredicto lo da el motor, en segundos.

## Por qué así

Medido el 28-12-2026 con la v4, sin modelos.

- **APT29 ya no sirve para decidir.** Quedan 13 de 51 acciones sin alerta. Siete tienen una señal, y con las otras seis habría que acertarlas
  todas para distinguir la mejora del azar.
- **Los huecos se pueden fabricar.** Se apaga una regla, se enseña una captura en la que saltaba y se examina en las demás. Salen **83 huecos**
  con 98 capturas de ataque. En 33 de ellos APT29 hace de examen: se enseña otra captura y se mira si la regla nueva ve APT29.
- **El rival no es copiar, es un programa sencillo.** Uno de veinte líneas se queda con las palabras del ataque que la actividad normal de
  COMISET nunca trae, como hace [yarGen](https://github.com/Neo23x0/yarGen) con ficheros. Sin ningún modelo ve el **63 %** de los demás ataques,
  y copiar, el 9 %. Pero una de cada cinco de sus reglas hace ruido en DEDALE, una red que no conoce. Sin contar esas, se queda en el **46 %**.
  Medido en los 55 huecos con actividad normal en las dos redes.
- **Ahí puede aportar un modelo,** si trae nociones de qué es normal en otras redes y de qué parte de un nombre es casualidad. En los ficheros,
  donde el nombre cambia cada vez, el programa solo ve el 20 %.
- **Corregir por los dos lados ya funcionó a mano.** De los once borradores del segundo bloque de E1.4 se corrigieron diez: ocho se quedaban
  estrechos, siete saltaban en lo normal y cinco tenían los dos fallos ([tabla](v4-reglas-propias.md#qué-se-cambia-respecto-a-los-borradores)).
- **El motor es un juez rápido.** Probar una regla contra 18.638 procesos normales tarda 0,07 segundos.
- **Un modelo leyendo todo haría demasiado ruido.** Para no pasar de las 0,06 alertas por equipo y hora de la v4, solo podría equivocarse en uno
  de cada 245 procesos en COMISET y en uno de cada 2.000 en DEDALE, que crean 14,7 y 122,2 por equipo y hora. En AuditBench, cinco modelos
  grandes marcaron por error entre el 8 % y el 80 % de los fragmentos normales.
- **Lo que falta está cerca de lo que ya se ve.** Las 13 acciones caen a menos de 15 minutos de una campaña abierta en el mismo equipo. En las 81
  capturas de actividad normal o de control no se abre ninguna, así que ahí no habría nada que leer. *Límite:* las grabaciones de APT29 son
  cortas, y en ese margen también cae el 93 % de sus procesos.

**De dónde salen los 83.** Hay 151 reglas que saltan en dos o más capturas de ataque. Las que saltan en las mismas cuentan como una: 113. Se
quitan 30 en las que bastaría con copiar la orden del ataque.

## Qué hay publicado y qué sería nuevo

| Ya se ha hecho | Dónde | Qué deja abierto |
|---|---|---|
| Escribir reglas y corregirlas con tráfico normal | Red. [Yamamoto y Katsurai](https://arxiv.org/abs/2608.22889), CIKM 2026: 81,5 % de detección, y 41,3 % sin corregir | Si la regla ve variantes del ataque: lo dejan para el futuro |
| Corregir también con tráfico de ataque | Red. [GenTI](https://arxiv.org/abs/2606.05844), 2026 | Cuánto aporta cada lado |
| Partir de ataques que se escaparon | Web. [GenWebSec](https://arxiv.org/abs/2612.04641), 2026 | Registros de equipos y secuencias |
| Apagar una regla humana y comparar | Correo. [Bertiger et al.](https://arxiv.org/abs/2509.16749), CAMLIS 2025 | Con un solo ejemplo salen estrechas: en una, 31 aciertos frente a 756 |
| Pasar a reglas lo que ve el modelo | Web. [VibeWAF](https://people.cs.vt.edu/djwillia/papers/agenticos26-vibewaf.pdf), 2026: resuelven solas el 88 % de las peticiones | La precisión baja a 0,74, frente a 0,92 de las reglas de expertos |
| Escribir reglas Sigma | Equipos. [SIGMERGE](https://www.usenix.org/conference/usenixsecurity26/presentation/cai), USENIX Security 2026 | Parte de un informe, no de un ataque que se escapó |

**No se ha encontrado** un trabajo que, con registros de Windows, parta de un ataque que el motor no vio, corrija la regla por los dos lados
midiendo qué aporta cada uno y la examine en otras grabaciones, en otra red y en campañas de varias etapas. La búsqueda no es exhaustiva: se
repite antes de afirmarlo en la memoria.

## Qué se prueba

El resultado cabe en tres números: huecos que se encuentran, huecos que acaban en una regla y ataques nuevos que ve esa regla.

### E3.2 · Escribir y juzgar: el experimento principal

En cada hueco se apagan las reglas que veían el ataque. El agente recibe **una** captura, escribe la suya y se examina con las demás.

| Variante | Qué recibe | Qué enseña |
|---|---|---|
| Copiar el ataque | El ataque | El suelo: ve el **9 %** (medido) |
| **Programa sin modelo** | El ataque y la actividad normal | **Lo que hay que superar: el 46 %** (medido) |
| Una sola llamada | El ataque | Qué sabe hacer el modelo solo |
| Juez por un lado | También los registros **normales** en los que su regla salta | Lo que ya funciona en redes |
| **Juez por los dos lados** | También el mismo ataque, **reescrito**, que se le escapa | **Lo nuevo** |
| Las reglas apagadas | | El techo: 100 %, porque de ellas salen los casos |

- **Medida principal: cobertura útil.** De los ataques de las demás capturas, cuántos ve la regla nueva, en el mismo registro o en otro del mismo
  proceso. Cuenta cero si el juez no la acepta o si pasa de 0,01 alertas por equipo y hora en DEDALE, que ni el agente ni el juez han visto.
- **También se anotan** las campañas que se recuperan, las vueltas, el coste, el parecido con la regla apagada y si la regla salta en capturas de
  otros ataques.
- **Se espera** que el agente gane al programa donde los nombres cambian, que corregir solo con lo normal quite ruido y estreche la regla, y que
  el segundo lado recupere lo perdido. Son hipótesis.
- **Qué se podrá afirmar.** La medida principal sale de esos 55 huecos. Distingue diferencias de 17 a 26 puntos, según cuántos cambien de
  resultado. En redes, quitar la corrección cuesta 40. Si dos variantes se separan menos, se dirá que no se distinguen. Los otros 28 huecos se
  cuentan aparte.

### E3.3 · Huecos reales: lo que gana el motor

La mejor variante escribe reglas para lo que la v4 no ve hoy: las 13 acciones de APT29 y unas 15 capturas de otros ataques. Se cuenta cuántas
acaban en una regla aceptada. El programa sin modelo también escribe las suyas: si una vale, entra igual. Son pocos y ya se conocen: enseñan el
beneficio, no lo demuestran.

### E3.4 · Buscar: ¿encuentra el modelo los huecos solo?

Lee el **resumen de un proceso**: quién lo lanzó, su orden, sus ficheros, sus conexiones y su PowerShell. Solo los que rodean a una campaña
abierta y, medidos aparte, los raros. Se compara con la rareza (E1.5) y el riesgo (E1.8), que no usan modelos, **con el mismo número de
revisiones**.

### E3.5 · ¿Hace falta dejar el modelo en marcha?

De los ataques que el modelo reconoce leyendo en directo, ¿cuántos ven también las reglas que salieron de él? Si son casi todos, el modelo solo
hace falta para aprender. Si no, la diferencia dice qué ataques necesitan uno encendido, con qué coste y con qué retraso.

### E3.6 · Prueba final, una sola vez

Es la misma que E1.9, para no abrir dos veces los mismos datos: la v2, la v4 y la v4 con las reglas nuevas, en DEDALE, semanas 3 y 4, y en la
parte de comprobación de COMISET. Después, la reserva de Windows en E7. Como lo que se examina son reglas, ningún modelo llega a ver esos datos.
CAM-LDS y AttackMate no sirven aquí: son de Linux, la v4 solo lee Windows y siguen reservadas para E2.

## El juez

Es el motor con las condiciones de E1.4. No opina ningún modelo.

| Comprueba | Si falla, devuelve |
|---|---|
| La regla es válida y mira un registro que existe | El error |
| Salta en el ataque enseñado | La condición que no se cumple |
| No lleva nombres, direcciones ni usuarios del caso, ni campos del recolector | Cuál sobra |
| Como mucho 0,01 alertas por equipo y hora en actividad normal | **Registros normales en los que salta** |
| Aguanta el ataque reescrito: otro nombre, extensión, mayúsculas o separadores | **La versión que se le escapa** |
| Siguen las 53 campañas correctas y no se abre ninguna en actividad normal. Solo al final: tarda unos tres minutos | Qué campaña cambia |

- **Nunca ve el examen:** ni las demás capturas ni su resultado.
- **Dos redes distintas.** Juzga con COMISET, parte de ajuste, y puntúa con DEDALE, semanas 1 y 2. Para entrar en la v4 hay que cumplir en las
  dos.
- **Límites:** 17 de los 83 huecos miran PowerShell y otros registros de los que no hay actividad normal, y otros 11, el registro de Windows, la
  red o WMI, que DEDALE no trae. Además, DEDALE son guiones: nadie administra equipos ni instala programas, así que su ruido es optimista.
- **Cuántas vueltas.** Entre las tres de GenWebSec y las 13 de Yamamoto y Katsurai. Se fija con casos inventados.
- **Cómo se comprueba, sin modelos.** Tiene que aceptar las 16 reglas propias y encontrar en los borradores los fallos que se corrigieron a mano.

## Reglas del ensayo

Casi todas vienen del primer protocolo.

- **Todo fijado antes de medir:** motor, modelo, instrucciones, casos y medidas. Un resultado malo se publica igual.
- **Las instrucciones se ajustan fuera de los 83 huecos:** con casos inventados, con los 30 grupos en los que basta copiar y con las reglas que
  saltan en una sola captura.
- **Nada que delate la respuesta.** Ni el título de la regla, ni la técnica, ni el nombre de la captura, del equipo o del usuario.
- **Ni campos que solo existan en el laboratorio.** Al programa sin modelo le daban 14 puntos de más: `AccountName` lo añade el recolector de las
  capturas, y así reconocía el laboratorio, no el ataque. Esos campos se quitan antes de empezar.
- **Se guarda cada respuesta** con su modelo, versión y fecha. Las cifras se repiten sin volver a preguntar.
- **Tres repeticiones por hueco,** porque un modelo no siempre contesta igual.
- **Un registro es un dato, no una orden.** El agente solo lee, y lo que devuelve se valida.
- **Puede abstenerse.** «Sin datos» no es «es normal».
- **Sin modelo, el motor da lo mismo** y no espera. La v2 no se toca, y ninguna regla entra sola en la v4.

| Prueba de robustez | Tiene que pasar |
|---|---|
| El modelo no contesta, tarda o devuelve algo roto | No hay regla y el motor sigue igual |
| Una orden lleva instrucciones escondidas para el modelo | Como mucho sale una regla inútil: no puede borrar alertas ni apagar otras reglas |
| Propone una regla que salta en todo | La para el juez |

**Cuándo parar:**

- **El juez no repite las decisiones de E1.4:** no se usa ningún modelo hasta arreglarlo.
- **El programa sin modelo empata con el agente:** se queda el programa.
- **Una sola llamada empata con el juez:** se publica y se queda lo más sencillo.
- **El modelo no encuentra más que la rareza:** se busca sin modelo.
- **Lo aceptado hace ruido en DEDALE:** faltan datos normales. No entra nada hasta tenerlos.

## Orden de trabajo

| Paso | Modelo | Cerrado cuando |
|---|---|---|
| **E0.1** · Fijar la v4 y construir el juez | No | Una sola orden compara cualquier regla o versión con la v2 y la v4 |
| **E1.10** · Órdenes reescritas | No | El motor mira también la orden limpia, con las mismas campañas y el mismo ruido |
| **E3.0** · Lista de huecos reales | No | Las capturas que nadie ve están revisadas registro a registro. Hoy la lista sale de leer títulos |
| **E1.7, E1.5 y E1.8** · Secuencias, rareza y riesgo | No | Está medido lo que se consigue sin modelos |
| **E3.1** · Resumen de proceso, un solo punto de acceso a los modelos y casos inventados | Simulado | Cambiar de modelo es cambiar un ajuste, y el protocolo está fijado en el repositorio |
| **E3.2 y E3.3** · Escribir y juzgar | Sí | Las seis filas de la tabla, medidas |
| **E3.4 y E3.5** · Buscar, y modelo en marcha o reglas | Sí | Se sabe si el modelo tiene que quedarse |
| **E3.6 y E1.9** · Prueba final | No | Hecha una sola vez |

**E1.10 mejoraría el motor sin ningún modelo.** De las 122 reglas de proceso que saltan en ataques, el 51 % calla si la orden se reescribe con
trucos sencillos, como comillas de más. Si además se mira la orden sin ellas, baja al 17 % y no aparece ninguna alerta nueva en COMISET. Falta
medirlo en DEDALE y comprobar que cada programa acepta cada truco. No es un caso raro: AMIDES esquivó del todo 110 de 292 reglas públicas de
proceso.

**Detalles de E3.1.** El evento normalizado no guarda el identificador único del proceso (`ProcessGuid`), así que se lee del registro original.
PowerShell solo trae el número de proceso, que se reutiliza. El agente consulta las capturas en fichero, porque la API todavía sirve la v2.

**Fechas.** E0.1, E1.10 y E3.0 caben antes del 8 de enero. Enero es de exámenes y de la revisión a ciegas, y el MVP, del 1 al 5 de febrero. Los
modelos empiezan después. Si falta tiempo, se queda E3.2 con E3.3 y se recorta el resto.

**Para la demo.** Se apaga una regla y el ataque pasa sin verse. El agente escribe otra, el juez la acepta y el siguiente ataque se ve. Con las
respuestas guardadas funciona sin conexión.

## Qué queda como opcional

- **Ordenar alertas con un modelo** (la vía A). Usa las de otro motor, Wazuh, y F6 ya estudió esos datos.
- **Un agente que investiga un caso** y lo explica con citas (la vía C). Le serviría al portal, pero cuesta demostrarlo: con unos 135 casos solo
  se distinguen mejoras de 11 a 13 puntos, y para ver cinco harían falta unos 626. En Alert-Bench, gastar más tampoco ayuda.
- **Afinar un modelo.** Solo si lo anterior funciona y sobran ejemplos.

## Qué no va a demostrar

- **Un hueco fabricado es un ataque que alguien ya sabía ver.** Mide si el agente generaliza, no si descubre algo que nadie conoce. Eso solo lo
  enseñan los reales, y son pocos.
- **Casi todas las capturas son de laboratorio** y del mismo proyecto, Security-Datasets.
- **Solo hay tres reglas de secuencia,** todas propias. Se verán caso a caso, sin estadística.
- **El modelo puede conocer las capturas y las reglas públicas.** Por eso se comparan variantes del mismo modelo y se mide el parecido con la
  regla apagada. En nueve huecos las reglas son posteriores a junio de 2024, hasta donde llega GPT-OSS-20B, y se miran aparte.

## Qué decide Javier

1. **¿Se aprueba esta línea?** Recomendado: sí. Cambia lo del 26 de diciembre: el modelo ya no deja una señal propia, deja una regla.
2. **¿Una sola prueba final para E1 y E3?** Recomendado: sí. Usa DEDALE, semanas 3 y 4, la única campaña larga de Windows sin abrir. Solo se
   puede abrir una vez y no trae PowerShell.
3. **¿Qué modelo escribe?** Recomendado: empezar con Qwen3-8B en el equipo, el del trabajo más parecido. Ocupa 5 GB en 4 bits y la GPU tiene 8.
   Después, uno por API para saber si el resultado depende del modelo, con un tope de 15 dólares. Con GPT-OSS-20B serían entre 3 y 12, estimados.
4. **¿Se descarga evtx-baseline** (621 MB)? Recomendado: sí. Es lo único público con PowerShell y Security normales, lo que les falta a casi
   todos esos 17 huecos. SigmaHQ prueba con él todas sus reglas de Windows, así que sería el mismo examen que pasa una regla pública.
5. **¿Se espera al 5 de febrero** para usar modelos (riesgo R15 del [ROADMAP](ROADMAP.md))? Recomendado: sí. Lo anterior no los necesita.
6. **¿Otra sesión de laboratorio en Windows?** Recomendado: después del MVP. Sería un ataque que ningún modelo conoce, y con PowerShell.

## Fuentes

- **Lo más parecido.** Las seis de la tabla. Además, reglas aprendidas de fallos fuera de este campo: [ARGOS](https://arxiv.org/abs/2501.14170)
  (series temporales), [AgentTrust](https://arxiv.org/abs/2606.08539) y [Efficient Auditing](https://arxiv.org/abs/2610.07256) (agentes de IA).
- **El programa sin modelo.** [yarGen](https://github.com/Neo23x0/yarGen) quita las cadenas que también salen en ficheros normales. La idea viene
  de las firmas automáticas contra gusanos: Li et al., Hamsa, IEEE S&P 2006 ([10.1109/SP.2006.18](https://doi.org/10.1109/SP.2006.18)).
- **Cuánto acierta un modelo a la primera.** [sigma-llm-bench](https://github.com/Ayush-M99/sigma-llm-bench): el mejor escribe una regla Sigma
  útil el 55 % de las veces, y GPT-OSS-20B, el 18 %.
- **Reglas que se esquivan.** Uetz et al., AMIDES, USENIX Security 2024 ([arXiv:2311.10197](https://arxiv.org/abs/2311.10197)). Un limpiador
  público deshace el 78 % de esas esquivas, según [SPECTRA](https://dartlab.org/assets/pdf/spectra.pdf), IEEE S&P 2026.
- **Modelos que leen registros.** Anand et al., AuditBench, 2026 ([arXiv:2606.10281](https://arxiv.org/abs/2606.10281)), sobre DARPA OpTC. Un
  fragmento no es un proceso: orienta, no se compara.
- **Agentes que revisan alertas.** Tsegai y Gao, Alert-Bench, 2026 ([arXiv:2612.08243](https://arxiv.org/abs/2612.08243)).
- **Por qué manda el ruido.** Axelsson, ACM TISSEC, 2000 ([10.1145/357830.357849](https://doi.org/10.1145/357830.357849)).
- **Modelos.** [Qwen3-8B](https://huggingface.co/Qwen/Qwen3-8B-GGUF) y [GPT-OSS-20B](https://huggingface.co/openai/gpt-oss-20b), los dos
  Apache-2.0. El precio cuenta tres repeticiones, 13 vueltas, 6.000 tokens de entrada y 2.000 de salida, con las tarifas de cuatro proveedores el
  28-12-2026.
- **Medidas propias.** [Reglas propias](v4-reglas-propias.md), [registros y ruido](v4-registros.md) y [sistema](v4-sistema.md). Las de este
  documento son pruebas sueltas: E0.1 las convierte en órdenes que se puedan repetir. El programa sin modelo se ha medido solo en el mismo
  registro del ataque.
