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
