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
| ATLASv2 | Windows 7 | Descargado el 28-12-2026, sin usar | Ruido con personas trabajando de verdad (E3). **Los diez ataques no se han pasado por las reglas:** pueden servir de prueba |
| evtx-baseline | Windows 7, 10, 11 y Server 2022 | Descargado el 28-12-2026, sin usar | Ruido de Security y Sysmon. De PowerShell, solo una muestra |
| SOCBED | Windows 10 | Descargado el 28-12-2026, sin usar | Ataques en otra red, con usuarios simulados (E3) |
| COMISET LAB | Windows | 18 horas usadas de 201 | Ruido. **No mide aciertos:** sus etiquetas las pone otro sistema de reglas |
| Log4Shell y GoldenSAML de OTRF | Linux, Windows y nube | Sin usar | Prueba de formato: son secuencias muy cortas |
| CAM-LDS, escenario 1 | Linux | Usado en E2 | Desarrollo de E2. [Resultado](v4-linux.md) |
| CAM-LDS, escenario 3, y cuatro capturas de AttackMate | Linux | Sin usar | **Reserva de E2** |
| AIT `russellmitchell` | Linux | Usado en E2 | Ruido de las reglas de texto: su auditd no guarda procesos. Exfiltración por DNS, sin usar |
| AIT Alert Data Set | Alertas | Usado en F6 | E3, vía A |
| Orion 2026 | Red | Días 2 y 3, usados para ajustar. **Días 1, 4 y 5, sin abrir** | [E4.1](e4-dos.md) |
| BOUN, SDN, AdDDoSDN, fondo de 100 IP, CICIDS2017 y CSE-CIC-IDS2018 | Red | Inspeccionados | Repuesto de E4.1 |
| Splunk: T1486, T1490, cron y Gatekeeper | Windows, Linux y macOS | Inspeccionados | E4.2 y E4.3 |
| AnnoCTR e informes públicos | Texto | Usado en F4 | — |

**COMISET REAL está partido por fecha** en `external/comiset/real-completo`: `ajuste`, `comprobacion` y `apartado` (el equipo con Atomic Red
Team). Son 1.782 ficheros y 0,95 GB, con su `MANIFEST.json` y sus huellas en `SHA256SUMS`. De los accesos entre procesos solo se guardan los que
van a LSASS; el resto está contado por hora. No tiene los canales de Security ni de PowerShell.

**La única reserva de Windows es la de Splunk.** Todo lo demás con verdad independiente ya se ha usado para ajustar.

## Los ocho conjuntos del 01-01-2027

Descargados para E2 y E4: 3,8 GB y 1.127 ficheros, con su huella en `SHA256SUMS`. **El reparto entre ajuste y evaluación se fijó antes de mirar
resultados** y está en `eval/resultados/reparto-e4.csv`. De CasinoLimit, Splunk y Tracee se ha usado solo la parte de ajuste. La evaluación de CasinoLimit se abrió una vez, el 02-01-2027. Las demás siguen sin abrir.

| Carpeta | Qué es | Tamaño | Licencia | Ajuste / evaluación |
|---|---|---:|---|---|
| [casinolimit](https://zenodo.org/records/17256954) | Linux. Concurso con atacantes humanos, auditd etiquetado suceso a suceso | 1,7 GB (41 abierto) | CC BY 4.0 | 75 / 65 partidas |
| [tracee-attack](https://zenodo.org/records/24059589) | Linux. Pruebas de Atomic Red Team y Caldera vistas con Tracee | 0,6 GB (39 abierto) | CC BY 4.0 | 60 / 64 técnicas |
| [splunk-otras](https://github.com/splunk/attack_data) | Linux, AWS, Azure, Microsoft 365, ransomware y otros | 1,2 GB | Apache 2.0 | 70 / 75 carpetas |
| [flaws-cloud](https://summitroute.com/blog/2020/10/09/public_dataset_of_cloudtrail_logs_from_flaws_cloud/) | AWS. CloudTrail de 2017 a 2020, de una cuenta de prácticas abierta al público | 0,25 GB | No consta | Hasta 2018 / desde 2019 |
| [invictus-aws](https://github.com/invictus-ir/aws_dataset) | AWS. Registros de un ataque | 4 MB | MIT | Evaluación |
| [invictus-o365](https://github.com/invictus-ir/o365_dataset) | Microsoft 365. Robo de cuenta de correo | 0,6 MB | CC BY 4.0 | Evaluación |
| [macos-attack-dataset](https://github.com/sbousseaden/macOS-ATTACK-DATASET) | macOS. Técnicas sueltas vistas con Elastic | 0,4 MB | GPL, según su README | 38 / 27 ficheros |
| [aincepcion-sl100](https://zenodo.org/records/17659656) | Por mirar | 32 MB | CC BY 4.0 | Sin decidir |

- **Falta un fichero de macOS,** `execution_scripting_python.json`: Windows no dejó guardarlo. No se ha forzado.
- **De Splunk se dejaron fuera las carpetas de la reserva de Windows,** que siguen selladas.

## Los tres conjuntos del 28-12-2026

**Los tres se leen con la v4.** De SOCBED y ATLASv2 no se queda ningún registro sin traducir; de una muestra de evtx-baseline, 6 de 127.041, que son
cambios del portapapeles. Se ha comprobado el formato: el ruido y los ataques están sin medir.

| | SOCBED | evtx-baseline | ATLASv2, días normales |
|---|---|---|---|
| Qué se graba | 20 ejecuciones de una hora con el mismo guion de ataque | Siete equipos que instalan muchos programas | Dos personas trabajando en dos equipos |
| Tiempo | 20 horas | De 2 a 6 horas por equipo | 97 y 100 horas seguidas, noches incluidas |
| Registros | 287.883 | 6.035.506 de Sysmon y 365.325 de Security | 120.063 de Sysmon y 28.031.074 de Security |
| Guiones de PowerShell distintos | 7 | 109, en 139 apariciones | Ninguno |
| Formato | Winlogbeat 7, como DEDALE | `.evtx` | XML de Windows |
| Lector | `detection/v4/winlogbeat.py` | `wevtutil` y `detection/v4/xml_windows.py` | `detection/v4/xml_windows.py`, ya convertido |

**Lo que no arreglan: el ruido de PowerShell.** Se descargaron en parte para medirlo y casi no lo traen. Los siete guiones de SOCBED son seis de
preparar el laboratorio y uno del ataque. Hace falta una sesión propia con unas horas de administración normal.

### ATLASv2, partido

Abierto ocupa 172 GB, pero **el 62 % son registros internos de Firefox**. Lo que sirve se ha sacado y convertido en una sola pasada, sin
descomprimir el resto, y ocupa **0,53 GB**. El original se guarda entero por si hiciera falta lo demás.

| Parte | Abierta | Qué se ha hecho |
|---|---:|---|
| Firefox | 106,0 GB | Se queda en el original |
| Security | 38,0 GB | Convertida |
| Sysmon | 0,4 GB | Convertida |
| Conversiones a JSON de sus autores | 22,4 GB | Se quedan en el original: repiten lo de Security |
| Carbon Black en bruto y DNS | 4,9 GB | Se quedan en el original |
| Alertas de Carbon Black y etiquetas | 3 MB | Copiadas |

```bash
.venv/bin/python -m scripts.atlasv2_parte data/external/atlasv2/atlasv2.tar.gz data/external/atlasv2
```

En `external/atlasv2`, `registros/ataque` y `registros/normal` separan los días, y dentro van el equipo (`h1` y `h2`) y el canal. En `etiquetas`
está cuáles son los registros del ataque, y en `alertas`, lo que avisó Carbon Black.

**Antes de usarlo:**

- **El script corrige dos cosas del original.** Sus ficheros van del registro más nuevo al más antiguo, y los de Sysmon de los días normales repiten
  los días anteriores: de 318.527 registros quedan 120.063.
- **Su Sysmon solo apunta cuándo empieza y acaba un proceso,** sin conexiones ni ficheros. Nueve de cada diez
  procesos son del sensor de Carbon Black: quitados esos, quedan 4.793.
- **Security no guarda la orden** de los procesos, y el 95 % son accesos a ficheros.
- **Los ataques salen de otra copia de los equipos.** Sus números de registro no continúan los de los días normales.
- **Los datos no llevan licencia.** Se usan y se citan, pero no se redistribuyen.

**Primer vistazo, sin ajustar nada.** En las 197 horas de Sysmon normal la v4 da 48 alertas, todas de nivel medio: 0,24 por equipo y hora, cuatro
veces las de COMISET. Diez son la captura de red del propio laboratorio y dieciséis, programas que se compilan. Avisa de que con personas de
verdad habrá más ruido, pero no es la medida, que sigue pendiente.

### evtx-baseline, de `.evtx` a registros

Windows trae el conversor, así que no hay que instalar nada. En `cmd`:

```bat
wevtutil qe FICHERO.evtx /lf:true /f:xml /e:Events /uni:true > FICHERO.xml
```

Después, `python -m detection.v4.xml_windows FICHERO.xml SALIDA.jsonl.gz`.

**Algunos ficheros salen cortos o vacíos.** Se copiaron con el registro en marcha y su cabecera no estaba al día: a Windows le faltan los
registros de Sysmon de `win10-client`, `win2022-ad` y parte de los de `win2022-evtx`. `scripts/evtx_cabecera.py` la rehace en una copia, sin tocar
el original. Solo hay que usarlo con los que salen cortos.

## Anotados y sin descargar

| Conjunto | Sistema | Tamaño | Para qué |
|---|---|---:|---|
| [Splunk Attack Data](https://github.com/splunk/attack_data) | Windows | Por fichero | **Reserva de Windows.** 605 carpetas con registros de Windows o Sysmon y 190 técnicas; se han abierto unas pocas |
| [NodLink, simulado](https://github.com/PKU-ASAL/Simulated-Data) | Windows y Linux | Unos 220 MB los de Windows | APT29, Sidewinder y FIN6. Formato propio. Solo investigación |
| [BOTSv1](https://github.com/splunk/botsv1) | Windows | 145 MB de Sysmon y 4 GB de Security | Otra red, sin etiquetas. CC0 |
| [OpTC](https://arxiv.org/abs/2103.03080) | Windows 10, 500 equipos | 1 TB | Escala para E5, solo con equipo prestado. No es Sysmon |
| [DEDALE](https://dedale.inria.fr), auditd, red y syslog | Linux y red | Unos 36 GB | Los servidores Linux de la misma campaña. Los registros de Windows ya están descargados |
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
