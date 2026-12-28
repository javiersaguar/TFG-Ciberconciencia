# Detección mixta: qué hay que cerrar antes de probarla

**Propuesta del 28-12-2026, pendiente de Javier.** No se ha descargado ningún modelo ni creado ninguna clave. Aquí está **qué tiene que estar listo
antes**. Cómo se mide cada pieza está en el protocolo de E3 (`docs/e3-deteccion-mixta.md`), escrito el mismo día y aún sin guardar en `main`.

**La pregunta:** ¿un modelo rápido y un agente revisor añaden algo al motor actual, la [v4](v4-sistema.md), que no dé ya una cuenta sencilla?

## En resumen

- **El motor está casi listo.** Falta fijarlo y construir la cuenta sencilla con la que se compara: lo raro que es un proceso y el riesgo que
  acumula. Sin ella, el modelo se llevaría el mérito de una suma.
- **Lo que más condiciona es con qué datos se decide.** APT29 ya casi no deja margen, las capturas previstas son de Linux y el motor lee Windows, y la
  que sí sirve solo se puede abrir una vez.
- **El modelo no debería leer todos los procesos.** Tardaría horas y, sobre todo, daría demasiadas falsas alarmas. Leería los que ya tienen una señal o
  son raros.
- **Son diez puntos en tres tandas:** lo que necesita el piloto, lo que necesita la prueba final y lo que necesita el agente. Los del motor caben antes
  del 8 de enero. Los demás esperan al MVP.

## Cómo encajan las tres piezas

```
                 ┌─► alertas y señales ─► P1, P2, P3 ─► campañas ─┐
registro ─► v4 ──┤                                                ├─► lista de revisión ─► agente ──► informe
                 └─► resumen de proceso ─► modelo ─► propuesta ───┘                        revisor    con citas
                     (con señal, o raro)   rápido
```

| Pieza | Qué lee | Qué deja | Qué no puede hacer |
|---|---|---|---|
| **Motor (v4)** | Todos los registros | Alertas, señales y campañas | Depender de un modelo |
| **Modelo rápido** | El resumen de un proceso sin alerta que tiene una señal o es raro | Una propuesta, rotulada como suya, en la lista de revisión | Dar una alerta o abrir una campaña |
| **Agente revisor** | Un caso dudoso y, con consultas de solo lectura, sus registros | Un informe con citas y un veredicto: real, dudoso o sin datos | Cerrar, borrar o rebajar un caso |

## Qué ha salido al prepararlo

**1. APT29 ya no sirve para decidir.** Con 38 de 51 acciones con alerta quedan 13: siete tienen una señal, tres esperan a las secuencias, dos no se
distinguen del uso normal y una se ve en otro registro del mismo hecho. Con tan pocas no se distingue una mejora pequeña. Además, la captura es
pública desde 2020 y un modelo puede haberla visto.

**2. Los datos previstos para decidir no valen para este motor.** E3.3 se iba a decidir con CAM-LDS, AttackMate y el laboratorio. Las dos primeras son
de Linux, y la v4 solo lee Windows. Además marcan cuándo empieza cada paso, no qué registros son del ataque, y CAM-LDS ya forma parte de un banco de
pruebas público para agentes (CyberClear). La del laboratorio es pequeña y ya se ha usado para desarrollar.

**3. La que sirve solo se abre una vez.** Son las semanas 3 y 4 de DEDALE: Windows, de 2025 y con cada registro etiquetado como normal, malicioso o
relacionado con el ataque. E1.9 preveía abrirlas, si Javier lo aprobaba, para medir las reglas solas. Después de eso, la detección mixta no tendría
datos limpios con los que probarse.

**4. Los 1.030 procesos de APT29 no son lo normal.** Medido el 28-12-2026 en actividad sin ataques:

| | Procesos nuevos por equipo y hora | De ellos, distintos | Mayor ráfaga en un equipo |
|---|---:|---:|---:|
| COMISET, parte de ajuste | 14,7 | 9 % | 749 en un minuto |
| DEDALE, 20 horas de las semanas 1 y 2 | 122,2 | 21 % | 43 en un minuto |

*Distintos:* mismo padre, mismo programa y misma orden, sin contar los números. A ese ritmo, las dos semanas de ataque de DEDALE serían hasta 1,2
millones de procesos. Leerlos todos a 0,2 segundos cada uno son 68 horas seguidas. Sin repetir los iguales, unas 14.

**5. El ruido decide.** La v4 deja 0,06 alertas por equipo y hora en COMISET y ninguna en DEDALE. Para no pasar de 0,06 leyendo todos los procesos, el
modelo solo podría equivocarse en uno de cada 245 en COMISET y en uno de cada 2.000 en DEDALE. Con el tope que propone el protocolo de E3, 0,10,
serían uno de cada 150 y uno de cada 1.200. En AuditBench, cinco modelos grandes encontraron los cinco ataques de un conjunto público, pero marcaron
por error **entre el 8 % y el 80 % de los fragmentos normales**. Por eso primero filtra el motor.

**6. Un agente más elaborado no acierta más.** Alert-Bench compara cinco formas de investigar una alerta con tres modelos. Ninguna gana siempre y gastar
más no ayuda. Descartan más ataques cuando sus búsquedas vuelven vacías, y cuando cambian de opinión suelen estropear un acierto. En un trabajo
anterior de los mismos autores, las cinco dejaron pasar al menos el 40,4 % de las alertas de ataque.

**7. El agente vería poco grafo.** Solo 10 de las 69 campañas de la v2 lo tienen, y todas son de APT29. El grafo, la prioridad y el portal siguen
leyendo la v2.

## Qué hay que cerrar

### Antes del piloto, que usa datos ya vistos

**1. Fijar la v4** (E0.1). No hay ninguna marca de versión en los repositorios y el motor ha cambiado cada día desde el 26 de diciembre.
*Cerrado cuando* la v2 y la v4 tienen la suya y una sola orden compara cualquier variante con ellas: acciones, campañas, ruido y tiempo.

**2. Rareza y riesgo** (E1.5 y E1.8). Lo raro que es un proceso frente a la actividad normal, y lo que suman sus señales y las de sus padres. Es la
línea base que los modelos tienen que superar, y también el filtro que decide qué leen. *Cerrado cuando* está medido sin modelos y se sabe cuántos
procesos pasan el filtro por equipo y hora, y qué parte de los del ataque queda dentro. Lo que el filtro deja fuera, el modelo no lo puede encontrar.

**3. El resumen de proceso.** Un texto con el padre, la orden, los ficheros, las conexiones y el PowerShell de un proceso. Falta resolver:

- **De dónde sale.** El evento normalizado no guarda el identificador único del proceso (`ProcessGuid`), así que hay que leerlo del registro
  original. PowerShell solo trae el número de proceso, que se reutiliza.
- **Cuánto ocupa.** El plan contaba con unos 1.000 *tokens*. Laya lee 512 en su versión clásica y 73.728 en la nueva. Se mide cuántos resúmenes pasan
  de cada límite y se fija uno igual para todos los modelos.
- **Qué no lleva.** Ni nombres de equipo, ni usuarios, ni el de la captura, para que el modelo no reconozca el ataque de memoria.

*Cerrado cuando* se generan siempre iguales para APT29 y para la actividad normal, y se sabe cuántos son y cuánto ocupan.

**4. Un solo punto de acceso a los modelos,** en el servidor. Guarda cada pregunta y cada respuesta con el modelo, la versión y la fecha, para repetir
las cifras sin volver a preguntar. Se construye con un proveedor simulado y casos inventados, así que no necesita ningún modelo. *Cerrado cuando* se
cambia de proveedor con un ajuste y, sin ninguno, el motor da lo mismo y no espera.

**5. El protocolo de E3** (E3.1). Ya están escritos las medidas, los márgenes, las citas, la manipulación y cuándo parar. Antes de fijarlo hay que
cambiar tres cosas:

- **Con qué datos se decide.** Cuenta con una sesión nueva de laboratorio o con las capturas de Linux. Aquí se propone DEDALE (punto 7).
- **Qué procesos lee el modelo.** Parte de todos los que no tienen alerta y filtra solo si no caben. Con el ruido medido, conviene filtrar desde el
  principio.
- **Las tres piezas juntas.** Mide cada una por separado. Falta la combinación, que es la pregunta de partida.

| | Variante | Qué responde |
|---|---|---|
| 0 | v4 | De dónde se parte |
| 1 | v4 con rareza y riesgo | Qué se consigue sin modelos |
| 2 | v4 con el modelo rápido | ¿Encuentra acciones de ataque que la 1 no ve, con el mismo número de revisiones? |
| 3 | v4 con el agente revisor | ¿Juzga un caso mejor que **una sola llamada** al mismo modelo? |
| 4 | v4 con los dos | ¿Se ayudan o se estorban? |

*Cerrado cuando* está fijado en el repositorio antes de la primera medida. Si en el piloto el modelo no supera a la variante 1, no pasa
a la prueba final.

### Antes de la prueba final, que se hace una sola vez

**6. Secuencias** (E1.7). Tres de las acciones que faltan (4.B.1, 8.C.1 y 14.B.2) son sucesiones de pasos normales, y una regla puede verlas. Si se
deja para después, el mérito sería del modelo y habría que repetir la prueba con otro motor. *Cerrado cuando* cada una tiene su regla, o su motivo
para no tenerla, y queda fijada la versión que irá a la prueba final.

**7. DEDALE, semanas 3 y 4.** *Propuesta.* Se abren una sola vez, con las reglas, el riesgo y los modelos ya fijos, y E1.9 se queda con APT29, APT3 y
COMISET. No se pierde nada: las reglas solas son la variante 0 de la misma prueba. Tiene tres límites: es una sola campaña, no trae PowerShell y en F6
ya se usaron sus alertas publicadas, aunque no sus registros. *Cerrado cuando* Javier lo aprueba y se comprueba, sin mirar el ataque, que la copia es
la última versión y con qué campo se une cada etiqueta a su registro.

**8. Que la propuesta del modelo pueda completar una campaña.** En el piloto solo entra en la lista de revisión, sin tocar los patrones. Si funciona,
la prueba final mide también si ayuda a cerrar un ataque por etapas. Los patrones solo entienden técnicas y tácticas de ATT&CK, así que el modelo
elige de una lista cerrada: credenciales, movimiento lateral, descubrimiento, persistencia, escalada, otra o ninguna. *Cerrado cuando* un modelo de
mentira, que contesta al azar, demuestra dos cosas: apagado, las campañas son idénticas una a una; encendido, ninguna nace solo de señales.

### Antes de probar el agente

**9. Casos con su respuesta correcta.** Salen de la revisión a ciegas de los 117 casos y, además, de las 18 campañas nuevas de la v4, que nadie ha
revisado. Hay que preparar antes un segundo lote con ellas, para que la revisión de enero sea una sola. Un modelo no cuenta como segundo revisor.
*Aviso:* solo 5 de las 69 campañas de la v2 son ruido. Con cinco no se mide si el agente reconoce una falsa alarma. Se añadirían las 105 que abrió la
v3 en actividad normal, aunque se parecen mucho entre sí.

**10. Consultas sobre la v4.** La API ya da el incidente, sus evidencias, las alertas y la ruta. Falta buscar registros por equipo, proceso y hora.
Además, la versión está escrita en el código y es la v2. *Cerrado cuando* la versión es un ajuste, el agente lee la v4 sin poder escribir y el portal
sigue con la v2. Por los fallos publicados, una búsqueda vacía tiene que llegarle como «sin datos», no como «es normal», y no se corrige a sí mismo en
la misma conversación.

## Fechas

| Cuándo | Qué | Quién |
|---|---|---|
| Hasta el 7 de enero | 1, 2 y 6, que son de E0 y E1, de uno en uno. Preparar el segundo lote de revisión | Código, con el visto bueno de Javier en cada paso |
| 8 – 31 de enero | 9. Revisión a ciegas: 117 casos y 18 campañas | Javier |
| 1 – 5 de febrero | MVP | |
| Desde el 8 de febrero | 3, 4, 5 y 7, y el piloto con el primer modelo. Después, 8, 10 y la prueba final | Código |

E1.2, E1.3, E1.6 y el segundo bloque de E1.4 han llevado entre 35 y 93 minutos cada uno, desde fijar las condiciones hasta tener el resultado. **El
ritmo lo marca la revisión humana, no el código.** Pasar por el motor las dos semanas de DEDALE serían unas 11 horas: leer 20 horas llevó unos 40
minutos.

## Qué decide Javier

1. **¿Se guardan las semanas 3 y 4 de DEDALE para una sola prueba final?** Recomendado: sí. No hay otra captura igual en disco.
2. **¿El modelo lee solo los procesos con señal o raros?** Recomendado: sí. Lo aprobado el 26 de diciembre hablaba de todos los que no tienen alerta.
3. **¿Modelos en el equipo o por API?** El 25 de diciembre se decidió API y el 26, empezar por los abiertos. Recomendado: el rápido en el equipo y el
   agente por API, con un límite de gasto que ponga Javier. La versión clásica de Laya ocupa unos 0,8 GB y Rizzo Flow, 4,4 GB más su motor. GPT-OSS-20B
   necesita 16 GB de memoria y la GPU tiene 8. El entorno para la GPU ya está montado; faltan los pesos.
4. **¿Se mantiene el 5 de febrero** para empezar con los modelos (riesgo R15 del [ROADMAP](ROADMAP.md))? Recomendado: sí. Lo del motor no los necesita.
5. **¿Otra sesión de laboratorio en Windows?** Sería la única prueba con PowerShell, y un ataque que ningún modelo puede conocer. Hay que montar de
   nuevo la máquina virtual, que ya no existe. Recomendado: después del MVP, y aprovecharla para la demo con varios ataques (E6).

## Qué no hace falta esperar

- **Linux (E2),** pasar el portal a la v4, las pruebas largas de E5 y el afinado de un modelo (E3.4).
- **evtx-baseline** (621 MB, sin descargar). Sigue siendo lo único público que mediría el ruido en PowerShell y Security. Sin él, ese ruido queda sin
  medir, tanto el de las reglas como el de los modelos.
- **La vía A,** ordenar alertas, no depende de este motor. Usa AIT, que ya está en disco con cada alerta etiquetada. Sirve para estrenar el punto 4.

## Fuentes

- **Agentes que revisan alertas.** Tsegai y Gao, Alert-Bench, taller *Agents in the Wild* de NeurIPS 2026
  ([arXiv:2612.08243](https://arxiv.org/abs/2612.08243)). Tsegai et al., 2026 ([arXiv:2610.10608](https://arxiv.org/abs/2610.10608)): su propio
  sistema baja los ataques perdidos del 40,4 % al 3,1 % con un segundo revisor aparte y más pruebas para descartar, medido en los mismos datos con los
  que se diseñó.
- **Modelos que leen registros.** Anand et al., AuditBench, 2026 ([arXiv:2606.10281](https://arxiv.org/abs/2606.10281)). La cifra es de su
  clasificación sobre DARPA OpTC: de 12 a 116 fragmentos normales marcados de 145. Un fragmento no es un proceso, así que orienta y no se compara.
- **Banco de pruebas con CAM-LDS.** Chen et al., CyberClear, 2026 ([arXiv:2609.32424](https://arxiv.org/abs/2609.32424)).
- **Por qué manda el ruido.** Axelsson, «The base-rate fallacy and the difficulty of intrusion detection», ACM TISSEC, 2000
  ([10.1145/357830.357849](https://doi.org/10.1145/357830.357849)).
- **DEDALE.** Clases de las etiquetas: [página de descarga](https://dedale.inria.fr/download.html).
- **Modelos.** [Laya](https://huggingface.co/convaiinnovations/laya), [Rizzo Flow](https://huggingface.co/rizzoaiacademy/rizzo-flow) (sus autores no
  lo han probado en Linux) y [GPT-OSS-20B](https://huggingface.co/openai/gpt-oss-20b). Consultados el 28-12-2026.
- **Medidas propias.** [Reglas propias](v4-reglas-propias.md), [registros y ruido](v4-registros.md), [sistema](v4-sistema.md) y
  [prioridad](../scoring/model.md). El recuento de procesos es una medida suelta del 28-12-2026 sobre los datos ya usados en E1.3.
