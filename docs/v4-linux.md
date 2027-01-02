# La v4 en Linux

*02-01-2027.* Lectura de los registros de Linux, reglas públicas y propias, y P1 y P3. El motor de Windows no cambia.

**En una frase:** las reglas públicas casi no dicen la técnica correcta. Con el lector corregido y 63 reglas propias, las alertas con su técnica
pasan de **2 a 190 de 1.965** en las partidas de evaluación de CasinoLimit, abiertas una sola vez con las reglas ya cerradas.

El método para repetirlo con otros datos está en [Integrar un conjunto de datos nuevo](integrar-datos.md).

## Qué se lee

| Registro | Lector | Qué sale en OCSF |
|---|---|---|
| auditd | `pipeline/normalize/auditd.py` | Procesos, conexiones, sesiones y ficheros abiertos, creados, cambiados, borrados o renombrados |
| Sysmon para Linux | `pipeline/normalize/sysmon_linux.py` | Procesos, conexiones y ficheros creados |
| Tracee | `pipeline/normalize/tracee.py` | Procesos |
| `auth.log`, `syslog`, cron | `pipeline/normalize/syslog.py` | Sesiones de SSH y PAM, órdenes con sudo y el resto como texto |

**auditd reparte cada suceso en varias líneas** con el mismo número: la llamada, los argumentos, los ficheros y la carpeta. El lector las junta,
traduce lo que viene en hexadecimal y recuerda qué programa es cada proceso, porque una orden solo trae el número de su padre. Las líneas
originales se guardan enteras en `unmapped.auditd`.

- Una orden que falla no cuenta como proceso. Intentar abrir un fichero sin permiso sí queda, marcado como fallido.
- Si un programa trabaja y su arranque no está registrado, se anota la primera vez que aparece (`first_seen`).
- Si un proceso pasa a ser root y su fichero no lleva ese permiso, se marca (`gained_root`).
- `exe` es el programa de verdad (`/usr/bin/dash`). Si se llamó con otro nombre (`/bin/sh`), se guardan los dos y a una regla le vale cualquiera.
- `syslog` no dice ni el año ni la zona horaria. Los pone quien conoce la captura.

## Reglas

`detection/linux/motor.py` usa el compilador de la v4 con las reglas públicas de Linux: **248 cargadas y una retirada**, la de apagar el equipo,
que busca un número suelto. Las de proceso, fichero y red leen el evento OCSF. Las de auditd leen cada línea por separado, que es como están
escritas. El nivel bajo deja señal y no alerta, igual que en Windows. Las públicas no se han tocado.

**Además hay 63 propias** en `detection/rules/linux`, que siempre se cuentan aparte. Las que describen algo que un administrador hace a diario, como
`sudo -i`, `ssh` o `docker ps`, son solo señal. Las alertas principales tienen una prueba con órdenes que deben ver y otras parecidas que no.

## Qué detecta en el escenario 1 de CAM-LDS

El ataque entra por la web, sube a administrador con sudo y deja una clave SSH. Tiene 27 pasos con técnica declarada por sus autores.

| | Pasos |
|---|---:|
| Con técnica | 27 |
| Dejan alguna orden nueva en el registro | 20 |
| Con alguna alerta | 11 |
| Con una alerta de su misma técnica | **5** |
| Con alguna señal | 13 |
| Con una señal de su misma técnica | 5 |

**Las cinco que aciertan:** la explotación web, el terminal abierto con Python, linpeas, la clave SSH añadida y la lectura de `/etc/shadow`. Con las
reglas públicas solas eran tres.

**El 11 engaña.** En seis de esos pasos salta «Potential Exploitation of CVE-2024-3094», que avisa de cualquier orden enviada por SSH como
administrador. Avisa, pero no de lo que pasa.

**Sigue sin verse** el paso a administrador: `sudo dmesg` abre un visor de texto y desde ahí se lanza un intérprete.

Lo que hace el atacante desde su propio equipo (escaneos y nombres) no puede verse en estos registros.

Una alerta se asigna al paso en cuya ventana de tiempo sale. No cuenta si ese equipo ya daba el mismo aviso con la misma orden antes del ataque.
La regla de `www-data`, que salta en todo, no cuenta en esta tabla.

## Qué detecta con atacantes humanos: CasinoLimit

Partidas de un concurso de intrusión. Cada etiqueta dice los sucesos exactos de auditd y su técnica. Solo se han abierto las **75 partidas de
ajuste**: 63 tienen etiquetas, con 21,9 millones de sucesos. Las 65 de evaluación se midieron aparte, una vez.

Acciones etiquetadas por personas, en el último paso al que llega cada una:

| | Ajuste (42 partidas) | | Comprobación (21 partidas) | |
|---|---:|---:|---:|---:|
| | Públicas | Con las propias | Públicas | Con las propias |
| Acciones | 1.434 | 1.434 | 784 | 784 |
| Ninguna regla | 558 | 204 | 315 | 93 |
| Solo reglas de otra técnica | 570 | 388 | 308 | 222 |
| Señal de su técnica | 302 | 727 | 152 | 406 |
| **Alerta de su técnica** | **4** | **115** | **9** | **63** |
| Con alguna alerta, de la técnica que sea | 113 | 262 | 96 | 145 |
| Partidas con alguna alerta de su técnica | 3 | 28 | 4 | 13 |

- **En la comprobación mejora igual:** un 8 % de las acciones con alerta de su técnica en las dos partes. No es del todo limpia: al buscar las causas
  se vieron órdenes de las 75 partidas, antes de separarlas.
- **72 de las 178 alertas son de linpeas.** Las etiquetas lo cuentan como consulta del sistema. Es un acierto real, pero de una sola herramienta.
- **La señal es lo correcto en casi todo lo demás.** Listar ficheros, leer correo o usar `sudo` no es un ataque por sí solo.

### Evaluación: las 65 partidas cerradas

Medidas el 02-01-2027, una vez, con las reglas del commit `8748da7`. 51 tienen etiquetas y 49 alguna puesta por una persona.

| Acciones de personas | Públicas | Con las propias |
|---|---:|---:|
| Total | 1.965 | 1.965 |
| Ninguna regla | 796 | 261 |
| Solo reglas de otra técnica | 790 | 560 |
| Señal de su técnica | 377 | 954 |
| **Alerta de su técnica** | **2 (0,1 %)** | **190 (9,7 %)** |
| Con alguna alerta, de la técnica que sea | 186 | 437 |
| Partidas con alguna alerta de su técnica, de 49 | 2 | 36 |

- **No hay sobreajuste:** 9,7 % aquí y 8 % en las de ajuste. Repitiendo el sorteo de partidas, el intervalo del 95 % va de 6,9 % a 13,1 %.
- **63 de las 190 son de linpeas.** Sin ellas quedan 127.
- **Mismo concurso, otras personas.** Demuestra que las reglas sirven con otros atacantes, no en otra red. Para eso está Tracee.
- **P3 sale en 28 partidas:** 25 de las 32 con una escalada etiquetada y 3 sin ella. Con las reglas públicas, en 3 de las 32.
- **P1 sale en 22:** 7 de las 9 con robo de credenciales etiquetado y 15 sin esa etiqueta.
- En 22 de las 28 partidas de P3 aparece el mismo fallo del núcleo que en las de ajuste.

**CasinoLimit ya está gastado como prueba.** Si se cambian las reglas, estas cifras no se repiten: hace falta otro conjunto.

### Otro conjunto sin mirar: Tracee

205 capturas de 60 técnicas, sin mirar. Se midió una vez, con las reglas ya cerradas. No cuentan siete reglas que saltan en casi todas porque las
dispara el programa que lanza las pruebas.

| | Públicas | Con las propias |
|---|---:|---:|
| Alerta de su técnica | 5 | **37** (18 %) |
| Señal de su técnica | 6 | 37 |
| Solo reglas de otra técnica | 83 | 65 |
| Ninguna regla | 111 | 66 |
| Técnicas con alguna alerta acertada, de 60 | 2 | 12 |

En las 106 capturas de Splunk, que sí se usaron para ajustar, pasan de 11 a 53.

### Qué sigue faltando

| Qué | Por qué |
|---|---|
| Fuerza bruta con `su` | Una partida lee `/etc/shadow` 40.064 veces. Hace falta contar repeticiones, no una regla por suceso |
| Mover la cámara con `curl` (T1125, 100 acciones) | Solo es un ataque en ese escenario. No se persigue |
| Editar un fichero con `vim` (T1587, 60) | Es trabajo normal. No se persigue |
| Sacar un fichero con `scp` (T1011, 49) | Se ve, pero la regla dice otra técnica de copia |
| Tareas programadas y módulos del núcleo | En Tracee salen con otra técnica o sin regla |

## P1 y P3

Son las mismas consultas de Flink que en Windows, sin cambiar una línea. Entran CAM-LDS y las 63 partidas. Las campañas se han calculado también
aparte, en Python, y coinciden todas.

| Qué recibe el patrón | P1 en CAM-LDS | P1 en CasinoLimit | P3 en CAM-LDS | P3 en CasinoLimit |
|---|---:|---:|---:|---:|
| Reglas públicas | 0 | 0 | 1 | 3 en 3 partidas |
| Todas | 2 | 58 en 30 | 5 | 104 en 44 |
| **Todas, y solo una alerta abre campaña** | **2** | **58 en 30** | **0** | **41 en 27** |

- **Se recomienda la última fila.** Usar `sudo` a diario lleva la técnica de escalada, así que una señal acompaña pero no abre una campaña.
- **P3 sale en 27 de las 41 partidas con una escalada etiquetada,** y en ninguna sin ella. Ojo: 24 de las 27 son el mismo fallo del núcleo, el que
  ofrecía el concurso. Con otros fallos puede ir peor.
- **P1 sale en las 9 partidas con robo de credenciales etiquetado** y en otras 21. En esas también se intenta leer `/etc/shadow`, muchas veces desde
  linpeas, aunque la etiqueta diga otra cosa.
- **En CAM-LDS P3 no sale,** porque no se ve el paso a administrador.
- **P2 no se ha probado:** busca movimiento lateral con sucesos propios de Windows.

**Hay que agrupar los avisos repetidos.** Un programa en bucle dio 100.000 iguales, y una campaña con todos ellos pasó de 1 MB, el máximo de un
mensaje de Redpanda: Flink se paró. Ahora el mismo aviso en el mismo equipo cuenta una vez por minuto. Quedan 19.648 de 366.691, y 274 de las 276 campañas.
Está en `eval/linux/patrones.py`. **Antes de conectar Linux al flujo real hay que llevarlo al servicio.**

## Ruido

**En los procesos todavía no está medido.** Solo hay indicios, de tres sitios:

| Dónde | Tiempo | Resultado |
|---|---:|---|
| AIT `russellmitchell`, sin el tramo del ataque | 848 horas de equipo | **Cero** alertas y cero señales |
| CAM-LDS, fuera del ataque | 2,6 horas de equipo | 534 alertas, de 14 reglas. 30 son de 3 reglas propias |
| CasinoLimit, al instalar los equipos | 63 partidas | 14.647 alertas de las públicas y **11 de las propias** |

- **El cero de AIT solo vale para las reglas de texto y de sesiones.** Su auditd no guarda los procesos, y 221 de las 248 reglas
  miran procesos, ficheros, conexiones o líneas de auditd.
- **Lo de CAM-LDS es casi todo arranque de los equipos,** sin usuarios normales. Dice qué reglas vigilar, no cuánto ruido habría.
- **«Webshell Remote Command Execution» no sirve tal cual.** Es de nivel crítico y avisa de todo lo que ejecuta `www-data`: 8.066 veces durante
  el ataque y 259 fuera, porque la aplicación de cámaras lanza órdenes continuamente.
- **En CasinoLimit tampoco se puede medir.** Casi todo lo que pasa es ataque o instalación. Lo que salta al instalar sí orienta: «Execution Of Script Located In
  Potentially Suspicious Directory» 14.117 veces, en las 63 partidas, por la herramienta que configura los equipos.
- «Program Executions in Suspicious Folders» salta casi 100.000 veces por un solo programa en una partida. Necesita agrupar los repetidos.
- Dentro de las partidas, las propias saltan 1.729 veces en algo sin etiquetar. La mitad es «Búsqueda de contraseñas», por los `grep` de linpeas.
- «Unix Shell Configuration Modification» salta 185 veces: confunde leer el fichero con cambiarlo.

## Reparto

Fijado antes de mirar resultados:

| Conjunto | Parte |
|---|---|
| CAM-LDS, escenario 1 | Ajuste |
| CAM-LDS, escenario 3, y cuatro capturas de AttackMate | **Evaluación. Sin abrir** |
| CasinoLimit | 75 partidas para ajustar y 65 para evaluar |
| Tracee | 60 técnicas para ajustar y 64 para evaluar |

Los dos últimos se reparten por la huella del nombre, con `eval/reparto.py`. La lista está en `eval/resultados/reparto-e4.csv`.

## Cifras corregidas

Las primeras cifras de CasinoLimit, del mismo día, estaban mal por un fallo del lector: partía los sucesos muy entrelazados, así que contaba 27,3 millones en
vez de 21,9 y perdía argumentos de algunas órdenes. Las de esta página ya son las buenas.

## Límites

- CAM-LDS es una sola captura, y pequeña. CasinoLimit son muchas partidas, pero del mismo escenario y con los mismos equipos.
- Las etiquetas de CasinoLimit no son perfectas: 420 están marcadas como dudosas y 2.720 las puso un programa.
- El agente de Azure, el del Log4Shell de OTRF, sigue sin lector.
- Faltan procesos de equipos Linux en uso normal. Sin ellos no se puede decir cuánto ruido darían las reglas propias.
- La fecha legible de `ausearch -i` no dice su zona. Se toma como UTC y queda anotado en `time_source`.
- No está conectado al portal ni al flujo en tiempo real.

## Repetir la medida

```bash
.venv/bin/python -m eval.linux.medir ataque scenario_1_sudo_sshkey   # medio minuto
.venv/bin/python -m eval.linux.medir ruido
.venv/bin/python -m eval.linux.casino evaluacion           # ya medida: se niega a repetirla
.venv/bin/python -m eval.linux.casino                      # ocho minutos con 20 procesos
.venv/bin/python -m eval.linux.sucesos                     # una vez; después, casino rapido tarda dos minutos y medio
.venv/bin/python -m eval.linux.otros leer tracee           # y medir tracee; igual con splunk
.venv/bin/python -m eval.linux.patrones /tmp/flink-linux   # después de casino; levanta Flink y lo borra al acabar
```

Lee los ZIP del disco externo sin extraerlos y deja el detalle en `data/linux`. El escenario 3 no se abre si no se pide con `--reserva`.
