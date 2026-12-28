# Dónde están los datos

*26-12-2026.* Los datos en bruto viven en el disco externo, en `D:\TFG-datos` (`/mnt/d/TFG-datos` desde WSL). En `data/` quedan
enlaces con el nombre de siempre, así que el código no cambia. El origen, la licencia y la huella de cada conjunto están en
`data/external/MANIFEST.md`.

## Si falta el disco

Los enlaces fallan con «No such file or directory». Con el disco conectado, montarlo en WSL si no aparece solo:

```bash
sudo mkdir -p /mnt/d && sudo mount -t drvfs D: /mnt/d -o uid=1000,gid=1000
```

La lista de huellas está en `D:\TFG-datos\SHA256SUMS`. Para comprobarlas: `cd /mnt/d/TFG-datos && sha256sum -c SHA256SUMS --quiet`.

**Se queda en el equipo** lo que hace falta sin el disco: de OTRF, el historial de git, las capturas sueltas, APT29 y APT3; el laboratorio
propio; los resultados de `data/fa`; y `data/f7`, `data/ml2`, `data/ml3`, `data/cti`, `data/graph`, `data/demo`, `data/sigma` y `data/sigma-7e5653f`.
`scripts/evaluar.sh` solo necesita eso. **Con el disco** se ejecutan `demo/check_sources.py` (campañas LSASS) y todo lo que relea COMISET o
los conjuntos externos.

En `data/Security-Datasets`, git marca como borradas las carpetas enlazadas. Es lo esperado: no hay que restaurarlas.

## Qué hay y para qué sirve ahora

| Conjunto | Sistema | Estado | Uso en los extras |
|---|---|---|---|
| APT29 días 1 y 2, LSASS 01–07 y 98 capturas sueltas de OTRF | Windows | Usado en F3–F7 | Desarrollo |
| APT3 de OTRF | Windows | Usado en F7 | Desarrollo |
| Laboratorio propio | Windows | Usado en FA y F7 | Desarrollo y línea base |
| COMISET REAL | Windows | 110 horas de equipo usadas de 1.792 | Ruido, actividad normal por equipo y carga (E0.4) |
| DEDALE, registros de Windows | Windows | 20 horas de las semanas 1 y 2, sin ataque | Ruido de E1. **Las semanas 3 y 4 no se abren hasta E1.9:** son la segunda campaña completa |
| COMISET LAB | Windows | 18 horas usadas de 201 | Ruido. **No mide aciertos:** sus etiquetas las pone otro sistema de reglas |
| Log4Shell y GoldenSAML de OTRF | Linux, Windows y nube | Sin usar | Prueba de formato: son secuencias muy cortas |
| CAM-LDS, escenario 1 | Linux | Sin usar | Desarrollo de E2 |
| CAM-LDS, escenario 3, y cuatro capturas de AttackMate | Linux | Sin usar | **Reserva de E2** |
| AIT `russellmitchell` | Linux | Sin usar | Ruido de E2 y exfiltración por DNS |
| AIT Alert Data Set | Alertas | Usado en F6 | E3, vía A |
| Orion 2026 | Red | Sin evaluar | E4.1 |
| BOUN, SDN, AdDDoSDN, fondo de 100 IP, CICIDS2017 y CSE-CIC-IDS2018 | Red | Inspeccionados | Repuesto de E4.1 |
| Splunk: T1486, T1490, cron y Gatekeeper | Windows, Linux y macOS | Inspeccionados | E4.2 y E4.3 |
| AnnoCTR e informes públicos | Texto | Usado en F4 | — |

**COMISET REAL está partido por fecha** en `external/comiset/real-completo`: `ajuste`, `comprobacion` y `apartado` (el equipo con Atomic Red
Team). Son 1.782 ficheros y 0,95 GB, con su `MANIFEST.json` y sus huellas en `SHA256SUMS`. De los accesos entre procesos solo se guardan los que
van a LSASS; el resto está contado por hora. No tiene los canales de Security ni de PowerShell.

**La única reserva de Windows es la de Splunk.** Todo lo demás con verdad independiente ya se ha usado para ajustar.

## Anotados y sin descargar

| Conjunto | Sistema | Tamaño | Para qué |
|---|---|---:|---|
| [Splunk Attack Data](https://github.com/splunk/attack_data) | Windows | Por fichero | **Reserva de Windows.** 605 carpetas con registros de Windows o Sysmon y 190 técnicas; se han abierto unas pocas |
| [evtx-baseline](https://github.com/NextronSystems/evtx-baseline) | Windows | 621 MB | Ruido de las reglas de PowerShell y Security (E1), que ni COMISET ni DEDALE permiten medir. Apache-2.0 |
| [SOCBED](https://github.com/fkie-cad/socbed-eval-acsac-2021) | Windows 10 | 78 MB | **Recomendado para E3** ([motivo](e3-datos-y-modelos.md#qué-datos-nos-sirven)). Sysmon y PowerShell con ataques y usuarios simulados. MIT |
| [ATLASv2](https://arxiv.org/abs/2401.01341) | Windows 7 | 12 GB, 160 abierto | Ruido con personas de verdad y diez ataques. Sin licencia escrita |
| [NodLink, simulado](https://github.com/PKU-ASAL/Simulated-Data) | Windows y Linux | Unos 220 MB los de Windows | APT29, Sidewinder y FIN6. Formato propio. Solo investigación |
| [BOTSv1](https://github.com/splunk/botsv1) | Windows | 145 MB de Sysmon y 4 GB de Security | Otra red, sin etiquetas. CC0 |
| [OpTC](https://arxiv.org/abs/2103.03080) | Windows 10, 500 equipos | 1 TB | Escala para E5, solo con equipo prestado. No es Sysmon |
| [DEDALE](https://dedale.inria.fr), auditd, red y syslog | Linux y red | Unos 36 GB | Los servidores Linux de la misma campaña. Los registros de Windows ya están descargados |
| [macOS-ATTACK-DATASET](https://github.com/sbousseaden/macOS-ATTACK-DATASET) | macOS | Sin comprobar | E4.3. Falta revisar contenido y licencia |
| Resto de escenarios de AIT v2 | Linux | Por escenario | Más ruido de Linux |
| CSE-CIC-IDS2018, registros de equipo del día 20 | Sin comprobar | 0,19 GB | Cruce de equipo y red |
| CICIDS2018 corregido | Red | 10,4 GB | Repuesto de DoS |
| [DARPA TC, E3](https://github.com/darpa-i2o/Transparent-Computing) | Linux | 1,4 GB (THEIA) | Procedencia. Necesita un mapeador nuevo |
| [IoT-23](https://www.stratosphereips.org/datasets-iot23) | IoT | Sin decidir | Fuera de alcance por ahora |
| CICDDoS2019 | Red | Sin comprobar | El enlace oficial no respondía |

## De dónde sale la reserva nueva de Windows (E0.2)

**Splunk Attack Data, elegida por sorteo y solo por metadatos.** Es lo único anotado que tiene Windows, técnica conocida y material sin
abrir. Son 118 capturas útiles, de 120 sorteadas, en `D:\TFG-datos\reserva-windows` y **selladas hasta E7**: no se abren ni se busca
dentro. [Criterios y resultado](reserva-windows.md).

**Límites.** Son capturas cortas de una o pocas técnicas: miden acciones alertadas, no campañas completas. Vienen del mismo editor que la
reserva ya gastada. Para campañas hace falta una sesión nueva en el laboratorio propio, que complementa a esta y no la sustituye.
