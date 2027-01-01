# La v4 en Linux

*01-01-2027.* Primera parte de E2: leer los registros de Linux, pasarles las reglas públicas y ver qué detectan. Los patrones P1, P2 y P3
aún no se han probado aquí. El motor de Windows no cambia.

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
escritas. El nivel bajo deja señal y no alerta, igual que en Windows. **No se ha escrito ni ajustado ninguna regla.**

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

**El 9 engaña.** En seis de esos pasos la alerta es «Potential Exploitation of CVE-2024-3094», que salta con cualquier orden enviada por SSH
como administrador. Avisa, pero no de lo que pasa.

**Se escapa lo más importante:**

- Leer `/etc/shadow`. Ninguna regla pública mira quién lo lee.
- Subir a administrador con `sudo dmesg` y abrir un intérprete desde ahí.
- Bajar y ejecutar el guion que deja la clave SSH.

Lo que hace el atacante desde su propio equipo (escaneos y nombres) no puede verse en estos registros.

Una alerta se asigna al paso en cuya ventana de tiempo sale. No cuenta si ese equipo ya daba el mismo aviso con la misma orden antes del ataque.
La regla de `www-data`, que salta en todo, no cuenta en esta tabla.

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

**CasinoLimit cambia el plan.** Son partidas de un concurso con atacantes humanos. El lector entiende su auditd sin perder una línea (comprobado en
una partida de ajuste) y sus etiquetas señalan el número exacto del suceso y su técnica. Mide mejor que las ventanas de tiempo de arriba.

## Límites

- Una sola captura de ataque, y pequeña.
- Otros dos formatos siguen sin lector: Sysmon para Linux y el agente de Azure, los del Log4Shell de OTRF. El de cron de Splunk sí se lee.
- La fecha legible de `ausearch -i` no dice su zona. Se toma como UTC y queda anotado en `time_source`.
- No está conectado al portal ni al flujo en tiempo real.

## Repetir la medida

```bash
.venv/bin/python -m eval.linux.medir ataque scenario_1_sudo_sshkey   # medio minuto
.venv/bin/python -m eval.linux.medir ruido
```

Lee los ZIP del disco externo sin extraerlos y deja el detalle en `data/linux`. El escenario 3 no se abre si no se pide con `--reserva`.
