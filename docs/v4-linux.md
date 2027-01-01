# La v4 en Linux

*01-01-2027.* E2 hasta ahora: leer los registros de Linux, pasarles las reglas públicas, medirlas con un ataque guiado y con atacantes humanos,
y probar P1 y P3. El motor de Windows no cambia.

**En una frase:** los patrones funcionan en Linux sin tocarlos, pero las reglas públicas apenas les dan pruebas de robo de
credenciales ni de escalada.

## Qué se lee

| Registro | Lector | Qué sale en OCSF |
|---|---|---|
| auditd | `pipeline/normalize/auditd.py` | Procesos, conexiones, ficheros creados, borrados o renombrados y sesiones |
| `auth.log`, `syslog`, cron | `pipeline/normalize/syslog.py` | Sesiones de SSH y PAM, órdenes con sudo y el resto como texto |

**auditd reparte cada suceso en varias líneas** con el mismo número: la llamada, los argumentos, los ficheros y la carpeta. El lector las junta,
traduce lo que viene en hexadecimal y recuerda qué programa es cada proceso, porque una orden solo trae el número de su padre. Las líneas
originales se guardan enteras en `unmapped.auditd`.

- Una orden que falla no cuenta como proceso, y abrir un fichero que ya existe no cuenta como crearlo.
- `exe` es el programa de verdad (`/usr/bin/dash`). Si se llamó con otro nombre (`/bin/sh`), se guardan los dos y a una regla le vale cualquiera.
- `syslog` no dice ni el año ni la zona horaria. Los pone quien conoce la captura.

## Reglas

`detection/linux/motor.py` usa el compilador de la v4 con las reglas públicas de Linux: **248 cargadas y una retirada**, la de apagar el equipo,
que busca un número suelto. Las de proceso, fichero y red leen el evento OCSF. Las de auditd leen cada línea por separado, que es como están
escritas. El nivel bajo deja señal y no alerta, igual que en Windows. **Ninguna se ha ajustado.** Hay una
propia, la de leer `/etc/shadow`, que hacía falta para P1 y se cuenta aparte.

## Qué detecta en el escenario 1 de CAM-LDS

El ataque entra por la web, sube a administrador con sudo y deja una clave SSH. Tiene 27 pasos con técnica declarada por sus autores.

| | Pasos |
|---|---:|
| Con técnica | 27 |
| Dejan alguna orden nueva en el registro | 20 |
| Con alguna alerta | 9 |
| Con una alerta de su misma técnica | **3** |
| Con alguna señal | 10 |
| Con una señal de su misma técnica | 4 |

**Las tres que aciertan:** la explotación web, el terminal abierto con Python y el reconocimiento con linpeas.

Con la regla propia son cuatro: se suma `cat /etc/shadow`.

**El 9 engaña.** En seis de esos pasos la alerta es «Potential Exploitation of CVE-2024-3094», que salta con cualquier orden enviada por SSH
como administrador. Avisa, pero no de lo que pasa.

**Se escapa lo más importante:**

- Leer `/etc/shadow`. Ninguna regla pública lo reconoce como robo de credenciales.
- Subir a administrador con `sudo dmesg` y abrir un intérprete desde ahí.
- Bajar y ejecutar el guion que deja la clave SSH.

Lo que hace el atacante desde su propio equipo (escaneos y nombres) no puede verse en estos registros.

Una alerta se asigna al paso en cuya ventana de tiempo sale. No cuenta si ese equipo ya daba el mismo aviso con la misma orden antes del ataque.
La regla de `www-data`, que salta en todo, no cuenta en esta tabla.

## Qué detecta con atacantes humanos: CasinoLimit

Partidas de un concurso de intrusión. Cada etiqueta dice los sucesos exactos de auditd y su técnica. Solo se han abierto las **75 partidas de
ajuste**: 63 tienen etiquetas, con 27,3 millones de sucesos. Las 65 de evaluación siguen cerradas.

| Etiquetas | Total | Con alerta | Con alerta de su técnica | Con señal de su técnica |
|---|---:|---:|---:|---:|
| Todas | 4.938 | 208 (4 %) | **11 (0,2 %)** | 1.105 (22 %) |
| Las puso una persona | 2.218 | 205 (9 %) | 11 (0,5 %) | 228 (10 %) |
| Las puso un programa | 2.720 | 3 | 0 | 877 (32 %) |

Solo cuenta reglas públicas. **La fila que vale es la segunda.** El programa etiquetó órdenes fáciles de reconocer, como `id` o `nmap`, que son
también las que buscan las reglas.

**Una alerta en la acción no es entenderla.** En 45 de las 63 partidas salta alguna alerta sobre una acción etiquetada, pero solo en 7 dice la técnica
correcta. En los intentos de explotar el núcleo avisa porque el programa está en `/tmp`, no porque suba a administrador.

### Qué falta

| Qué hace el atacante | Etiquetas | Alerta de su técnica | Por qué |
|---|---:|---:|---|
| Cambiar de usuario con `su` o `sudo -i` (T1548) | 109 | 0 | No hay regla. También lo hace un administrador: serviría como señal |
| Explotar un fallo para ser administrador (T1068) | 96 | 1 | Solo reconoce un fallo de sudo de 2019 |
| Túneles con `ssh -L`, `ssh -D` o chisel (T1572) | 41 | 0 | Alguna regla avisa, pero con otra técnica |
| Robar credenciales (T1003) | 15 | 0 | La regla propia ve 6. Otras 8 no dejan ninguna orden |
| Cambiar contraseñas o grupos (T1098) | 11 | 0 | No hay regla para `passwd` ni `usermod -aG` |
| Escuchar la red con `tcpdump` (T1040) | 12 | 0 | No salta ninguna, ni como señal |
| Salir de un contenedor montando `/` (T1611) | 1 | 0 | No hay regla |

De las 4.938 etiquetas, 1.768 no tienen ninguna orden en sus sucesos: son ficheros abiertos o conexiones. Ahí no llega una regla de procesos.

## P1 y P3

Son las mismas consultas de Flink que en Windows, sin cambiar una línea. Entran CAM-LDS y las 63 partidas. Las campañas se han calculado también
aparte, en Python, y coinciden todas.

| Qué recibe el patrón | P1 en CAM-LDS | P1 en CasinoLimit | P3 en CAM-LDS | P3 en CasinoLimit |
|---|---:|---:|---:|---:|
| Reglas públicas, con señales | 0 | 0 | 1 | 3 |
| Más la regla de `/etc/shadow` | **2** | **3** | 1 | 3 |
| Solo alertas, sin señales | 1 | 3 | 0 | 0 |

- **P1 no necesita otra consulta, necesita la regla.** En CAM-LDS junta lo que hizo el atacante: borrar sus ficheros y leer `/etc/shadow` dos
  minutos después. La otra campaña de CAM-LDS es linpeas.
- **Leer `/etc/shadow` una vez, sin nada más, no forma campaña.** P1 pide dos pruebas en diez minutos. La regla salta en 10 partidas y P1 en 3.
- **P3 acierta por el motivo equivocado.** De las cuatro campañas, tres salen de `getcap`, que mira permisos y que Sigma etiqueta como
  escalada. Solo una es una escalada de verdad: el fallo de sudo, en la partida `parallele`.
- **El cuello de botella son las pruebas.** En 46 partidas hay escalada etiquetada. A P3 le llegan 4 pruebas de escalada entre todas las capturas, frente a
  17.330 de descubrimiento.
- **P3 depende de las señales.** Sin ellas no sale ninguna campaña.
- **P2 no se ha probado:** busca movimiento lateral con sucesos propios de Windows.

### La regla de `/etc/shadow`

`detection/rules/linux/proc_creation_lectura_shadow.yml`. Salta si un programa de consola lo lee o lo copia. La primera versión confundía leer el
fichero con buscar su nombre dentro de un texto, como hace linpeas, y se corrigió. **Está hecha mirando CAM-LDS, así que ahí su acierto no demuestra
nada.** Vale más lo de CasinoLimit, y la prueba limpia serán las partidas de evaluación. En la partida `palpitant`, una herramienta que busca claves la hizo saltar
más de 200 veces.

## Ruido

**En los procesos todavía no está medido.** Solo hay indicios, de dos sitios:

| Dónde | Tiempo | Resultado |
|---|---:|---|
| AIT `russellmitchell`, sin el tramo del ataque | 848 horas de equipo | **Cero** alertas y cero señales |
| CAM-LDS, fuera del ataque | 2,6 horas de equipo | 504 alertas, de 11 reglas |

- **El cero de AIT solo vale para las reglas de texto y de sesiones.** Su auditd no guarda los procesos, y 221 de las 248 reglas
  miran procesos, ficheros, conexiones o líneas de auditd.
- **Lo de CAM-LDS es casi todo arranque de los equipos,** sin usuarios normales. Dice qué reglas vigilar, no cuánto ruido habría.
- **«Webshell Remote Command Execution» no sirve tal cual.** Es de nivel crítico y avisa de todo lo que ejecuta `www-data`: 8.066 veces durante
  el ataque y 259 fuera, porque la aplicación de cámaras lanza órdenes continuamente.
- **En CasinoLimit tampoco se puede medir.** Casi todo lo que pasa es ataque o instalación. Lo que salta al instalar sí orienta: «Execution Of Script Located In
  Potentially Suspicious Directory» 12.740 veces, en las 63 partidas, por la herramienta que configura los equipos.
- «Program Executions in Suspicious Folders» salta casi 100.000 veces por un solo programa en una partida. Necesita agrupar los repetidos.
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

## Límites

- CAM-LDS es una sola captura, y pequeña. CasinoLimit son muchas partidas, pero del mismo escenario y con los mismos equipos.
- Las etiquetas de CasinoLimit no son perfectas: 420 están marcadas como dudosas y 2.720 las puso un programa.
- Otros dos formatos siguen sin lector: Sysmon para Linux y el agente de Azure, los del Log4Shell de OTRF. El de cron de Splunk sí se lee.
- La fecha legible de `ausearch -i` no dice su zona. Se toma como UTC y queda anotado en `time_source`.
- No está conectado al portal ni al flujo en tiempo real.

## Repetir la medida

```bash
.venv/bin/python -m eval.linux.medir ataque scenario_1_sudo_sshkey   # medio minuto
.venv/bin/python -m eval.linux.medir ruido
.venv/bin/python -m eval.linux.casino                      # siete minutos con 20 procesos
.venv/bin/python -m eval.linux.patrones /tmp/flink-linux   # después de casino; levanta Flink y lo borra al acabar
```

Lee los ZIP del disco externo sin extraerlos y deja el detalle en `data/linux`. El escenario 3 no se abre si no se pide con `--reserva`.
