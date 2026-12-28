# Traducción fiel de Sigma (E1.0)

Resultado del 26-12-2026. La v2 sigue siendo la versión de referencia y no se ha tocado; esto es el primer paso de la candidata v4.

**En una frase:** las mismas reglas, bien traducidas, dan alerta en 16 de las 51 acciones de APT29 en lugar de 13, conservan todas las
campañas correctas de la v2 y hacen mucho menos ruido.

| Medida | v2 | v4 (E1.0) |
|---|---:|---:|
| Reglas cargadas | 2.093 | 2.086 |
| Reglas que pueden saltar | 1.596 | **2.086** |
| Pruebas de regresión de SigmaHQ superadas | 159 de 186 | **186 de 186** |
| Acciones de APT29 con alerta | 13 de 51 | **16 de 51** |
| Campañas correctas de la v2 conservadas | 53 | **53 de 53** |
| Alertas por equipo y hora en COMISET, parte de ajuste | 2,59 | **0,57** |
| Registros por segundo, un proceso, solo reglas | 156 | **9.214** |

## Qué estaba mal

En la v2 la traducción estaba en dos sitios: el normalizador guardaba cada campo de Windows en una ruta de OCSF, y otro fichero decía a las
reglas dónde buscarlo. Cuando los dos no coincidían, la regla quedaba muda sin dar ningún error.

**497 de las 2.093 reglas no podían saltar** (el 24 %): 16 críticas, 235 altas, 197 medias, 43 bajas y 6 informativas. Por causa:

- **El registro se descartaba: 266.** Piden eventos para los que no había mapeador: todos los de System, Application y Windows Defender, y
  parte de los de Security.
- **El registro llegaba, pero la regla no saltaba: 224.** Unas buscan un campo que la traducción perdía. Otras usan variantes que el evaluador
  ignoraba: Sigma permite pedir `-f` y que valgan también `/f` y los guiones Unicode, o buscar un texto en Base64.
- **No pueden saltar en ningún sistema: 7.** El fallo es de origen.

El plan decía 340. Esa cuenta solo miraba los campos que faltaban; esta fabrica un registro para cada regla y comprueba si salta.

## Cómo está hecho

- **Una sola tabla**, `detection/v4/campos.yml`. La leen el normalizador y el motor, así que no pueden contradecirse. Lo que no tiene
  atributo propio en OCSF se guarda en `unmapped`, que es donde el esquema pide ponerlo.
- **Un solo compilador.** La misma regla se compila dos veces: con los nombres de Windows sobre el registro crudo y con las rutas de OCSF
  sobre el evento normalizado. Solo cambia dónde se busca cada campo.
- **Reglas retiradas.** Las 7 imposibles están en `retiradas.yml`, cada una con su motivo. No se cargan ni se cuentan.

**Cambio respecto al plan.** Decía completar `ocsf-tfg.yml`. Eso arreglaba los campos que faltan hoy y dejaba dos listas que mantener a mano.
Además, ese fichero está sellado con la v2.

## Las dos pruebas automáticas

1. **Toda regla cargada puede saltar.** Para cada regla se fabrica un registro que cumple lo que pide, usando solo los campos que Windows
   emite de verdad según la lista oficial de SigmaHQ. Si no salta, la prueba falla.
2. **La traducida da lo mismo que la original**, registro a registro. En las pruebas, sobre todos esos registros fabricados. En la medida,
   sobre los 3.648.385 registros de las capturas de desarrollo y los 1.224.250 de COMISET: **ninguna diferencia**. Otras
   14 líneas, de cuatro capturas, están cortadas en origen y no las lee ninguna de las dos.

Se añaden los 186 casos de regresión que publica SigmaHQ con sus propios registros.

## Campañas

P1, P2 y P3 son los de la v2, sin cambiar una línea. Solo cambian las alertas que reciben.

- **Se conservan las 53 correctas** y desaparecen 3 de las 11 que tenían el patrón equivocado: salían de reglas de Sysmon aplicadas a
  registros de otro tipo.
- **Aparecen 25 nuevas, y 13 son falsas.** Las abre `CollectGuestLogs.exe`, el agente de Azure de las máquinas grabadas. Windows anota cada
  apertura de LSASS dos veces, al pedirla (4656) y al usarla (4663). Son dos alertas de un solo hecho, y a P1 le bastan dos.
- **Arreglado en E1.1:** la pareja cuenta una sola vez. Quita las 13 y no pierde ninguna correcta. Ver [v4-aperturas.md](v4-aperturas.md).
- **Las otras 12 hay que revisarlas.** Seis coinciden con lo que se atacó en esa captura; son, por ejemplo, dos réplicas de directorio
  (DCSync). Las otras seis no coinciden.

**Cuidado al contar:** la etiqueta automática da por buena una campaña si su patrón es el esperado en la captura. Así pasarían por correctas
seis de las del agente de Azure. No se suman hasta revisarlas.

## Ruido

COMISET REAL, parte de ajuste: 1.269 horas de equipo y 1.224.250 registros, los mismos para las dos versiones. **De 3.291 alertas a 725: de
2,59 a 0,57 por equipo y hora.** Contando solo las 444 horas con procesos nuevos, la v4 da 1,63.

- **Ocho de cada diez alertas de la v2 eran el error de traducción.** Dos reglas de borrado de tareas programadas saltaban también con las
  escrituras: 2.622 alertas que no debían existir.
- **El 59 % lo causa un programa legítimo.** Deep Freeze, que devuelve los equipos del aula a su estado inicial, cambia el arranque y los
  volcados de memoria. Dos reglas lo ven como manipulación. Una excepción de la organización dejaría el ruido en 0,23.
- **No es comparable con las cifras anteriores.** El 0,95 de la memoria y el 0,15 que esperaba el plan salen de muestras de decenas de
  horas; estas, de 1.269. En la muestra del plan, la v4 da 0,14.
- **Límite.** COMISET no trae registros de Security ni de PowerShell, y de los accesos entre procesos solo se guardaron los que van a LSASS. El
  ruido de las reglas de Security recuperadas **no está medido**.

## Qué falta

- **Conectarla al sistema en marcha.** Hoy la v4 lee ficheros. El consumidor de Redpanda, el portal y la demo siguen con la v2.
- **Medir el ruido de Security y PowerShell** con otro conjunto de actividad normal: evtx-baseline, descargado
  el 28-12-2026, da el de Security y casi nada del de PowerShell. DEDALE no trae esos registros.
- **Revisar a mano las 12 campañas nuevas.** Están en `eval/resultados/v4/e1.1-campanas.csv`.
- ~~Más fuentes.~~ Hecho en E1.2 (PowerShell) y E1.3 (Sysmon 15, 17, 19 a 22 y 26).

## Repetirlo

Hacen falta `data/` y, para las campañas, Docker y ClickHouse.

```bash
python -m pytest detection/v4                      # 34 pruebas, un minuto
python -m eval.v4.medir banco /tmp/v4              # todas las capturas de desarrollo
python -m eval.v4.medir correlacion /tmp/v4        # P1, P2 y P3 en un Flink propio
python -m eval.v4.medir reglas /tmp/v4             # reglas de la v2 que no pueden saltar
python -m eval.v4.medir ruido /tmp/v4              # COMISET, parte de ajuste
python -m eval.v4.medir ruido-v2 /tmp/v4           # lo mismo con la v2, diez minutos
python -m eval.v4.medir resumen /tmp/v4 e1.0       # escribe eval/resultados/v4/e1.0*
```

La reserva de Windows y la parte de comprobación de COMISET no se han abierto.
