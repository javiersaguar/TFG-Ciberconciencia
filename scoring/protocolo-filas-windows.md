# Protocolo: las alertas repetidas en una fila, en Windows

Fecha: 20-12-2026. Es el paso 5a de `scoring/mejoras.md`. Se escribe **antes de descargar los datos**.

**Estado:** aprobado por Javier el 20-12-2026. **Se ha parado sin medir:** DEDALE solo da 3 casos y hacían falta 6
(resultado al final). Después Javier pidió
comparar los dos órdenes como exploración, y eso no valida ninguno.

## Pregunta

Si las alertas repetidas se juntan en una fila, ¿quedan las filas de ataque por encima de las normales **mejor con la
variedad que con la severidad, también en Windows y con Sigma**?

La respuesta decide cómo se ordena la lista de alertas del portal (pasos 5c y 5d). La puntuación de campañas no cambia.

## Qué se sabe antes de medir

- **Alerta a alerta ya está publicado** ([Uetz et al., 2026](https://arxiv.org/abs/2609.02465), tabla 4). En DEDALE la
  variedad da un AUC de 0,92 y la severidad, 0,53. Por eso lo esperable es que gane también por filas.
- **Por filas no hay nada publicado en Windows.** En los siete escenarios de AIT salió 0,97 frente a 0,62, pero con los
  mismos datos que dieron la idea.
- **De DEDALE solo se conocen sus cifras y su calendario,** por el artículo y por [su web](https://dedale.inria.fr/). Sus
  alertas no se han descargado.

**Riesgo principal:** que agrupar esconda el ataque o suba el ruido. En 27 días, una regla normal que salta a todas horas
forma una fila larguísima. Esa fila se queda con su momento de más variedad, que puede ser justo el del ataque, y sube
arriba sin merecerlo.

## Datos

Tres conjuntos de alertas de Sigma que publican los autores del artículo en
[su repositorio](https://github.com/962012d09b/cats), con una etiqueta revisada por ellos en cada alerta:

| Conjunto | Alertas | De ataque | Duración | Para qué |
|---|---:|---:|---|---|
| **DEDALE** | 1.819 | 51 | 27 días | **Decide** |
| SOCBED | 172 | 36 | 1 h 35 min | Comprobar el código |
| APT29, escenario 2 | 13.861 | 13.612 | 19 min | Comprobar el código |

**Solo decide DEDALE.** Los otros dos duran poco más que la ventana de una hora, o menos: cada regla quedaría en una
sola fila por equipo y todas tendrían una variedad parecida. El artículo también avisa de que son demasiado cortos.

En DEDALE el ataque dura ocho días y pasa de un equipo Windows a otro, como en P2, hasta sacar datos de un servidor.

**Licencia:** la de DEDALE permite usarlo y redistribuirlo [citándolo](https://dedale.inria.fr/download.html). El
repositorio del artículo no declara ninguna. Los ficheros se quedan en local y el código se escribe desde cero.

## Qué es una fila

| | Definición |
|---|---|
| **Fila** | Alertas de la misma regla en el mismo equipo, sin huecos de más de **una hora** |
| **Severidad** | El nivel de la regla de Sigma |
| **Variedad** | La mayor de sus alertas, calculada como en el protocolo anterior: reglas distintas en el mismo equipo a menos de 30 minutos, con más peso cuanto más cerca |
| **De ataque** | Si lo es al menos una de sus alertas |

- **Por qué una hora:** la variedad mira 30 minutos a cada lado. Dos alertas separadas por más de una hora no comparten
  nada de lo que mira, así que son momentos distintos. Elastic usa el mismo plazo como ejemplo en
  [su guía](https://www.elastic.co/docs/solutions/security/detect-and-alert/reduce-noise-and-false-positives).
- **Por qué el máximo:** una fila larga con un momento de ataque no debe perderlo en la media. En AIT la media salió algo
  mejor en las alertas de equipo (0,98 frente a 0,97), así que se informa, pero no decide.

**No se ajusta nada con estos datos.**

## Medida

**Cada día de ataque en un equipo cuenta como un caso.** Para cada caso se calcula el AUC de sus filas de ataque frente a
todas las filas normales de DEDALE, con las dos señales. Los empates cuentan la mitad. El día es el natural en UTC, y una
fila pertenece al día de su primera alerta de ataque.

Así un día con mucho ruido no decide por los demás. Si todos los días dejan alertas, el calendario publicado da 14 casos:
ocho días en un equipo y seis en el otro.

## Criterio, fijado de antemano

Es el mismo del protocolo anterior. La variedad **se adopta** para ordenar las filas si cumple las dos condiciones:

1. **Es consistente.** Gana a la severidad con p < 0,05 en la prueba de Wilcoxon exacta, con una pareja por caso. Los casos
   en que empatan no cuentan.
2. **Es relevante.** La mejora media es de al menos **0,05** de AUC.

| Resultado | Qué se hace |
|---|---|
| Cumple las dos | La lista se ordena por variedad. Siguiente, el paso 5c |
| Cumple una | Se informa como indicio y **no se adopta**: la lista se ordena por severidad |
| No cumple ninguna | Igual, y la memoria cuenta que lo visto en Linux no se repite en Windows |

**Aunque cumpla, se habla antes de adoptarla si:**

- el AUC con todas las filas juntas va en sentido contrario;
- **alguna alerta de ataque queda escondida**, es decir, en una fila donde la mayoría de las alertas son normales. Se
  listan una a una.

## Lo que se informa, sin que decida

- **Trabajo para quien analiza:** cuántas alertas de ataque entran en el 10 % más alto de la lista. Alerta a alerta, el
  artículo mete 50 de las 51 con su combinación de señales y 7,7 con la severidad.
- **Puesto de la primera fila de ataque** entre las filas de su día, con cada señal.
- **Solo con el pasado:** la variedad de la hora anterior, sin mirar lo que viene después. Es lo que se vería en directo, y
  en el artículo empeora.
- **Solo en los equipos atacados**, y con todas las reglas pesando lo mismo.
- **Otras formas de agrupar:** huecos de 30 minutos y de dos horas, y la media en lugar del máximo.
- **SOCBED y APT29** por filas.
- **Cuántas reglas** de DEDALE están también en la plataforma.

Si se abren los datos y hace falta cambiar algo, el cambio se anota aquí con su motivo y el resultado pasa a ser
exploratorio.

## Orden y paradas (paso 5b)

1. **Código primero.** Las filas, la medida y el criterio, con pruebas, se suben antes de abrir los datos.
2. **Descargar** los tres ZIP (3,3 MB) y anotarlos en `docs/datasets-externos.md`. Aprobar este protocolo aprueba la
   descarga.
3. **Comprobar** que cuadran las alertas de la tabla y que se reproducen las nueve cifras publicadas por alerta
   (severidad, variedad y acumulación), con un margen de 0,02. **Si no, se para.**
4. **Contar los casos. Con menos de seis, se para:** la prueba no podría bajar de 0,05 y DEDALE no decide.
5. **Medir una vez** y guardar el resultado, salga como salga.

**Parada.** Javier revisa el resultado antes del paso 5c.

Si DEDALE no puede responder, Javier elige entre ordenar por variedad citando las cifras publicadas por alerta, y diciendo
que por filas no está validado en Windows, o dejar el orden por severidad.

## Qué no puede demostrar

- **Es una sola campaña de ataque,** en dos equipos Windows. Sus días no son independientes y comparten las mismas filas
  normales, así que la confianza de la prueba es optimista.
- **Son pocas alertas de ataque,** 51, y menos aún al juntarlas en filas.
- **No usa actividad real:** los usuarios están simulados.
- **Valida la señal, no las reglas propias.** El artículo aplicó su selección de reglas de Sigma, que puede no coincidir
  con la de la plataforma.
- **No distingue una repetición maliciosa de una normal.** Eso es trabajo del patrón P4, fuera del MVP.
- **Gasta los datos.** Después de esto, DEDALE ya no servirá para elegir señales de orden.

## Resultado del paso 5b (20-12-2026): se para sin medir

Sale de `python -m scoring.filas_windows`. El código con el criterio se subió (`e6770db`) antes de descargar los datos. **No
se ha calculado qué señal ordena mejor las filas.**

1. **Los datos cuadran:** las alertas y las de ataque de los tres conjuntos son las publicadas.
2. **Se reproducen las nueve cifras por alerta.** La mayor diferencia es de 0,006.
3. **No hay casos suficientes.** DEDALE da **3**, y el mínimo era 6. No puede decidir.

| Caso | Alertas de ataque | Filas |
|---|---:|---:|
| 6 de enero, CLIENT2 | 43 | 4 |
| 8 de enero, CLIENT1 | 7 | 7 |
| 10 de enero, CLIENT1 | 1 | 1 |

**Por qué se esperaban más:** el calendario da ocho días de ataque, pero la mayoría son de un programa que solo espera
órdenes, y eso no hace saltar ninguna regla de Sigma. El calendario no bastaba para estimarlo.

**Agrupar aquí reduce poco:** las 1.819 alertas pasan a 1.373 filas. Casi todas las repeticiones están separadas por más de
una hora, al contrario que en AIT.

### Cambios tras abrir los datos

- **La comprobación de la variedad.** La primera vez falló en SOCBED (1,00 frente a 0,96) y se paró. La cifra publicada es
  la de la variedad **corregida por la que se espera al azar**, y se comparaba con la contada. Con la corregida sale 0,96.
  La definición del protocolo, que es la contada, no cambia.
- **La lectura de APT29.** Trae la etiqueta como texto, y 15 alertas sin clasificar que el artículo tampoco cuenta.

Ninguno de los dos toca la definición de fila, la medida ni el criterio.

## Exploración posterior (20-12-2026): los dos órdenes en DEDALE

Javier pidió probar los dos. Sale de `python -m scoring.filas_windows --explorar`, que lo guarda en
`scoring/filas_windows_exploracion.json`. **No decide ni valida nada:** son tres casos de una sola campaña.

| DEDALE, por filas | Severidad | Variedad |
|---|---:|---:|
| AUC con todas las filas | 0,63 | **0,95** |
| Alertas de ataque en el 10 % más alto, de 51 | 7,7 | **50** |
| Puesto del primer ataque, 6 de enero (66 filas) | 13,4 | **1** |
| Puesto del primer ataque, 8 de enero (73 filas) | 1 | 1 |
| Puesto del primer ataque, 10 de enero (61 filas) | 31 | 31 |

- **Agrupar no esconde ningún ataque:** ninguna de las 51 alertas cae en una fila de mayoría normal.
- **Agrupar sí ayuda:** alerta a alerta, la variedad mete 30 de las 51 en el 10 % más alto; por filas, 50.
- **Ninguno de los dos ve el 10 de enero:** un túnel SSH que deja una sola alerta, de nivel medio y sin nada alrededor.
- **Solo con el pasado** la variedad baja de 0,95 a 0,91.
- **El tamaño del hueco no cambia nada** entre 30 minutos y dos horas. Con la media en lugar del máximo sale 0,95.
- **SOCBED y APT29** dan 1,00 y 0,97 la variedad, y 0,59 y 0,53 la severidad. Duran demasiado poco para contar.
- **15 de las 16 reglas** que saltan en DEDALE están también en la plataforma.
