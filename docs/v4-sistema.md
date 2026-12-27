# La v4 dentro del sistema completo (E1.6)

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
  segundo. La v4 evalúa 9.214.
- **Todo lo que sale de un lote se publica en una transacción de Kafka:** los eventos, las alertas, la memoria y la posición de lectura. Si un proceso
  muere a medias, no se publica nada y otro repite el lote. Sin esto se perderían alertas: la memoria diría que ya se había avisado y el aviso no
  habría salido.
- **La memoria está en Redpanda.** El proceso que hereda una partición lee antes lo que el anterior había apuntado.
- **P1, P2 y P3 son los de la v2,** con las mismas consultas. Solo cambian los nombres de los temas, y que no leen lotes a medio publicar.
- **Una campaña hecha solo de señales no se guarda.** Se comprueba al escribir en ClickHouse.

**Qué queda fuera.** El portal, el grafo, las reglas de Datalog y la priorización siguen leyendo la v2. Cambiarlos de versión es otra decisión.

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
