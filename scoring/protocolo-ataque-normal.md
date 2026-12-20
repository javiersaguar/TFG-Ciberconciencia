# Protocolo: ¿ordena mejor la variedad que la severidad?

Fecha: 19-12-2026. **Aprobado por Javier el 19-12-2026.** Es el paso 1 de `scoring/mejoras.md`. Se escribió **antes de
calcular ninguna puntuación** en los siete escenarios que deciden.

**Estado:** medido el 19-12-2026. **La variedad cumple el criterio** (resultados al final). Se usará para
ordenar alertas, no campañas (`scoring/mejoras.md`).

## Pregunta

Entre las alertas de un equipo, ¿quedan las de ataque por encima de las de actividad normal **mejor con la variedad que
con la severidad**?

La respuesta decide una sola cosa: si la variedad entra como factor en la puntuación v2.

## Qué se sabía antes de escribir esto

- **Cifras publicadas** ([Uetz et al., 2026](https://arxiv.org/abs/2609.02465), tabla 4). AUC por alerta:

  | Conjunto | Severidad | Variedad 1 h | Acumulación 1 min |
  |---|---:|---:|---:|
  | DEDALE (Windows, Sigma) | 0,53 | **0,92** | 0,84 |
  | SOCBED (Windows, Sigma) | 0,67 | **0,96** | 0,33 |
  | APT29, escenario 2 (Windows, Sigma) | 0,74 | 0,87 | **0,99** |
  | AIT `russellmitchell` (Linux, Wazuh) | 0,99 | **1,00** | **1,00** |
  | AIT `russellmitchell` (red, Suricata) | 0,81 | **0,96** | 0,66 |

- **La máquina virtual propia** ya se miró: 0,95 la variedad y 0,61 la severidad. Por eso **no decide**. Además, sus
  alertas se etiquetan por sesión, y eso puede favorecer a una señal que mide lo que pasa alrededor en el tiempo.
- **De los siete escenarios solo se han contado alertas:** por fuente, por equipo y por fase del ataque. No se ha
  calculado ninguna señal ni se ha mirado la severidad.

**Riesgo principal:** en el escenario de AIT ya publicado, la severidad ordena casi perfecto. Si pasa lo mismo en los
otros siete, no queda margen que medir. Por eso hay una parada antes de abrirlos.

## Datos

**Deciden siete escenarios** de [AIT Alert Data Set](https://zenodo.org/records/8263181) (CC BY 4.0): `fox`, `harrison`,
`santos`, `shaw`, `wardbeck`, `wheeler` y `wilson`. Tienen entre 35.139 y 495.227 alertas de equipo cada uno.

- **`russellmitchell` no decide.** Es el que usó el artículo y sirve para comprobar el código.
- **Entran las alertas de Wazuh sobre registros de equipo**, que es lo más parecido a Sigma. Las de Suricata, y las que
  Wazuh genera a partir de ellas, se informan aparte. Las de AMiner no entran: no traen severidad.

## Etiquetas

**Cada alerta lleva la etiqueta de su evento** (`event_label`), que publican los autores de AIT en
[su repositorio](https://github.com/ait-aecid/alert-data-set) (GPL-3.0, un ZIP de 3,4 MB, descargado el 19-12-2026).

**No se usan los horarios** de `labels.csv`, por dos motivos:

- La exfiltración por DNS está activa **desde el principio** y se detiene en un momento dado. El horario solo marca
  una o dos horas tras la parada, así que contaría como normales días enteros de ataque.
- Una alerta normal que salta durante el ataque, aunque sea en otro equipo, contaría como ataque.

Si falta la etiqueta por evento en un escenario, ese escenario no decide y la variedad tiene que ganar en los otros seis.
Si falta en más de uno, AIT no puede responder: con cinco parejas la prueba nunca baja de 0,05.

## Señales

Los parámetros son los que publica el artículo. **No se ajusta ninguno.**

| Señal | Cálculo para cada alerta |
|---|---|
| Severidad | Nivel de la regla de Wazuh |
| **Variedad** | Reglas distintas que saltan en el mismo equipo a menos de 30 minutos, antes o después. Cada regla cuenta por su alerta más cercana: 1 si es simultánea, 0 a los 30 minutos |
| Acumulación | Alertas del mismo equipo a menos de 30 segundos, con el mismo peso por cercanía |

## Medida

**AUC en el que todas las reglas pesan lo mismo**, calculado por escenario. Los empates cuentan la mitad. Es la variante
«ajustada por tipo de alerta» del artículo.

Sin ese ajuste se mediría un solo suceso: en cuatro escenarios, un escaneo web (`dirb`) genera alrededor del 98 % de las
alertas que caen en el horario del ataque.

Se informan también, sin que decidan: el AUC sin ajustar, la precisión media, Suricata (agrupada por IP de origen, como en
el artículo) y las tres señales juntas, con la fórmula y los pesos publicados (severidad 0,125; acumulación 0,35;
variedad 0,525). Tras el paso 2 se añaden otras dos comprobaciones informativas: el resultado solo en el equipo atacado y
quitando cada regla.

## Criterio, fijado de antemano

La variedad **se adopta** si cumple las dos condiciones:

1. **Es consistente.** Gana a la severidad en los siete escenarios, o en seis si la derrota es una de las dos diferencias
   más pequeñas. Equivale a p < 0,05 en la prueba de Wilcoxon exacta con siete parejas.
2. **Es relevante.** La mejora media es de al menos **0,05** de AUC. El artículo llama marginal a un cambio de 0,01 y
   cuenta como empeoramiento uno de 0,05.

| Resultado | Qué se hace |
|---|---|
| Cumple las dos | Se adopta la variedad. Solo entonces se aplica la misma prueba a la acumulación |
| Cumple una | Se informa como indicio. **No se adopta** |
| No cumple ninguna | **No se adopta** y se informa igual |
| El AUC sin ajustar va en sentido contrario | No se adopta sin hablarlo antes |

Si se abren los datos y hace falta cambiar algo, el cambio se anota aquí con su motivo y el resultado pasa a ser
exploratorio.

## Orden y paradas

**Paso 2, solo con `russellmitchell`:**

1. Descargar las etiquetas, con el visto bueno de Javier, y comprobar que cubren los ocho escenarios.
2. Reproducir las seis cifras publicadas de AIT de la tabla, con un margen de 0,02. El código se escribe desde cero: el
   del artículo no declara licencia.
3. Calcular el AUC ajustado de la severidad. **Si pasa de 0,95, se para:** una mejora de 0,05 sería imposible y AIT no
   puede responder.

**Parada.** Javier revisa el resultado. Solo después se abren los siete escenarios (paso 3).

Si AIT no puede responder, hay dos salidas que decidirá Javier: adoptar la variedad con las cifras publicadas sobre
Windows, diciendo que no está validada aquí, o dejar la puntuación como está.

## Qué no puede demostrar

- **No valida los patrones ni las campañas.** Mide alertas, en Linux y con Wazuh. Para Windows y Sigma solo se podrá
  citar lo publicado.
- **Los siete escenarios se parecen.** Comparten entorno y plan de ataque, y cambian los parámetros. La prueba los trata
  como independientes, así que su confianza es algo optimista.
- **No dice cuánto importa un ataque**, solo si sube por encima de lo normal.
- **No usa actividad real:** los usuarios están simulados.
- **Gasta los datos.** FB.1 también pensaba usar AIT: después de esto, los siete escenarios ya no serán nuevos para
  elegir señales de orden.

## Resultado del paso 2 (19-12-2026)

Sale de `python -m scoring.ataque_normal`, que solo abre `russellmitchell`. **Las tres comprobaciones se cumplen.**

1. **Las etiquetas cubren los ocho escenarios**, sin ninguna vacía. En `russellmitchell` casan una a una con las alertas y
   dan 7.639 de ataque entre 23.116, la misma cifra que documentan los autores del artículo.
2. **Se reproducen las seis cifras publicadas.** La mayor diferencia es de 0,005.
3. **La severidad deja margen:** su AUC ajustado es 0,64, lejos del tope de 0,95.

| `russellmitchell` | Severidad | Variedad | Acumulación |
|---|---:|---:|---:|
| Equipo (Wazuh), sin ajustar | 0,99 | 1,00 | 1,00 |
| **Equipo (Wazuh), ajustado** | **0,64** | **0,91** | **0,82** |
| Red (Suricata), sin ajustar | 0,81 | 0,96 | 0,66 |
| Red (Suricata), ajustado | 0,50 | 0,78 | 0,55 |

El 0,99 de la severidad venía de dos reglas que suman el 93 % de las alertas: accesos al correo, normales y de nivel bajo, y
errores web del escaneo, de nivel algo mayor.

**Esto no valida la variedad.** Es un solo escenario, ya publicado, y no entra en la decisión. Dos avisos para el paso 3:

- **Todo el ataque está en un equipo**, el servidor de la intranet, que apenas tiene alertas normales (17). Dentro de ese
  equipo la ventaja se mantiene (0,94 frente a 0,72), pero con pocos datos.
- **El ajuste da mucho peso a reglas con una o dos alertas.** Quitando cualquiera de las 20, la ventaja queda entre 0,21 y
  0,30: no depende de una sola.

**Corrección:** el protocolo decía que etiquetar por horario inflaría el resultado. Aquí pasa lo contrario: la variedad
bajaría de 0,91 a 0,84 y la severidad subiría de 0,64 a 0,71. La decisión de usar las etiquetas por evento no cambia.

## Resultado del paso 3 (19-12-2026)

Sale de `python -m scoring.ataque_normal --decidir`, que guarda todo en `scoring/ataque_normal.json`. El código con el
criterio se subió (`2aa8bc3`) **antes** de abrir los siete escenarios.

**La variedad cumple las dos condiciones.** Gana a la severidad en los siete (p = 0,016) y mejora **0,31** de media, con un
mínimo exigido de 0,05.

| AUC ajustado | Severidad | Variedad | Acumulación |
|---|---:|---:|---:|
| `fox` | 0,63 | 0,94 | 0,95 |
| `harrison` | 0,48 | 0,87 | 0,79 |
| `santos` | 0,63 | 0,78 | 0,79 |
| `shaw` | 0,58 | 0,93 | 0,90 |
| `wardbeck` | 0,76 | 0,99 | 0,92 |
| `wheeler` | 0,51 | 0,95 | 0,81 |
| `wilson` | 0,67 | 0,99 | 0,91 |
| **Media** | **0,61** | **0,92** | **0,87** |

La acumulación también cumple: gana en los siete y mejora 0,26 de media.

**Corrección del 20-12-2026:** cuatro cifras de la tabla estaban redondeadas dos veces y subían 0,01 (`fox`, `harrison`,
`santos` y `wilson`). Las medias y la decisión no cambian.

**Lo informativo, que no decide:**

- **Sin ajustar no hay diferencia:** 0,994 la severidad y 0,999 la variedad. La mejora está en las reglas que saltan pocas
  veces, no en el escaneo masivo.
- **Precisión media ajustada:** 0,54 la severidad y 0,90 la variedad (al azar, 0,47).
- **Solo en el equipo atacado** la variedad también gana en los siete: 0,89 frente a 0,69 de media. Hay entre 9 y 172
  alertas normales en cada uno.
- **Quitando cualquier regla** la ventaja se mantiene. La menor es de 0,09, en `santos`.
- **Juntar las tres señales no mejora:** 0,87, menos que la variedad sola.

### Qué falla y qué no se sabía (exploratorio, mirado después)

- **La variedad no ve un ataque largo y monótono.** En `harrison` y `santos`, la exfiltración por DNS repite la misma
  alerta de red durante días. Sin ajustar, la variedad da 0,19 y 0,22, y la severidad casi 1. La regla salta mucho y sola,
  que es justo lo que la variedad penaliza.
- **No depende de los escaneos.** Quitándolos quedan entre 9 y 13 alertas por escenario, de la escalada de privilegios. La
  variedad da 0,87; la severidad, 0,25, porque esas alertas son de nivel bajo.
- **La acumulación sí depende de ellos:** sin escaneos se queda en 0,56, casi al azar.
- **En las campañas propias no añade orden.** Los patrones ya exigen varias reglas distintas, así que casi todas tienen una
  variedad muy alta: el factor valdría 0,99 en la campaña mediana. Como tercer factor, el AUC de F6 (reales frente a falsas)
  bajaría de 0,65 a 0,62 (0,68 y 0,65 antes de corregir la etiqueta de NASHUA el 20-12-2026).
