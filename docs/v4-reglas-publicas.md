# Reglas públicas que no se cargaban (E1.2)

SigmaHQ publica 2.879 reglas de Windows y la v4 cargaba 2.086. Faltaban las de PowerShell, varias de Sysmon, las de caza y las de amenazas
emergentes. La v2 no cambia.

## Qué se carga

- **La versión de diciembre,** commit `7e5653f` de SigmaHQ (22-12-2026), en `data/sigma-7e5653f`. La v2 sigue con la de julio, en `data/sigma`.
- **Toda regla de Windows cuyo registro llegue al motor.** Quedan fuera, con su motivo en `detection/v4/campos.yml`:
  - 59 que piden registros de Sysmon sin mapeador. Entran en E1.3.
  - 15 que piden lecturas o cambios de nombre de ficheros. Windows no los guarda en ningún registro de eventos.
- **Los campos de PowerShell que pierde el recolector** se recuperan del mensaje. NXLog los deja vacíos cuando el bloque es largo.

## Alerta o señal

Una **señal** queda guardada, pero no sale en la bandeja ni abre campañas. Servirá a las secuencias (E1.7) y al riesgo (E1.8). Una regla nueva
es señal si cumple una de estas tres:

1. **Su nivel es bajo o informativo.** Lo dice la norma de Sigma: una regla informativa no debe abrir ninguna alerta, y una baja rara vez es un
   incidente por sí sola.
2. **Pasa de 0,01 alertas por equipo y hora** en la parte de ajuste de COMISET: más de 12 en 1.269 horas. Es el límite de las reglas propias.
3. **Salta en la línea base del laboratorio,** 5,8 horas sin ataque. Cuenta sobre todo para lo que COMISET no trae: Security y PowerShell.

**Las que ya avisaban en la v2 siguen avisando,** aunque sean de nivel bajo o ruidosas. P3 necesita varias como evidencia y cambiarlas ahora
mezclaría dos medidas. No es un trato igual para todas: el resultado dirá cuánto cambiaría si lo fuera.

## Condiciones, fijadas antes de la medida

Escritas el 27-12-2026. Si falla una de las cuatro primeras, el cambio no se adopta.

| Condición | Límite |
|---|---|
| **Nada se pierde** | Siguen las 23 acciones de APT29 y las 53 campañas correctas de la v2 |
| **Ruido** | Como mucho 1 alerta por equipo y hora en COMISET, parte de ajuste. Hoy, 0,57 |
| **Actividad normal** | Ninguna campaña nueva en las 74 horas normales de COMISET ni en la línea base del laboratorio |
| **Traducción** | Toda regla cargada puede saltar, y traducida y original coinciden en todos los registros medidos |
| **Señales aparte** | Ninguna señal entre las alertas ni en la evidencia de una campaña |
| **Campañas nuevas** | Se cuentan y se miran una a una. No se suman a las correctas hasta que las revise una persona |

**Añadido después de la primera medida.** «Uncommon GrantedAccess Flags On LSASS», de caza, pasa a señal. Seis de sus ocho avisos eran del
agente de Azure, un programa legítimo, y volvían a abrir cinco campañas falsas de las que quitó E1.1. Ninguna acción de APT29 ni campaña
correcta depende de ella, así que el cambio solo puede bajar las cifras. Después se ha repetido la medida entera.

**Lo que ya se sabía al fijarlas.** El plan midió estas reglas sobre APT29 con los nombres de campo originales: se esperan tres acciones más
como alerta (1.A.1, 1.A.2 y 7.A.2) y cinco como señal (3.B.3, 4.A.3, 11.A.13, 12.A.2 y 16.D.1). También se sabía que «Scheduled Task Created»
da 328 alertas en una muestra pequeña de COMISET. El ruido de las demás no se ha mirado.

## Resultado

Medido el 27-12-2026 con las condiciones ya confirmadas en la rama (`1012855`). **Se cumplen todas y el cambio se adopta en la v4.**

| Medida | Antes (E1.1) | Ahora |
|---|---:|---:|
| Acciones de APT29 con alerta | 23 de 51 | **26 de 51** |
| Acciones de APT29 con alerta o señal | 23 | **31** |
| Campañas correctas de la v2 conservadas | 53 de 53 | **53 de 53** |
| Campañas nuevas en actividad normal | 0 | **0** |
| Campañas nuevas en capturas de ataque, por revisar | 12 | **18** |
| Alertas por equipo y hora en COMISET, parte de ajuste | 0,57 | **0,58** |
| Señales por equipo y hora en COMISET | | 16,9 |
| Registros con traducción distinta, de 3,6 millones | 0 | **0** |
| Reglas cargadas | 2.091 | **2.801** |
| Alertas en las 209 capturas | 7.879 | 17.355 |

- **Las acciones nuevas son las previstas.** 1.A.1 y 1.A.2, el programa con el nombre invertido, y 7.A.2, que lee el portapapeles. Como señal
  quedan 3.B.3, 4.A.3, 11.A.13, 12.A.2 y 16.D.1.
- **Separar señales era necesario.** «Scheduled Task Created», de nivel bajo, da 21.008 de las 21.424 señales de COMISET. Como alerta habría
  multiplicado el ruido por casi 30.
- **De 2.801 reglas, 2.710 avisan y 91 dejan señal:** 87 por su nivel, una nueva de nivel bajo en una carpeta antigua, dos porque saltan en la
  línea base y la del agente de Azure.
- **Cambiar de versión corrige errores de Sigma.** Dejan de salir 22 alertas. Catorce eran de una regla que en julio tenía mal puestas las comillas
  y no aplicaba sus exclusiones.

## Lo que hay que saber de la cifra

- **7.A.2 depende de una regla cuyo ruido no hemos medido.** Mira el registro 4103 de PowerShell, y ninguna captura normal lo trae. Les pasa a
  **76 de las 625 reglas nuevas que avisan.** Sin 7.A.2 serían 25. Las otras dos salen de la creación de procesos, que sí está en COMISET, y
  allí la regla no salta.
- **Una sola regla da 6.564 de las 17.355 alertas.** «Alternate PowerShell Hosts» salta con cada orden de PowerShell que no lance
  `powershell.exe`, 3.954 veces en los dos días de APT29. Es una de esas 76. Antes de llevar la v4 al portal hay que medirla en uso normal
  o contarla una vez por proceso, como ya hace a1.
- **Las reglas antiguas tienen un trato mejor.** *Resuelto en E1.3: ya se miden igual.* Con la misma vara para todas serían **24 de 51**:
  1.B.2 y 4.A.2 dependen de una regla de nivel bajo. Aplicar a las antiguas solo el límite de ruido dejaría las 26 y bajaría el ruido de 0,58 a
  0,08, pero pasaría a señal nueve reglas, dos de nivel alto. Faltaba ver qué campañas perdería.
- **Las seis campañas nuevas de este paso son de P3 y están en capturas de ataque.** Hay que mirarlas a mano. La más dudosa es la del laboratorio
  propio, que junta un `whoami`, un `systeminfo` y un hilo remoto de origen desconocido en 95 segundos.

## Tres errores que han salido al cargarlas

- **Vacío no es ausente.** Los mapeadores de la v2 rellenan con vacío el campo que no venía, y «contiene cualquier cosa» también casa con vacío.
- **Defender escribe sus campos con espacios** («New Value»). Tres reglas no saltaban con la muestra oficial de SigmaHQ.
- **El recolector pierde el código de un bloque de PowerShell largo:** 613 de los 3.482 bloques. Sigue en el mensaje y se recupera. Comparado con
  los registros que traen las dos cosas, coincide salvo en caracteres escapados y finales de línea.

## Cobertura de ATT&CK, corregida

`detection/coverage_matrix.py` cuenta reglas de PowerShell que la v2 no carga. No se toca, porque la v2 está sellada. La cifra buena la da
`python -m detection.v4.cobertura`:

| | Reglas | Técnicas |
|---|---:|---:|
| v2, como la contaba | 2.301 | 300 |
| **v2, lo que ejecuta** | **2.093** | **292** |
| v4, alertas | 2.710 | 312 |
| v4, alertas y señales | 2.801 | 314 |

Es cobertura sobre el papel: que haya una regla no quiere decir que detecte la técnica.

## Qué queda

- **Medir el ruido de PowerShell y Security.** evtx-baseline ocupa solo 621 MB, pero SigmaHQ ya prueba contra él todas sus reglas en cada cambio.
  Sirve para las reglas propias y para lo demás da una cifra optimista. Descargado el
  28-12-2026: de PowerShell apenas trae 139 guiones. *Corregido al preparar E1.3:* aquí se decía que el que hacía falta era
  DEDALE, pero no trae PowerShell ni los accesos a objetos de Security.
- ~~**E1.3:** los mapeadores que faltan.~~ Hecho, en [v4-registros.md](v4-registros.md).
- **P3 no lee todavía el código recuperado.** Se ha dejado igual para no mezclar dos cambios.

## Repetirlo

```bash
python -m pytest detection/v4                 # 131 pruebas, medio minuto
python -m eval.v4.medir banco /tmp/v4
python -m eval.v4.medir correlacion /tmp/v4
python -m eval.v4.medir ruido /tmp/v4
python -m eval.v4.medir senales /tmp/v4       # reglas nuevas que avisan y pasan del límite: ninguna
python -m eval.v4.medir resumen /tmp/v4 e1.2
```
