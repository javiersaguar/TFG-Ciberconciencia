# Órdenes disfrazadas (E1.10)

**La v4 mira cada orden tal como llega y, además, sin disfraces.** Windows y sus programas entienden una orden escrita de muchas formas, y las
reglas públicas buscan la de siempre. Con unas comillas de más, `reg "s"a"v"e` hace lo mismo que `reg save` y la regla no lo ve.

No usa modelos. La v2 no se toca y el portal sigue con ella.

## Qué se deshace

| Disfraz | Ejemplo | Cómo queda |
|---|---|---|
| Comillas que sobran | `reg "s"a"v"e HKLM\SAM` | `reg save HKLM\SAM` |
| Espacios y tabuladores de más | `net   user` | `net user` |
| `^` de `cmd` y `` ` `` de PowerShell | `n^et us^er` | `net user` |
| Letras parecidas e invisibles | `reg sᵃvᵉ` | `reg save` |
| `-` por `/`, y al revés | `taskkill -f` | Las dos formas |
| Base64 de PowerShell | `powershell -enc SQBFAFgA…` | `powershell -enc IEX…` |

El código está en [orden.py](../detection/v4/orden.py). Se aplica a la orden de un proceso, a la de su padre y al programa de un servicio nuevo.

**Solo puede añadir alertas.** Primero se mira la orden original, igual que antes. Después, a las reglas que no han saltado se les enseñan todas
las formas juntas:

- **A la regla le basta con que case una.**
- **A una excepción de la regla, también.** Si la regla dice «avisa si falta `-k`», que en otra forma ponga `/k` no quiere decir que falte. Sin
  este cuidado, los servicios normales de Windows (`svchost.exe -k`) daban 303 alertas falsas en COMISET.

La alerta guarda la orden original y, aparte, la limpia. Una persona ve las dos.

**Tres cuidados que salieron al medir:**

- Las comillas de la ruta del programa no se quitan, porque las pone Windows. Quitarlas daba alertas falsas.
- Los saltos de línea se respetan. Juntar las líneas de un guion largo hacía saltar reglas que miran línea a línea.
- Las secuencias no miran la orden limpia. Repetir un paso las haría empezar de nuevo.

## Cuánto aguanta un ataque disfrazado

El examen coge las órdenes de las capturas de ataque que hoy dan alerta, las disfraza y mira si siguen dándola. Cada disfraz se prueba **solo con
los programas que lo aceptan**: una orden que Windows no entiende no es un ataque. Qué acepta cada uno sale de
[ArgFuscator](https://argfuscator.net/), que lo comprobó programa a programa. Los espacios los separa Windows, y el `^`, `cmd`, según la
documentación de Microsoft.

| Disfraz | Órdenes | Sin ninguna alerta, antes | Ahora |
|---|---:|---:|---:|
| Comillas de más | 579 | 315 (54 %) | 0 |
| - por / y al revés | 103 | 2 (2 %) | 0 |
| Letras parecidas | 38 | 26 (68 %) | 0 |
| Caracteres invisibles | 123 | 94 (76 %) | 0 |
| Espacios de más | 1.304 | 160 (12 %) | 0 |
| Circunflejos en cmd | 160 | 35 (22 %) | 0 |
| Base64 en PowerShell | 14 | 2 (14 %) | 0 |
| Opciones abreviadas | 177 | 0 (0 %) | 0 |
| Varios a la vez | 1.209 | 392 (32 %) | 0 |

- **Comprobado además en un Windows 11,** con 26 órdenes de consulta de ocho programas (`reg`, `net`, `whoami`, `tasklist`, `ipconfig`,
  `certutil`, `cmd` y PowerShell). Disfrazadas dan la misma salida que escritas normal.
- **Con hasta tres trucos a la vez, el 32 % de las órdenes de ataque pasaba sin ninguna alerta. Ahora no pasa ninguna.**
- **Regla a regla:** 46 de las 113 reglas callaban con algún disfraz. Con las opciones abreviadas callan tres, y solo una con los demás.
- **Lo que mide y lo que no.** Dice que la limpieza deshace estos trucos, elegidos a partir de lo publicado. No dice que un atacante no tenga
  otros.

Se repite con `python -m eval.v4.disfraces` y tarda menos de un minuto. El detalle está en
[disfraces.json](../eval/resultados/v4/disfraces.json).

## Qué cambia en la v4

Todo medido otra vez con [el marcador](v4-marcador.md).

| | v2 | v4 | Con órdenes limpias |
|---|---:|---:|---:|
| Acciones de APT29 con alerta, de 51 | 13 | 38 | 38 |
| Con alerta o señal |  | 45 | 45 |
| Capturas de ataque con alguna alerta, de 110 |  | 104 | 104 |
| Campañas correctas de la v2 que siguen | 53 | 53 | 53 |
| Campañas que no estaban en la v2 |  | 18 | 20 |
| Campañas en actividad normal |  | 0 | 0 |
| Alertas por equipo y hora, COMISET | 2,593 | 0,062 | 0,062 |
| Alertas por equipo y hora, DEDALE |  | 0 | 0 |
| Registros por segundo, un proceso |  | 7387 | 7048 |
| Ataques de prueba que recupera, de 234 |  | 0 | 14 |

- **195 alertas y 24 señales más, todas en grabaciones de ataque.** Se han mirado por tipos y corresponden a acciones del ataque: Mimikatz,
  volcados de memoria y descargas escondidas en Base64. No se pierde ninguna de las que había.
- **La mayoría sale del Base64,** que es el disfraz que usan esas grabaciones. Las demás limpiezas apenas cambian nada en ellas: sirven para los
  ataques que vengan.
- **Las dos campañas nuevas son de escalada de privilegios.** Una es del segundo día de APT29: la suscripción de WMI que dejó el atacante arranca
  una descarga escondida en Base64, con la cuenta SYSTEM. La otra está en una grabación en la que PsExec roba los secretos del equipo con
  `reg save`. Se añaden a las 18 que esperan la revisión a ciegas.
- **Dos robos de credenciales de APT29 se unen en uno.** Esa misma descarga ocurre entre los dos. La campaña resultante conserva las pruebas de
  ambos.
- **APT29 sigue en 38 de 51.** Ninguna de las 13 acciones que faltan se recupera limpiando la orden.
- **En 14 de los 234 ataques de prueba** ya avisa otra regla en el mismo proceso, aunque se apaguen las que lo veían. Son ataques que no tendrá que
  encontrar ningún modelo.
- **Va un 5 % más despacio:** 7.048 registros por segundo en un proceso, frente a 7.387.

## El filtro de Python

En DEDALE, la regla «Python Inline Command Execution» daba 8.436 alertas nuevas. Todas son del guion que imita a los usuarios, así que no contaban
como ruido. Aun así, se ha añadido [un filtro](../detection/rules/filtros/python_multiproceso.yml): cualquier programa de Python que se reparte el
trabajo entre varios procesos los abre con esa misma orden, y en otra red molestaría.

Es distinto de los cuatro anteriores, que identifican un programa por su ruta. Este identifica **una orden entera, que Python escribe siempre
igual** salvo dos números ([código de Python](https://github.com/python/cpython/blob/main/Lib/multiprocessing/spawn.py)). Con cualquier otro código
la regla sigue avisando.

## Límites

- **No se deshacen** las variables (`%comspec%`), los textos cortados y vueltos a unir ni las opciones abreviadas de PowerShell (`-nop` por
  `-noprofile`). Las reglas públicas ya suelen traer las abreviaturas: ninguna orden se queda sin alerta por eso.
- **Solo mira la orden.** El código que PowerShell guarda en sus propios registros (4104) no se limpia.
- **`rundll32` y `vssadmin` no están en ArgFuscator.** Con ellos solo se prueban los espacios.
- **La orden limpia es para comparar, no para ejecutarla.** Puede perder unas comillas que hacían falta.
- **Quien conozca esta limpieza puede buscarle un hueco.** Es una carrera, y esto sube lo que cuesta esquivar las reglas públicas.

## Fuentes

- Wietze Beukema, «Bypassing Detections with Command-Line Obfuscation», 24-03-2025:
  <https://www.wietzebeukema.nl/blog/bypassing-detections-with-command-line-obfuscation>. Recomienda limpiar la orden antes de aplicar las reglas.
  Sus datos, programa a programa: <https://github.com/wietze/ArgFuscator.net>. Aquí solo se usa qué acepta cada uno, no se copian.
- Uetz et al., «You Cannot Escape Me: Detecting Evasions of SIEM Rules in Enterprise Networks», USENIX Security 2024 (arXiv:2311.10197). Con
  cambios como estos esquivaron por completo 110 de 292 reglas públicas de procesos.
- Microsoft, [cómo se separan los argumentos](https://learn.microsoft.com/en-us/cpp/c-language/parsing-c-command-line-arguments) y
  [cómo trata `cmd` las comillas](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/cmd).
