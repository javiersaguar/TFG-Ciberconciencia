# E3.5 · Del hueco a la regla

**Complemento de la [detección mixta](e3-deteccion-mixta.md), 28-12-2026.** Javier lo ha confirmado como trabajo extra: va después. Allí dos
modelos encuentran en directo un ataque que el motor no vio. Aquí un agente lo convierte en una regla Sigma, para que la próxima vez lo vea el
motor sin ayuda.

## La idea

1. **Partir de un hueco:** un ataque confirmado que no dio ninguna alerta.
2. **Escribir.** Un agente escribe una regla Sigma, o una secuencia de varias, para verlo la próxima vez.
3. **Juzgar.** El propio motor, la [v4](v4-sistema.md), la prueba. Si falla, le enseña dónde y el agente la corrige.
4. **Aprobar.** Javier la lee y decide si entra.

```
                      ┌────────── contraejemplos ─────────┐
                      ▼                                   │
 1. Hueco ───────► 2. Escribir ──regla──► 3. Juzgar ─no───┘
                   agente                 motor v4
                                              │ sí
                                              ▼
                                          4. Aprobar ──► v4
```

**La pregunta:** ¿puede un agente convertir un ataque que el motor no vio en una regla que vea otros ataques que nadie le enseñó, sin hacer ruido
en una red que no conoce? Y, si puede, ¿lo hace mejor que un programa sin modelo?

**Qué añade a los modelos en directo.** Una regla da alertas y campañas como cualquier otra, no necesita GPU ni conexión, se lee, se corrige y se
retira. Y mientras se vigila no hay modelo al que engañar con un texto escondido en una orden.

## Por qué así

Medido el 28-12-2026 con la v4, sin modelos.

- **Los huecos se pueden fabricar.** Se apaga una regla, se enseña una captura en la que saltaba y se examina en las demás. Salen **83 huecos**
  con 98 capturas de ataque. En 33 de ellos APT29 hace de examen: se enseña otra captura y se mira si la regla nueva ve APT29. Con la regla se
  apagan las demás que avisan en los mismos registros. Aun así, en algo más de la mitad de los casos el motor [sigue avisando de otra
  cosa](v4-marcador.md#los-ataques-de-prueba) en el mismo proceso: esos se dan aparte.
- **Siete tienen alguna regla propia,** escrita mirando esas mismas capturas. En cinco son todas propias: esos se cuentan aparte.
- **El rival no es copiar, es un programa sencillo.** Uno de veinte líneas se queda con las palabras del ataque que la actividad normal de
  COMISET nunca trae, como hace [yarGen](https://github.com/Neo23x0/yarGen) con ficheros. Sin ningún modelo ve el **63 %** de los demás ataques,
  y copiar, el 9 %. Pero una de cada cinco de sus reglas hace ruido en DEDALE, una red que no conoce. Sin contar esas, se queda en el **46 %**.
  Medido en los 55 huecos con actividad normal en las dos redes.
- **Ahí puede aportar un modelo,** si trae nociones de qué es normal en otras redes y de qué parte de un nombre es casualidad. En los ficheros,
  donde el nombre cambia cada vez, el programa solo ve el 20 %.
- **Corregir por los dos lados ya funcionó a mano.** De los once borradores del segundo bloque de E1.4 se corrigieron diez: ocho se quedaban
  estrechos, siete saltaban en lo normal y cinco tenían los dos fallos ([tabla](v4-reglas-propias.md#qué-se-cambia-respecto-a-los-borradores)).
- **El motor es un juez rápido.** Probar una regla contra 18.638 procesos normales tarda 0,07 segundos.

**De dónde salen los 83.** Hay 151 reglas que saltan en dos o más capturas de ataque. Las que saltan en las mismas cuentan como una: 113. Se
quitan 30 en las que bastaría con copiar la orden del ataque.

## Qué hay publicado

| Ya se ha hecho | Dónde | Qué deja abierto |
|---|---|---|
| Escribir reglas y corregirlas con tráfico normal | Red. [Yamamoto y Katsurai](https://arxiv.org/abs/2608.22889), CIKM 2026: 81,5 % de detección, y 41,3 % sin corregir | Si la regla ve variantes del ataque: lo dejan para el futuro |
| Corregir también con tráfico de ataque | Red. [GenTI](https://arxiv.org/abs/2606.05844), 2026 | Cuánto aporta cada lado |
| Partir de ataques que se escaparon | Web. [GenWebSec](https://arxiv.org/abs/2612.04641), 2026 | Registros de equipos y secuencias |
| Partir de lo que encuentra un agente en producción | Equipos. [Elastic](https://www.elastic.co/security-labs/agentic-soc-alert-triage-alertzero) redacta la regla y la aprueba una persona. [Microsoft](https://arxiv.org/abs/2605.20896) lo deja para el futuro | No se ha encontrado ninguna medida |
| Apagar una regla humana y comparar | Correo. [Bertiger et al.](https://arxiv.org/abs/2509.16749), CAMLIS 2025 | Con un solo ejemplo salen estrechas: en una, 31 aciertos frente a 756 |
| Pasar a reglas lo que ve el modelo | Web. [VibeWAF](https://people.cs.vt.edu/djwillia/papers/agenticos26-vibewaf.pdf), 2026: resuelven solas el 88 % de las peticiones | La precisión baja a 0,74, frente a 0,92 de las reglas de expertos |
| Escribir reglas Sigma | Equipos. [SIGMERGE](https://www.usenix.org/conference/usenixsecurity26/presentation/cai), USENIX Security 2026 | Parte de un informe, no de un ataque que se escapó |

**No se ha encontrado** un trabajo que, con registros de Windows, parta de un ataque que el motor no vio, corrija la regla por los dos lados
midiendo qué aporta cada uno y la examine en otras grabaciones, en otra red y en campañas de varias etapas. La búsqueda no es exhaustiva: se
repite antes de afirmarlo en la memoria.

## Qué se prueba

### Escribir y juzgar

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
- **Con qué modelo.** Qwen3-8B en el equipo, el del trabajo más parecido: ocupa 5 GB en 4 bits. Después GPT-OSS-20B, que ya estará puesto como
  analista, para saber si el resultado depende del modelo. Con él serían entre 3 y 12 dólares, estimados.

### Huecos reales

La mejor variante escribe reglas para lo que la v4 no ve hoy: las 13 acciones de APT29, 6 capturas de otros ataques y lo que encuentren los
modelos en directo. Se cuenta cuántas acaban en una regla aceptada. El programa sin modelo también escribe las suyas: si una vale, entra igual.

### ¿Hace falta dejar los modelos en marcha?

De los ataques que los modelos reconocen en directo, ¿cuántos ven también las reglas que salieron de ellos? Si son casi todos, los modelos solo
hacen falta para aprender. Si no, la diferencia dice qué ataques necesitan uno encendido, con qué coste y con qué retraso.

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
  red o WMI, que DEDALE no trae.
- **Cuántas vueltas.** Entre las tres de GenWebSec y las 13 de Yamamoto y Katsurai. Se fija con casos inventados.
- **Cómo se comprueba, sin modelos.** Tiene que aceptar las 16 reglas propias y encontrar en los borradores los fallos que se corrigieron a mano.

## Reglas del ensayo

Valen las de la [detección mixta](e3-deteccion-mixta.md#reglas-del-ensayo). Además:

- **Las instrucciones se ajustan fuera de los 83 huecos:** con casos inventados, con los 30 grupos en los que basta copiar y con las reglas que
  saltan en una sola captura.
- **Fuera los campos que solo existen en el laboratorio.** Al programa sin modelo le daban 14 puntos de más: `AccountName` lo añade el recolector
  de las capturas, y así reconocía el laboratorio, no el ataque.
- **Ninguna regla entra sola en la v4.** Como mucho, una orden con instrucciones escondidas consigue una regla inútil: no puede borrar alertas ni
  apagar otras reglas.

**Cuándo parar:**

- **El juez no repite las decisiones de E1.4:** no se usa ningún modelo hasta arreglarlo.
- **El programa sin modelo empata con el agente:** se queda el programa.
- **Una sola llamada empata con el juez:** se publica y se queda lo más sencillo.
- **Lo aceptado hace ruido en DEDALE:** faltan datos normales. No entra nada hasta tenerlos.

**Para la demo.** Se apaga una regla y el ataque pasa sin verse. El agente escribe otra, el juez la acepta y el siguiente ataque se ve.

## Qué no va a demostrar

- **Un hueco fabricado es un ataque que alguien ya sabía ver.** Mide si el agente generaliza, no si descubre algo que nadie conoce. Eso solo lo
  enseñan los reales, y son pocos.
- **Solo hay tres reglas de secuencia,** todas propias. Se verán caso a caso, sin estadística.
- **El modelo puede conocer las capturas y las reglas públicas.** Por eso se comparan variantes del mismo modelo y se mide el parecido con la
  regla apagada. En nueve huecos las reglas son posteriores a junio de 2024, hasta donde llega GPT-OSS-20B, y se miran aparte.

## Fuentes

- **Lo más parecido.** Las de la tabla. Además, reglas aprendidas de fallos fuera de este campo: [ARGOS](https://arxiv.org/abs/2501.14170)
  (series temporales), [AgentTrust](https://arxiv.org/abs/2606.08539) y [Efficient Auditing](https://arxiv.org/abs/2610.07256) (agentes de IA).
- **El programa sin modelo.** [yarGen](https://github.com/Neo23x0/yarGen) quita las cadenas que también salen en ficheros normales. La idea viene
  de las firmas automáticas contra gusanos: Li et al., Hamsa, IEEE S&P 2006 ([10.1109/SP.2006.18](https://doi.org/10.1109/SP.2006.18)).
- **Cuánto acierta un modelo a la primera.** [sigma-llm-bench](https://github.com/Ayush-M99/sigma-llm-bench): el mejor escribe una regla Sigma
  útil el 55 % de las veces, y GPT-OSS-20B, el 18 %.
- **Reglas que se esquivan.** Uetz et al., AMIDES, USENIX Security 2024 ([arXiv:2311.10197](https://arxiv.org/abs/2311.10197)): esquivó del todo
  110 de 292 reglas públicas de proceso. Un limpiador público deshace el 78 % de esas esquivas, según
  [SPECTRA](https://dartlab.org/assets/pdf/spectra.pdf), IEEE S&P 2026. De ahí sale [E1.10](v4-ordenes.md).
- **Modelos.** [Qwen3-8B](https://huggingface.co/Qwen/Qwen3-8B-GGUF) y [GPT-OSS-20B](https://huggingface.co/openai/gpt-oss-20b), los dos
  Apache-2.0. El precio cuenta tres repeticiones, 13 vueltas, 6.000 *tokens* de entrada y 2.000 de salida, con las tarifas de cuatro proveedores
  el 28-12-2026.
- **Medidas propias.** [Reglas propias](v4-reglas-propias.md), [registros y ruido](v4-registros.md) y [sistema](v4-sistema.md). Los huecos ya se
  repiten con el [marcador](v4-marcador.md). Lo demás son pruebas sueltas: E3.5 las convierte en órdenes. El programa sin modelo se ha medido
  solo en el mismo registro del ataque.
