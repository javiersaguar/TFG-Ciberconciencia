# Detección mixta: qué hay que cerrar antes de probarla

**Propuesta del 28-12-2026, pendiente de Javier.** No se ha descargado ningún modelo ni creado ninguna clave. Desarrolla el bloque
[E3](plan-extras.md) del plan. Lo que cambia algo ya aprobado va marcado como *propuesta*.

**La pregunta:** ¿un modelo rápido y un agente revisor añaden algo al motor actual, la [v4](v4-sistema.md), que no dé ya una cuenta sencilla?

## En resumen

- **El motor está casi listo.** Falta fijarlo y construir la cuenta sencilla con la que se compara: lo raro que es un proceso y el riesgo que
  acumula. Sin ella, el modelo se llevaría el mérito de una suma.
- **Lo que más condiciona es el examen.** APT29 ya casi no deja margen, las capturas previstas son de Linux y el motor lee Windows, y la que sí
  sirve solo se puede abrir una vez.
- **El modelo no puede leer todos los procesos,** ni por tiempo ni por ruido. Leería los que ya tienen una señal o son raros.
- **Casi todo se cierra sin modelos,** antes de los exámenes. Así se respeta la decisión de no empezar con ellos hasta el 5 de febrero.

## Cómo encajan las tres piezas

```
                 ┌─► alertas y señales ─────────────────────┐
registro ─► v4 ──┤                                          ├─► P1, P2, P3 ─► campaña ─► agente ──► informe
                 └─► resumen de proceso ─► modelo ─► señal ─┘                            revisor    con citas
                     (con señal, o raro)   rápido
```

| Pieza | Qué lee | Qué deja | Qué no puede hacer |
|---|---|---|---|
| **Motor (v4)** | Todos los registros | Alertas, señales y campañas | Depender de un modelo |
| **Modelo rápido** | El resumen de un proceso sin alerta que tiene una señal o es raro | Otra señal, rotulada como suya | Dar una alerta o abrir una campaña |
| **Agente revisor** | Una campaña y, con consultas de solo lectura, sus registros | Un informe con citas y un veredicto: real, dudosa o sin datos | Cerrar, borrar o rebajar una campaña |

## Qué ha salido al prepararlo

**1. APT29 ya no sirve para decidir.** Con 38 de 51 acciones con alerta quedan 13: siete tienen una señal, tres esperan a las secuencias, dos no se
distinguen del uso normal y una se ve en otro registro del mismo hecho. Con tan pocas no se distingue una mejora pequeña. Además, la captura es
pública desde 2020 y un modelo puede haberla visto.

**2. El examen previsto no vale para este motor.** E3.3 se iba a decidir con CAM-LDS, AttackMate y el laboratorio. Las dos primeras son de Linux, y
la v4 solo lee Windows. Además marcan cuándo empieza cada paso, no qué registros son del ataque, y CAM-LDS ya forma parte de un banco de pruebas
público para agentes (CyberClear). La del laboratorio es pequeña y ya se ha usado para desarrollar.

**3. La que sirve solo se abre una vez.** Son las semanas 3 y 4 de DEDALE: Windows, de 2025 y con cada registro etiquetado como normal, malicioso o
relacionado con el ataque. E1.9 preveía abrirlas, si Javier lo aprobaba, para medir las reglas solas. Después de eso, la detección mixta no tendría
con qué examinarse.

**4. Los 1.030 procesos de APT29 no son lo normal.** Medido el 28-12-2026 en actividad sin ataques:

| | Procesos nuevos por equipo y hora | De ellos, distintos | Mayor ráfaga en un equipo |
|---|---:|---:|---:|
| COMISET, parte de ajuste | 14,7 | 9 % | 749 en un minuto |
| DEDALE, 20 horas de las semanas 1 y 2 | 122,2 | 21 % | 43 en un minuto |

*Distintos:* mismo padre, mismo programa y misma orden, sin contar los números. A ese ritmo, las dos semanas de ataque de DEDALE serían hasta 1,2
millones de procesos. Leerlos todos a 0,2 segundos cada uno son 68 horas seguidas.

**5. El ruido decide.** La v4 deja 0,06 alertas por equipo y hora en COMISET y ninguna en DEDALE. Para no pasar de 0,06 leyendo todos los procesos, el
modelo solo podría equivocarse en uno de cada 245 en COMISET y en uno de cada 2.000 en DEDALE. En AuditBench, cinco modelos grandes encontraron los
cinco ataques de un conjunto público, pero marcaron por error **entre el 8 % y el 80 % de los fragmentos normales**. Por eso primero filtra el motor.

**6. Un agente más elaborado no acierta más.** Alert-Bench compara cinco formas de investigar una alerta con tres modelos. Ninguna gana siempre y gastar
más no ayuda. Descartan más ataques cuando sus búsquedas vuelven vacías, y cuando cambian de opinión suelen estropear un acierto. En un trabajo
anterior de los mismos autores, las cinco dejaron pasar al menos el 40,4 % de las alertas de ataque.

**7. El agente vería poco grafo.** Solo 10 de las 69 campañas de la v2 lo tienen, y todas son de APT29. El grafo, la prioridad y el portal siguen
leyendo la v2.

## Qué hay que cerrar

### El motor

**1. Fijar la v4** (E0.1). No hay ninguna marca de versión en los repositorios y el motor ha cambiado cada día desde el 26 de diciembre.
*Cerrado cuando* la v2 y la v4 tienen la suya y una sola orden compara cualquier variante con ellas: acciones, campañas, ruido y tiempo.

**2. Rareza y riesgo** (E1.5 y E1.8). Lo raro que es un proceso frente a la actividad normal, y lo que suman sus señales y las de sus padres. Es la
línea base que los modelos tienen que superar, y también el filtro que decide qué leen. *Cerrado cuando* está medido sin modelos y se sabe cuántos
procesos pasan el filtro por equipo y hora, y qué parte de los del ataque queda dentro. Lo que el filtro deja fuera, el modelo no lo puede encontrar.

**3. Secuencias** (E1.7). Tres de las acciones que faltan (4.B.1, 8.C.1 y 14.B.2) son sucesiones de pasos normales, y una regla puede verlas. Si se
deja para después, el mérito sería del modelo y habría que repetir el examen con otro motor. *Cerrado cuando* cada una tiene su regla, o su motivo
para no tenerla, y queda fijada la versión que irá al examen.

### El examen

**4. Reservar DEDALE, semanas 3 y 4.** *Propuesta.* Se abren una sola vez, con las reglas, el riesgo y los modelos ya fijos, y E1.9 se queda con APT29,
APT3 y COMISET. No se pierde nada: las reglas solas son la variante 0 del mismo examen. Tiene tres límites: es una sola campaña, no trae PowerShell y en
F6 ya se usaron sus alertas publicadas, aunque no sus registros. *Cerrado cuando* Javier lo aprueba y se comprueba, sin mirar el ataque, que la copia es
la última versión y con qué campo se une cada etiqueta a su registro.

**5. Las respuestas correctas.** Hacen falta dos:

- **De procesos.** Para desarrollar, salen de las 51 acciones de APT29. Las de DEDALE ya existen y no se miran.
- **De campañas.** La revisión a ciegas de los 117 casos y, además, las 18 campañas nuevas de la v4, que nadie ha revisado. Antes hay que preparar un
  segundo lote con ellas, para que la revisión de enero sea una sola. Un modelo no cuenta como segundo revisor.

*Aviso:* solo 5 de las 69 campañas de la v2 son ruido. Con cinco no se mide si el agente reconoce una falsa alarma. Se añadirían las 105 que abrió la
v3 en actividad normal, aunque se parecen mucho entre sí.

### La conexión

**6. El resumen de proceso.** Un texto con el padre, la orden, los ficheros, las conexiones y el PowerShell de un proceso. Falta decidir:

- **De dónde sale.** El evento normalizado no guarda el identificador único del proceso (`ProcessGuid`), así que hay que leerlo del registro
  original. PowerShell solo trae el número de proceso, que se reutiliza.
- **Cuánto ocupa.** El plan contaba con unos 1.000 *tokens*. Laya lee 512 en su versión clásica y 73.728 en la nueva. Se mide cuántos resúmenes pasan
  de cada límite y se fija uno igual para todos los modelos.
- **Cuándo se escribe.** Poco después de arrancar el proceso, al terminar, o las dos veces. De ahí sale la latencia.
- **Qué no lleva.** Ni nombres de equipo, ni usuarios, ni el de la captura, para que el modelo no reconozca el ataque de memoria.

*Cerrado cuando* se generan siempre iguales para APT29 y para la actividad normal, y se sabe cuántos son y cuánto ocupan.

**7. La entrada de la señal.** Los patrones solo entienden técnicas y tácticas de ATT&CK, así que el modelo elige de una lista cerrada: credenciales,
movimiento lateral, descubrimiento, persistencia, escalada, otra o ninguna. Su señal sigue el camino de las 224 reglas que hoy solo dejan señal.
*Cerrado cuando* un modelo de mentira, que contesta al azar, demuestra tres cosas: apagado, las alertas y las campañas son idénticas una a una;
encendido, ninguna campaña nace solo de señales; y si no contesta, el motor sigue sin esperarlo.

**8. Las consultas del agente.** La API ya da el incidente, sus evidencias, las alertas y la ruta. Falta buscar registros por equipo, proceso y hora.
Además, la versión está escrita en el código y es la v2. *Cerrado cuando* la versión es un ajuste, el agente lee la v4 sin poder escribir y el portal
sigue con la v2.

**9. Un solo punto de acceso a los modelos,** en el servidor. Guarda cada pregunta y cada respuesta con el modelo, la versión y la fecha, para repetir
las cifras sin volver a preguntar. Hereda dos reglas del [copiloto](../frontend/docs/copiloto-rag.md): cada afirmación cita un registro que se puede
comprobar, y el texto de los registros son datos, nunca instrucciones. *Cerrado cuando* se cambia de proveedor con un ajuste y el motor funciona igual
sin ninguno.

### El protocolo

**10. Fijarlo antes de la primera medida.** El borrador es este.

| | Variante | Qué responde |
|---|---|---|
| 0 | v4 | De dónde se parte |
| 1 | v4 con rareza y riesgo | Qué se consigue sin modelos |
| 2 | v4 con el modelo rápido | ¿Encuentra procesos de ataque que la 1 no ve, con el mismo ruido? |
| 3 | v4 con el agente revisor | ¿Juzga una campaña mejor que **una sola llamada** al mismo modelo? |
| 4 | v4 con los dos | ¿Se ayudan o se estorban? |

- **Medida principal del modelo rápido:** procesos de ataque sin alerta que encuentra, con el mismo ruido que la variante 1.
- **Medida principal del agente:** aciertos frente a la revisión humana. Además, cuántas de sus citas existen y respaldan lo que dice.
- **En los dos:** intervalo de confianza, cuántos casos hacen falta para concluir algo, latencia mediana y p95, también en ráfaga, coste y si repite
  la respuesta.
- **Reglas del agente, por los fallos publicados.** Una búsqueda vacía es «sin datos», no «es normal». No se corrige a sí mismo en la misma
  conversación. Se guarda qué ha consultado y qué ha recibido.
- **¿Recuerda la captura?** Se repite APT29 con otros nombres de fichero, direcciones y dominios. Si acierta menos, estaba recordando.
- **¿Se deja engañar?** Instrucciones escondidas en una orden o en un nombre de fichero (E3.6).
- **Parada.** Primero, un piloto con datos ya vistos. Si ahí el modelo no supera a la variante 1, DEDALE no se abre para él.
- **Entra como complemento** si mejora con el intervalo por encima de cero, no añade campañas en actividad normal y se puede apagar. En el núcleo no
  puede entrar, porque depende de un modelo.

## Fechas

| Cuándo | Qué | Quién |
|---|---|---|
| Hasta el 7 de enero | 1, 2, 3, 4, 6, 7 y 10, de uno en uno. Preparar el segundo lote de revisión | Código, con el visto bueno de Javier en cada paso |
| 8 – 31 de enero | 5. Revisión a ciegas: 117 casos y 18 campañas | Javier |
| 1 – 5 de febrero | MVP | |
| Desde el 8 de febrero | 8 y 9, el piloto y el examen | Código |

E1.2, E1.3, E1.6 y el segundo bloque de E1.4 han llevado entre 35 y 93 minutos cada uno, desde fijar las condiciones hasta tener el resultado. **El
ritmo lo marca la revisión humana, no el código.** Pasar por el motor las dos semanas de DEDALE serían unas 11 horas: leer 20 horas llevó unos 40
minutos.

## Qué decide Javier

1. **¿Se guardan las semanas 3 y 4 de DEDALE para el examen conjunto?** Recomendado: sí. No hay otra captura igual en disco.
2. **¿El modelo lee solo los procesos con señal o raros?** Recomendado: sí. Lo aprobado el 26 de diciembre hablaba de todos los que no tienen alerta.
3. **¿Modelos en el equipo o por API?** El 25 de diciembre se decidió API y el 26, empezar por los abiertos. Recomendado: el rápido en el equipo y el
   agente por API, con un límite de gasto que ponga Javier. La versión clásica de Laya ocupa unos 0,8 GB y Rizzo Flow, 4,4 GB más su motor. GPT-OSS-20B
   necesita 16 GB de memoria y la GPU tiene 8. El entorno para la GPU ya está montado; faltan los pesos.
4. **¿Se mantiene el 5 de febrero** para el primer modelo (riesgo R15 del [ROADMAP](ROADMAP.md))? Recomendado: sí. Lo de antes no los necesita.
5. **¿Otra sesión de laboratorio en Windows?** Sería el único examen con PowerShell, y un ataque que ningún modelo puede conocer. Hay que montar de
   nuevo la máquina virtual, que ya no existe. Recomendado: después del MVP, y aprovecharla para la demo con varios ataques (E6).

## Qué no hace falta esperar

- **Linux (E2),** pasar el portal a la v4, las pruebas largas de E5 y el afinado de un modelo (E3.4).
- **evtx-baseline** (621 MB, sin descargar). Sigue siendo lo único público que mediría el ruido en PowerShell y Security. Sin él, ese ruido queda sin
  medir, tanto el de las reglas como el de los modelos.
- **La vía A,** ordenar alertas, no depende de este motor. Usa AIT, que ya está en disco con cada alerta etiquetada. Sirve para estrenar el punto 9.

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
