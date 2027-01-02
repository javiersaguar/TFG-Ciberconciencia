# Denegación de servicio (E4.1)

*02-01-2027.* **Estado: paso 1 de 4 hecho.** Los datos están leídos y el protocolo, fijado. El detector no existe todavía.

**En una frase:** contar tráfico no basta para ver estos ataques. Lo que los delata es la cantidad de **conexiones nuevas** por segundo, y en ICMP, los paquetes.

## Qué se quiere

Hoy Zenit no avisa de ninguna denegación de servicio. Se quiere detectar **mientras ocurre**, con un aviso por episodio que diga a quién atacan, con qué
protocolo y desde cuántos orígenes. Técnicas: inundación directa (`T1498.001`) e inundación de conexiones (`T1499.001`).

No es un patrón de secuencia como P1, P2 o P3: no hay etapas, hay un exceso. Por eso es un detector por ventanas.

## Los datos: Orion 2026

[Orion 2026](https://www.uel.br/grupos/orion/datasets/orion-2026.html) (CC BY 4.0, [artículo](https://doi.org/10.1109/ACCESS.2026.3738009)) son cinco días de
tráfico de un laboratorio, 25,7 millones de flujos etiquetados. Un flujo resume una conexión: quién, con quién, cuántos paquetes y cuánto duró.

| Día | Qué trae | Papel |
|---|---|---|
| 1 | Solo tráfico normal | **Evaluación:** falsas alarmas |
| 2 | Solo tráfico normal | Ajuste |
| 3 | 8 ataques de media hora a un servidor | Ajuste |
| 4 | 8 ataques a un servidor | **Evaluación** |
| 5 | 8 ataques a dos o tres servidores a la vez | **Evaluación** |

El reparto se fijó en noviembre, antes de mirar resultados. `eval/dos/orion.py` se niega a abrir los días de evaluación. De ellos solo se conocen la cabecera, el
recuento por etiqueta y el horario que publica el propio conjunto.

## Qué se ve en los días de ajuste

Por segundo, en ventanas de 10 segundos ([cifras completas](../eval/resultados/dos/perfil-orion.json)):

| Qué recibe el servidor | Flujos nuevos, mediana | Flujos nuevos, máximo | Paquetes, mediana | Paquetes, máximo |
|---|---:|---:|---:|---:|
| Web, tráfico normal (día 3) | 18 | **38** | 300 | 732 |
| Web, los seis ataques TCP | **321 a 353** | 411 a 439 | 959 a 1.324 | 1.495 |
| UDP, tráfico normal (día 2) | 0,1 | **0,2** | 671 | **1.366** |
| UDP, ataque | **329** | 408 | **852** | 1.659 |
| ICMP, tráfico normal | 0 | 0 | **0** | **0** |
| ICMP, ataque | 0 | 0,1 | **772** | 803 |

- **Las conexiones nuevas separan muy bien.** En el ataque típico son nueve veces el máximo normal.
- **El volumen engaña.** El ataque UDP mueve menos paquetes que un pico normal del mismo servidor.
- **ICMP es la excepción:** 2,5 millones de paquetes en solo 15 flujos. Hay que contar paquetes, comparados con lo normal de ese protocolo.

## Cuatro trampas de los datos

| Trampa | Qué se ha hecho |
|---|---|
| Los días 1 y 2 llaman de otra forma a 57 columnas | Se traducen las que se usan |
| Los flujos se cortan a los 120 segundos, y al seguir a veces se cambian origen y destino. El 42 % de los paquetes del ataque ICMP parecía ir contra el atacante | Se cuentan los paquetes que recibe cada equipo, en los dos sentidos |
| El equipo atacante recibe tantas respuestas ICMP como envía: también parece víctima | **Por resolver** en el detector |
| El CSV no dice cuándo llegó cada paquete | Se reparten por igual mientras dura el flujo |

La unidad de la duración, que no está documentada, son microsegundos: cuadra con los paquetes por segundo de cada fila.

## Cómo se va a detectar

Propuesta, para decidir en el paso 2:

1. **Por cada destino y protocolo**, cada 10 segundos, se cuentan flujos nuevos y paquetes recibidos.
2. **Se compara con lo normal de ese destino**, aprendido de su propio pasado, y no con un número fijo. Los valores de ejemplo de
   [FastNetMon](https://github.com/pavel-odintsov/fastnetmon/blob/master/src/fastnetmon.conf), una herramienta muy usada, son 20.000 paquetes o 3.500 flujos por segundo: con ellos
   no saltaría ninguno de estos ataques.
3. **El exceso se acumula** entre ventanas antes de avisar (CUSUM), como en [Wang, Zhang y Shin, 2004](https://doi.org/10.1109/TDSC.2004.34). Un pico suelto no avisa; un exceso que dura, sí.
4. **Un aviso por episodio,** con el formato OCSF de las campañas.

## Cómo se va a medir

Un **objetivo atacado** es un servidor durante un ataque. Según el horario publicado hay 26: 8 el día 4 y 18 el día 5.

| Medida | Límite, fijado el 02-01-2027 |
|---|---|
| Objetivos detectados, días 4 y 5 | Al menos 24 de 26 |
| Falsas alarmas el día 1 | Como mucho una |
| Falsas alarmas los días 4 y 5, fuera de los ataques | Como mucho una por día |
| Retraso con contadores periódicos | Mediana de 30 segundos como máximo |
| Retraso con flujos ya cerrados | Se mide y se publica, sin límite |

- **Los límites son objetivos propios,** no salen de una norma.
- **Detectar** es avisar del servidor correcto entre el inicio del ataque y dos minutos después de su final, que es lo que tarda en cerrarse un flujo. Acusar al equipo atacante cuenta como falsa
  alarma.
- **Se compara** con contar solo paquetes, para saber si lo demás aporta algo.
- **Los días 1, 4 y 5 se abren una vez,** con el detector cerrado y subido.
- **El retraso se da de dos formas** porque un sensor real puede enviar contadores cada pocos segundos o esperar a que el flujo acabe. En el día 3, la mitad de los flujos de ataque tarda un minuto en cerrarse.

**Segunda prueba, con otros datos.** [BOUN DDoS](https://data.mendeley.com/datasets/mfnn9bh42m/1) tiene tráfico real de una universidad y ataques con hora publicada. No se
ajusta nada con él. Sus capturas duran ocho minutos, así que pondrá a prueba cuánto pasado necesita el detector.

## Lo que Orion no puede demostrar

- **Que se distinga un ataque repartido.** El día 4 se anuncia como cuatro atacantes, pero en el CSV todo el ataque sale de una dirección.
- **Que el servicio se cayera.** No hay medidas de respuesta. El aviso dirá «impacto sin confirmar».
- **Que funcione en una red real.** Es un laboratorio con 60 equipos, y los ataques de evaluación usan la misma red y los mismos tipos que los de ajuste.
- **Los ataques lentos,** que ocupan pocas conexiones durante mucho tiempo.

## Pasos

- [x] **1. Datos y protocolo.** Esta página.
- [ ] **2. Detector.** Elegir y calibrar con los días 2 y 3. Cálculo en Python, con pruebas.
- [ ] **3. Llevarlo a Flink,** con la entrada de flujos y un aviso por episodio. Comprobar que da lo mismo que el cálculo.
- [ ] **4. Evaluación única** con los días 1, 4 y 5, y con BOUN. Resultado y límites aquí.

## Repetir

```bash
.venv/bin/python -m eval.dos.orion      # veinte segundos; lee el ZIP del disco externo
```
