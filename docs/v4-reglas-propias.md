# Reglas propias, primer bloque (E1.4)

Cinco reglas nuevas en formato Sigma, en `detection/rules/windows/`. Se cargan en la candidata v4 junto a las de SigmaHQ. La v2 no cambia.

## Condiciones, fijadas antes de la medida final

Escritas el 27-12-2026. Una regla que no las cumple no se carga como alerta.

| Condición | Límite |
|---|---|
| **Comportamiento** | Sin nombres de fichero, direcciones, usuarios ni equipos de las capturas |
| **Origen** | Cita ATT&CK, documentación del fabricante o una regla pública |
| **Otra captura** | Salta sobre un programa del ataque en al menos una captura que no es APT29 |
| **Ruido** | Como mucho 0,01 alertas por equipo y hora en la parte de ajuste de COMISET: 12 en 1.269 horas |
| **Evasión** | Cambiar nombre, extensión o mayúsculas tiene que dejar una alerta. Si la da otra regla ya cargada, se dice cuál |
| **Campañas** | No se pierde ninguna de las 53 correctas de la v2 ni aparece ninguna nueva |
| **Traducción** | Las dos pruebas de E1.0, también para estas reglas |

**De dónde sale el límite de ruido.** El plan admite 1 alerta por equipo y hora en total y la v4 ya gasta 0,57. Quedan 0,43 para las 16 reglas
propias y para las públicas de E1.2. Con 0,01 por regla, las 16 gastan como mucho 0,16.

**Lo que ya se sabía al fijarlas.** Los borradores y sus variantes se han probado sobre APT29, las demás capturas de desarrollo y la parte de
ajuste. Por eso cumplir estas condiciones es un filtro, no una prueba de que generalicen. La prueba son la parte de comprobación de COMISET
(E1.9) y la reserva sellada (E7), que siguen sin abrir.

## Resultado

Medido el 27-12-2026 con las condiciones ya confirmadas en la rama (`fe0f9d4`). **Las cinco las cumplen y se cargan.**

| Medida | E1.0 | Con el primer bloque |
|---|---:|---:|
| Acciones de APT29 con alerta | 16 de 51 | **23 de 51** |
| Alertas por equipo y hora en COMISET, parte de ajuste | 0,57 | **0,57** |
| Alertas propias en las 74 capturas benignas | | **0** |
| Campañas correctas de la v2 conservadas | 53 de 53 | **53 de 53** |
| Campañas nuevas respecto a E1.0 | | **0** |
| Registros en los que traducida y original difieren | 0 | **0** de 4,9 millones |

| | Regla | Acciones de APT29 | Capturas de otros ataques | Alertas sobre programas normales |
|---|---|---|---:|---:|
| **a1** | Programa en carpeta escribible conecta a un puerto que no es web | 1.A.3 | 29 | 2 |
| **a2** | Programa en carpeta escribible abre una consola | 1.B.1 | 24 | 0 |
| **a3** | PowerShell ejecuta código guardado en un flujo alternativo | 11.A.1 | 1 | 0 |
| **c1** | Fichero copiado por la red a una carpeta temporal | 8.B.1 | 2 | 0 |
| **f2** | Un intérprete deja un fichero en `Windows\Temp` | 17.B.2, 9.A.1, 9.A.2 | 5 | 6 |

Fuera de APT29 dan 118 alertas y 110 son del ataque, revisadas una a una en `eval/resultados/v4/e1.4-1-propias.csv`. Las otras ocho son dos
conexiones de Winlogbeat, guardado en un escritorio, y seis registros de un guion que consulta el plan de energía. Las ocho salen en equipos
de laboratorio.

## Qué cambió respecto a los borradores

- **c1 y f2 ya no miran la extensión.** Cambiarla era una evasión gratis. Al quitarla, f2 ve además 9.A.1 y 9.A.2, y c1 gana una captura.
- **c1 no mira Escritorio, Descargas ni `AppData\Roaming`.** Con perfiles en red, un servidor de ficheros los escribe a diario.
- **a1 no cuenta las conexiones del equipo consigo mismo** y da una alerta por hora para el mismo programa y destino. Un solo programa de
  APT29 daba 348 iguales.
- **a3 admite todas las formas de leer un flujo:** `-Stream`, sus abreviaturas hasta `-s`, `-Stream:nombre` y `fichero.txt:nombre`.
  Comprobadas en PowerShell 5.1.
- **a1 y a2 miran cuatro carpetas más,** entre ellas Documentos y `Windows\Tasks`.

## Qué no demuestra esto

- **El ruido cero dice poco de tres reglas.** En esas 1.269 horas hay 18.638 procesos, pero solo 44 consolas y 11 órdenes de PowerShell. Los
  intérpretes escribieron 23 ficheros en `Windows\Temp`, y los 23 son la prueba que hace PowerShell al abrirse. Para a1 la muestra es mejor:
  1.398 conexiones, 304 desde carpetas escribibles y todas a puertos web.
- **f2 es la que más ruido dará en una empresa.** Los guiones de despliegue que corren como SYSTEM escriben ahí. Si al medir con evtx-baseline
  o DEDALE pasa del límite, baja a señal. Se perderían tres acciones.
- **9.A.1 y 9.A.2 dependen de un nombre.** El programa del ataque se llama `python.exe`, y f2 lo toma por un intérprete. Con otro nombre no
  saltaría y serían 21. Lo cubriría la regla c2, que sigue sin confirmar.
- **23 no es una cifra de generalización.** Las reglas se han escrito conociendo APT29. La prueba será la reserva sellada.

**Lo que sigue pudiendo esquivarlas:** usar el puerto 443 (a1), una carpeta que no esté en la lista (a1, a2 y c1) y ofuscar la orden (a3).
Renombrar el intérprete esquiva a f2, pero entonces salta otra regla de SigmaHQ al arrancar, salvo con Python.

## Repetirlo

```bash
python -m pytest detection/v4/test_propias.py            # 56 pruebas, segundos
python -m eval.v4.medir banco /tmp/v4                    # tres minutos con 20 procesos
python -m eval.v4.medir correlacion /tmp/v4
python -m eval.v4.medir ruido /tmp/v4
python -m eval.v4.medir resumen /tmp/v4 e1.4-1
```

Una regla nueva se añade en `detection/rules/windows/` y sus casos, con el mismo nombre de fichero, en `detection/rules/casos.yml`. Sin casos,
las pruebas fallan. El campo `agrupar` es propio de Zenit; otra herramienta de Sigma lo ignora.

# Segundo bloque: las otras once

## Condiciones, fijadas antes de la medida final

Escritas el 28-12-2026. Son las siete del primer bloque, con un cambio en la tercera:

| Condición | Límite |
|---|---|
| **Fuera de APT29** | Salta en otra captura, o sobre el registro que deja una orden publicada por otro, como las de [Atomic Red Team](https://github.com/redcanaryco/atomic-red-team). **La que no, se carga si cumple todo lo demás, pero sus acciones se cuentan aparte** |

**Por qué cambia.** El plan era grabar en el laboratorio propio las seis reglas que solo saltaban en APT29, y dejarlas como señal si no saltaban. La máquina
virtual ya no existe. Además, a las 2.855 reglas públicas de la v4 no se les pide haber saltado en ninguna captura: basta con que no hagan ruido.
Pedírselo solo a las propias sería medirlas con otra vara. Lo que no cambia es la cifra: las acciones sin confirmar no se suman a las confirmadas sin decirlo.

Las demás se aplican igual: ruido de 0,01 alertas por equipo y hora como mucho, en COMISET y también en DEDALE; las 53 campañas correctas siguen y no aparece ninguna en la
actividad normal; cambiar nombre, extensión o mayúsculas deja una alerta; y traducida y original coinciden.

**Lo que ya se sabía al fijarlas.** Los borradores se han vuelto a probar hoy sobre APT29, las demás capturas, COMISET (parte de ajuste) y DEDALE. En COMISET no
salta ninguno con la forma que se describe abajo. Cumplir las condiciones es un filtro, no una prueba de que generalicen.

## Qué se cambia respecto a los borradores

| | Borrador | Se carga así |
|---|---|---|
| **b1** | Tres extensiones fijas: `.doc`, `.xls` y `.pdf` | Cualquier lista de tres o más extensiones con alguna de documento |
| **b2** | Cualquier compresión de algo del perfil | Varias cosas del perfil a la vez, o una carpeta entera con `*`. Comprimir una sola carpeta es normal |
| **b3** | Solo por la extensión del comprimido | Además, cualquier fichero suelto en la raíz de `AppData\Roaming` o `AppData\Local`. Así, cambiar la extensión no la esquiva |
| **c2** | Solo ejecutables | Cualquier fichero. Se descuenta el instalador de Microsoft que se descomprime en `Windows\Temp\{GUID}` |
| **d1** | PsExec, por su nombre | Cualquier programa que esté suelto en `C:\Windows`, salvo el explorador. PsExec permite cambiar de nombre a su servicio |
| **d2** | Rutas literales | También con variables, como `%TEMP%`. Se descuentan los controladores de Defender |
| **e1** | Cualquier fichero de `C:\Users` | Escritorio, Documentos, Descargas, Imágenes, Música, Vídeos y OneDrive |
| **m1, m2 y m3** | Comparan la ruta | Comparan el nombre: Sysmon no registra que un fichero se mueva. Y solo cuentan si lo escribió un intérprete, otro equipo o un programa en carpeta escribible |
| **m3** | Lo borra cualquiera | Lo borra una consola o un programa en una carpeta temporal. Un instalador borra él mismo lo que creó |

**Dos correcciones a la propuesta:**

- **e1 no estaba confirmada.** Las 13 capturas que se le atribuían eran programas borrando sus propios temporales, no ficheros del usuario.
- **c2 sí lo está,** si no se mira la extensión: ve el volcado de memoria que deja Dumpert.

**Las reglas de PowerShell no pueden depender del idioma.** El registro 4103 llega traducido: `name="Include"; value="…"` en un Windows en inglés y
`nombre="Include"; valor="…"` en uno en español. Comprobado el 28-12-2026 en PowerShell 5.1.

**Qué se espera.** De 25 a 39 acciones con alerta: 10 de reglas confirmadas fuera de APT29 (2.A.1, 2.A.5, 4.A.1, 5.A.1, 7.B.2, 9.B.2, 9.B.5, 9.C.1, 9.C.4 y 10.A.1) y
4 sin confirmar (2.A.4, 3.A.1, 8.C.3 y 9.C.2). Aquí sí se conocen de antemano: las reglas se han escrito mirando esas acciones.

**Las tres con memoria** usan el formato de [secuencias de Sigma](https://sigmahq.io/docs/meta/correlations.html) (`temporal_ordered`): dos o tres reglas normales y cuánto tiempo puede pasar entre
la primera y la última. Se guardan en la memoria que ya tiene el servicio de la v4, no en Flink como decía la propuesta. Allí ya llegan en orden los registros de cada equipo y
no se pierde nada si se cae un proceso.

## Resultado del segundo bloque

Medido el 28-12-2026. **Las once cumplen las condiciones y se cargan.** Con ellas, la v4 tiene 2.871 reglas.

| Medida | E1.3 | Con las once |
|---|---:|---:|
| Acciones de APT29 con alerta | 25 de 51 | **38 de 51** |
| Contando señales | 32 | **45** |
| Alertas por equipo y hora en COMISET, parte de ajuste | 0,06 | **0,06** |
| Alertas en DEDALE, 600 horas de equipo | 0 | **0** |
| Campañas correctas de la v2 conservadas | 53 de 53 | **53 de 53** |
| Campañas nuevas respecto a E1.3 | | **0** |
| Registros en los que traducida y original difieren | 0 | **0** |

En COMISET solo salta una de las once, c2, y una vez. En DEDALE, ninguna.

| | Regla | Acciones de APT29 | Dónde más salta |
|---|---|---|---|
| **b1** | PowerShell busca documentos por su extensión | 2.A.1, 9.B.2 | Registros escritos con la forma de T1005 y T1083 de Atomic Red Team |
| **b2** | PowerShell comprime varias carpetas del usuario a la vez | 2.A.4 | Ninguna captura |
| **b3** | Un intérprete deja un comprimido en el perfil o un fichero suelto en `AppData` | 2.A.5, 4.A.1, 7.B.2, 9.B.5 | COMISET, pruebas de Atomic Red Team |
| **c2** | Programa en una carpeta temporal del sistema deja allí otro fichero | 9.A.1 y 9.A.2, que ya veía f2 | Volcado de memoria de Dumpert |
| **d1** | Un servicio o una orden remota ejecuta un programa en carpeta escribible | 8.C.3 | Solo sobre un programa normal: Winlogbeat, guardado en un escritorio |
| **d2** | Servicio nuevo con el programa en una carpeta escribible | ninguna | Dos capturas de robo de credenciales |
| **e1** | Programa en carpeta escribible borra ficheros del usuario | 9.C.2 | Ninguna captura |
| **f1** | Programa con extensión `.scr`, `.pif` o `.com` escribe un fichero | 3.A.1 | Ninguna captura |
| **m1** | Un fichero recién llegado se instala como servicio | 5.A.1 | Una captura con PsExec |
| **m2** | Un fichero recién llegado arranca como servicio | 10.A.1, en el registro gemelo | La misma |
| **m3** | Herramienta que se copia, se ejecuta y se borra | 9.C.1, 9.C.4 | COMISET, prueba T1036 de Atomic Red Team |

**Cómo leer el 38.** Depende de qué se pida como confirmación:

| Se cuentan | Acciones |
|---|---:|
| Todas | 38 |
| Sin las cuatro que solo se han visto en APT29 (2.A.4, 3.A.1, 8.C.3 y 9.C.2) | 34 |
| Sin las dos de b1, confirmada con registros escritos a mano y no con una captura | 32 |

**Por qué 38 y no 39.** Se esperaba también 10.A.1. La regla m2 salta con ese arranque del servicio, pero en su registro de Security (4688), y la prueba pide el de
Sysmon (1). Una secuencia avisa una vez por comienzo, así que el segundo registro ya no da alerta. No se cambia: repetir el aviso solo mejoraría la cuenta.

**Respecto a la v2** siguen sin alerta 1.B.2 y 4.A.2, que se quedan en señal porque su regla es de nivel bajo.

## Qué no demuestra el segundo bloque

- **38 no es una cifra de generalización.** Las once se escribieron mirando estas acciones. La prueba será la reserva sellada, en E7.
- **El ruido de b1, b2, d2 y m1 está sin medir.** COMISET y DEDALE no traen los registros de PowerShell (4103 y 4104) ni el de servicios (7045).
- **Cambiar el nombre del fichero esquiva las tres secuencias.** Siguen al fichero por su nombre. Moverlo de carpeta sí lo ven.
- **Un instalador descargado que registra un servicio hace saltar m1 y m2.** Es un falso positivo esperable en un equipo con usuarios que instalan programas.
- **Un servicio que carga una biblioteca con `rundll32` lo ve d2, no m1.** El fichero que se sigue es el programa, no sus argumentos.
- **Las secuencias necesitan los registros en orden.** Si un canal de Windows llega más tarde que otro, el paso se puede perder. Del mismo modo, el
  registro que cita el aviso es el que llega antes: en la prueba de carga, 4 de las 2.123 alertas citan el gemelo de Security.

## Repetir el segundo bloque

```bash
python -m pytest detection/v4/test_propias.py
python -m eval.v4.medir banco /tmp/v4                          # cuatro minutos
python -m eval.v4.medir ruido /tmp/v4                          # dos
python -m eval.v4.medir correlacion /tmp/v4                    # tres
python -m eval.v4.medir dedale /tmp/v4 /tmp/v4-anterior        # seis: solo las reglas propias; el resto se copia de la medida anterior
python -m eval.v4.medir resumen /tmp/v4 e1.4-2
```
