# La v4 dentro del sistema completo (E1.6)

**La v4 funciona como servicio y cumple las cinco condiciones.** Da las mismas alertas que leyendo los ficheros, también cuando se matan
procesos a mitad de la carga, y una alerta se puede consultar en menos de 1,1 s en los momentos más cargados de APT29.
RSigma no hace falta. El portal sigue con la v2.

Hasta ahora la v4 leía ficheros. Aquí se conecta a Redpanda y a ClickHouse, y se mide como lo que es: un servicio que recibe registros sin parar.
La v2 no se toca, y las dos pueden funcionar a la vez sobre la misma entrada.

## Cómo queda

```
raw.host.windows ─► servicio v4 ─┬─► norm.events.v4 ───► events_v4
 (el de la v2)                   ├─► det.alerts.v4 ────► alerts_v4
                                 ├─► det.signals.v4 ───► signals_v4
                                 ├─► det.evidence.v4 ──► P1, P2 y P3 (Flink) ─► det.campaigns.v4 ─► campaigns_v4
                                 ├─► det.memory.v4       lo que ya se ha contado en la última hora
                                 └─► dlq.v4              lo que no se ha podido leer, con su motivo
```

- **Un solo servicio normaliza y detecta.** En la v2 son dos, y entre ellos los registros se reparten sin mirar el equipo. La v4 no puede hacer eso:
  para no avisar dos veces de la misma apertura necesita ver los registros de un equipo en orden. En `raw.host.windows` ya llegan así, porque su
  clave es el equipo.
- **Repartir por equipo vuelve a ser posible.** La v2 dejó de hacerlo porque un equipo muy activo atascaba su partición: evaluaba 156 registros por
  segundo. La v4 evalúa 9.214 en la misma prueba.
- **Todo lo que sale de un lote se publica en una transacción de Kafka:** los eventos, las alertas, la memoria y la posición de lectura. Si un proceso
  muere a medias, no se publica nada y otro repite el lote. Sin esto se perderían alertas: la memoria diría que ya se había avisado y el aviso no
  habría salido.
- **La memoria está en Redpanda.** El proceso que hereda una partición lee antes lo que el anterior había apuntado.
- **P1, P2 y P3 son los de la v2,** con las mismas consultas. Cambian los nombres de los temas, que no leen lotes a medio publicar, y el
  [orden de los empates](#los-empates-de-un-milisegundo).
- **Una campaña hecha solo de señales no se guarda.** Se comprueba al escribir en ClickHouse.

**Qué queda fuera.** El portal, el grafo, las reglas de Datalog y la priorización siguen leyendo la v2. Cambiarlos de versión es otra decisión.

## Cómo se arranca

Con la instalación normal en marcha (`./scripts/up.sh all`) y los datos entrando en `raw.host.windows`:

```bash
docker exec -i clickhouse clickhouse-client --user tfg --password tfg --multiquery < infra/clickhouse/init/08_v4.sql
python -m detection.v4.servicio p0              # Crea los temas si no están. Uno por partición de la entrada como máximo
python -m detection.v4.guardar alertas senales
python -m detection.v4.guardar eventos
python -m detection.v4.correlacion CARPETA      # P1, P2 y P3 para Flink, en el orden en que se ejecutan
python -m detection.v4.guardar campanas
```

Cada proceso lleva su nombre (`p0`, `p1`…). Si uno se cae, se arranca otro con el mismo nombre y sigue donde estaba. No hay que limpiar nada.
Los pasos de Flink se lanzan como en la v2, y `detection/v4/correlacion.py` explica cómo.

## Condiciones, fijadas antes de la medida

Escritas el 27-12-2026. Si falla una de las cuatro primeras, el servicio no se da por bueno.

| Condición | Límite |
|---|---|
| **Las mismas alertas, una a una** | Las 209 capturas (3.648.385 registros) por Redpanda, con seis procesos. Alertas, señales y evidencias iguales a las de los ficheros en todo menos en la hora de detección. Ninguna de más, de menos ni repetida |
| **También si se cae un proceso** | Lo mismo, matando procesos sin avisar a mitad de la carga |
| **Las mismas campañas** | Las 84 de E1.3. Solo se admite la diferencia ya conocida de P3 cuando dos alertas llevan el mismo milisegundo, y se explica una a una |
| **Todo se guarda** | Las filas de ClickHouse son las publicadas |
| **Aguanta el ritmo real** | 60 segundos de COMISET (94.896 registros) a su ritmo, sin que la cola crezca. Lo mismo con el minuto más cargado de APT29, donde la v2 tardó hasta 21 s en dejar consultar una alerta |

Además se mide, sin límite previo, cuántos registros por segundo admite con 1, 2, 4 y 6 procesos, y cuánto tarda una alerta en poder consultarse.

**RSigma no hace falta de momento.** El plan lo dejaba para el caso de que el motor en Python no bastara. Se decide con esta medida.

## Resultados

Medido el 27-12-2026 en un entorno aparte, con Redpanda, ClickHouse y Flink propios (`eval/v4/sistema.py`,
[cifras completas](../eval/resultados/v4/e1.6.json)). En el mismo equipo corría a la vez la prueba de carga de E5, así que los tiempos son algo
peores que en un equipo libre.

| Condición | Resultado | |
|---|---|:--:|
| **Las mismas alertas** | 14.732 alertas, 13.025 señales y 18.273 evidencias. Ninguna falta, sobra ni cambia | ✔ |
| **También con caídas** | 12 procesos matados sin avisar, con entre 80.000 y 1.400.000 registros en la cola. Las cifras de arriba, idénticas | ✔ |
| **Las mismas campañas** | 84, con las mismas etapas. Una empieza en otra evidencia, por un empate | ✔ |
| **Todo se guarda** | Las mismas filas que mensajes, en alertas, señales, campañas y eventos | ✔ |
| **Ritmo real** | La cola se vacía sola en las tres pruebas | ✔ |

Los 982 registros que no se pueden leer acaban en `dlq.v4` con su motivo, los mismos que al leer ficheros.

### Cuánto tarda una alerta en poder consultarse

Con tres procesos, desde la hora a la que sale el registro hasta que la fila está en ClickHouse:

| Entrada, a su ritmo | Registros | En el peor segundo | Mediana | p99 | Máximo |
|---|---:|---:|---:|---:|---:|
| APT29, el minuto más cargado y sus vecinos | 120.588 | 2.474 | 0,43 s | 0,96 s | **0,96 s** |
| APT29, la ráfaga más fuerte y sus vecinos | 35.192 | 8.543 | 0,41 s | 0,81 s | **1,08 s** |
| COMISET, un minuto normal (los eventos) | 94.896 | 6.068 | 0,56 s | 0,96 s | **1,03 s** |

La v2, con seis detectores y el segundo día de APT29 entero, tuvo una mediana de 1,94 s, un p99 de 15,71 s y un máximo de 21,10 s
([medida](f7-rendimiento.md)). **No es la misma prueba:** aquí se han reproducido los dos momentos más cargados de ese día, y no el día entero.

### Cuántos registros por segundo

400.000 registros de actividad normal de COMISET, publicados de golpe:

| Procesos | Registros/s | Memoria de cada uno |
|---:|---:|---:|
| 1 | 2.960 | 278 MB |
| 2 | 3.494 | 247 MB |
| 4 | 5.475 | 257 MB |
| 6 | 5.506 | 259 MB |

**El límite es el reparto, no el motor.** De los 13 equipos de la muestra, a una de las seis particiones le tocan los que suman el 49 % de los
registros, y a otra, ninguno. Hasta que ese proceso no acaba, no acaba la prueba: por eso de cuatro a seis procesos no se gana nada. Cada proceso
mantiene unos 2.700 registros por segundo. Con más equipos y más particiones el reparto se iguala; medirlo es cosa de E5.

Como referencia, el minuto de COMISET de la prueba de ritmo trae 1.582 registros por segundo de media, y la v2 evaluaba 178 con un proceso y 836
con seis, aunque con otra captura.

### El motor, tres veces más rápido donde más costaba

La primera medida de capacidad dio unos 1.600 registros por segundo con un proceso, menos de lo esperado. La causa, vista en los 20.000 registros
del tramo más lento: los arranques de proceso eran el 4 % de los registros y se llevaban el 62 % del tiempo, porque se les aplican más de mil reglas, muchas con decenas de valores alternativos para un
mismo campo. Ahora esas alternativas se miran juntas en vez de una a una. En 49.184 registros las reglas que saltan y los campos que anotan son
idénticos, y evaluar las reglas va entre 1,8 y 3 veces más deprisa. Las pruebas de caídas, ritmo y capacidad están hechas con este cambio.

**RSigma no hace falta.** Con este motor, evaluar las reglas es el 42 % del trabajo con actividad normal y el 51 % en el minuto más cargado de APT29.
El resto es leer, normalizar y publicar. Un motor infinitamente rápido como mucho multiplicaría el servicio por 1,7 y por 2, a cambio de otra
dependencia y de volver a demostrar que da las mismas alertas.

### Los empates de un milisegundo

En la primera pasada, 2 de las 84 campañas empezaban en otra evidencia. Las dos son de P3, y la entrada era idéntica registro a registro.
La causa está en la v2: P3 mira qué evidencia va detrás de cuál, y cuando dos llevan el mismo milisegundo el orden es el de llegada. Barajando solo
los empates, fuera de Flink, salen los dos resultados que se habían visto, y ninguna de las otras 24 campañas de P3 cambia.

No es solo estética. El identificador de una campaña depende de su primera evidencia, así que al repetir la correlación podía quedar **la misma
campaña dos veces**. En la v4 los empates siguen un orden fijo, el que la v2 ya usa para numerar las etapas de un mismo segundo: escalada,
descubrimiento y persistencia. Con la evidencia llegando en un orden al azar salen las 84 campañas con las mismas etapas. Una,
`LSASS_campaign_03` en `PRD01`, empieza 61 segundos antes que en E1.3, porque ahora cuenta su primer paso.

### Dos registros con el mismo número

La v2 identifica un evento por captura, equipo, canal y número de registro. En los 400.000 registros de COMISET hay 543 números que un equipo usa
para dos registros de horas distintas. Encaja con Deep Freeze, que devuelve los equipos del aula a un estado anterior, y pasaría igual al recuperar
una copia de una máquina virtual. En la tabla de la v2 el evento nuevo taparía al antiguo. En `events_v4` la hora forma parte de la clave y se
guardan los dos. Las alertas no tenían este problema, porque su identificador sale del registro completo.

## Límites

- **Se ha probado en un entorno aparte.** Los servicios no se han arrancado todavía contra la instalación que usa el portal.
- **Flink trabaja por lotes,** como en la v2. Las campañas no salen solas: hay que lanzar P1, P2 y P3.
- **Un equipo va siempre al mismo proceso.** Un solo equipo no puede pasar de lo que admite un proceso.
- **Los eventos de las 209 capturas no se han guardado en ClickHouse,** solo sus alertas, señales y campañas. Las filas de eventos se han comparado
  en las pruebas de ritmo y de capacidad.
