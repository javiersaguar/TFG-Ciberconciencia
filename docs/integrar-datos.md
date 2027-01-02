# Integrar un conjunto de datos nuevo

Cada conjunto nuevo ha empezado igual: las reglas públicas casi no detectan nada. Al mirar por qué en Linux, la causa no estaba solo en las reglas. Este es el orden que evita repetir el problema.

## La idea: un embudo

Una acción del atacante se puede perder en varios sitios, y cada uno se arregla de una forma. `eval/embudo.py` coloca cada acción etiquetada en el último paso al que llega:

| Paso | Qué significa | Dónde se arregla |
|---|---|---|
| Sin registro | No hay ningún suceso suyo | No tiene arreglo: el sensor no lo vio. Se declara |
| Sin leer | El suceso está, pero el lector no saca nada útil | `pipeline/normalize` |
| Sin regla | Se lee y ninguna regla dice nada | Reglas |
| Otra técnica | Una regla avisa con una técnica distinta | Se revisa: a veces es otra forma de llamar a lo mismo |
| Señal | Su técnica queda anotada, sin avisar | Suele ser lo correcto: consultar usuarios no es un ataque |
| Alerta | Una alerta dice su técnica | |

**Se empieza siempre por arriba.** Escribir reglas sobre datos mal leídos no sirve de nada.

## Pasos

1. **Repartir antes de mirar.** Ajuste y evaluación, con `eval/reparto.py`. Dentro del ajuste se aparta un tercio para comprobar.
2. **Hacer la fila de cada acción** con `eval.embudo.fila` y sacar la tabla con `tabla`.
3. **Arreglar el lector** hasta que «sin leer» sea casi cero. Estos son los fallos que ya han salido:

   | Qué pasaba | Dónde se vio |
   |---|---|
   | Los sucesos de varias líneas llegan muy entrelazados y se partían: las órdenes perdían sus argumentos | CasinoLimit |
   | Las líneas de un suceso llegan desordenadas | CasinoLimit |
   | El programa trabaja, pero su arranque no está registrado | CasinoLimit |
   | La lectura denegada de un fichero se descartaba por haber fallado | CasinoLimit |
   | El registro está filtrado y solo trae la línea de la orden | Splunk |
   | El año tiene dos cifras, o las opciones son nombres y no números | Splunk |
   | El XML declara o no su espacio de nombres | Splunk |
   | Un mismo arranque se anota varias veces, una por carpeta probada | Tracee |

   Cada uno tiene su prueba en `pipeline/normalize/test_linux_formatos.py`.
4. **Comprobar cómo se mide.** Tres cosas daban por perdidas acciones que sí se veían, o al revés:
   - La etiqueta señala algo que hace el programa a mitad, y la alerta está en su arranque. Se unen por proceso.
   - Cada conjunto usa la versión de ATT&CK de su año. `T1562.004` es hoy `T1686`. Se traduce con la tabla oficial de MITRE.
   - El programa que lanza las pruebas dispara reglas en todas. Las que saltan en más de la mitad no cuentan.
5. **Escribir reglas de comportamiento**, solo con la parte de ajuste. Una regla vale si describe lo que haría cualquier atacante, no el escenario del conjunto. Si quien administra el equipo también lo hace a diario, es una señal.
6. **Mirar el ruido** de cada regla: cuánto salta fuera del ataque y qué la dispara.
7. **Comprobar** con el tercio apartado y con otro conjunto que no se haya mirado. Si solo mejora donde se ajustó, es sobreajuste.
8. **Pasar los patrones** y agrupar antes los avisos repetidos. Un programa en bucle puede dar 100.000 iguales y parar Flink.
9. **Evaluar una sola vez** con la parte cerrada, cuando ya no se vaya a tocar nada.

## Qué no se debe perseguir

Algunas etiquetas solo tienen sentido en su escenario. En CasinoLimit, mover la cámara del concurso con `curl` es «captura de vídeo», y abrir un fichero con `vim` puede ser «desarrollo de herramientas». Hacer una regla para eso subiría la cifra y no detectaría nada en otro sitio.

## Resultado con Linux

| Datos | Papel | Alerta de su técnica, públicas | Con las propias |
|---|---|---:|---:|
| CasinoLimit, 42 partidas | Ajuste | 4 de 1.434 | 115 |
| CasinoLimit, 21 partidas | Comprobación | 9 de 784 | 63 |
| **CasinoLimit, 65 partidas** | **Evaluación, una vez** | **2 de 1.965** | **190** |
| Splunk, 106 capturas | Ajuste | 11 | 53 |
| Tracee, 205 capturas | Sin mirar | 5 | 37 |

El detalle y sus límites están en [La v4 en Linux](v4-linux.md).
