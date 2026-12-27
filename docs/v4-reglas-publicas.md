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
