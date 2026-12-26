# Una apertura cuenta una vez (E1.1)

Cuando un programa abre un objeto vigilado, Windows lo anota dos veces: al pedir el acceso (4656) y al usarlo (4663). Si la misma regla salta
en los dos, son dos alertas de un solo hecho. Al patrón P1 le bastan dos para abrir una campaña de robo de credenciales, y así el agente de
Azure, que abre LSASS una vez, abre una campaña falsa.

Solo cambia la candidata v4. La v2 sigue igual.

## La regla

**Misma regla, equipo, proceso, objeto e identificador de apertura (`HandleId`): una alerta.** Según Microsoft, ese identificador sirve para
relacionar un 4663 con su 4656.

- **Cada petición cuenta de nuevo.** Windows reutiliza los identificadores: el mismo número puede ser otra apertura un instante después.
- **Da igual cuál llegue antes.** Hay capturas con el orden invertido.
- **Sin identificador no se une nada.** Microsoft avisa de que puede faltar y entonces vale `0x0`.
- **Dos reglas distintas sobre la misma apertura siguen siendo dos alertas.**
- **Pasada una hora, el uso vuelve a contar.** Es el mismo plazo que ya usa la regla a1.

## Condiciones, fijadas antes de la medida final

Escritas el 27-12-2026. Si falla alguna de las cuatro primeras, el cambio no se adopta.

| Condición | Límite |
|---|---|
| **Campañas correctas** | No se pierde ninguna de las 53 de la v2 |
| **APT29** | Siguen las 23 acciones de 51 |
| **Exactitud** | Cada alerta quitada tiene otra de la misma regla sobre la misma apertura, comprobado en los registros crudos con otro programa |
| **Traducción y ruido** | 0 registros distintos y ni una alerta más en COMISET |
| **Campañas falsas** | Desaparecen las 13 del agente de Azure |
| **Ataques** | Cada campaña de un ataque que desaparezca se cuenta y se explica |

**Lo que ya se sabía al fijarlas.** En E1.0 se probó una versión aproximada, que unía por cercanía en el tiempo (un segundo). Quitaba 13
campañas y conservaba las 53. La regla exacta no se ha medido todavía.

## Resultado

Medido el 27-12-2026 con las condiciones ya confirmadas en la rama (`e3c56ab`). **Se cumplen todas y el cambio se adopta en la v4.**

| Medida | Antes | Ahora |
|---|---:|---:|
| Campañas falsas del agente de Azure | 13 | **0** |
| Campañas correctas de la v2 conservadas | 53 de 53 | **53 de 53** |
| Campañas nuevas por revisar | 25 | **12** |
| Campañas de un ataque que desaparecen | | **0** |
| Acciones de APT29 con alerta | 23 de 51 | **23 de 51** |
| Alertas en las 209 capturas | 7.922 | **7.879** |
| Alertas por equipo y hora en COMISET, parte de ajuste | 0,57 | **0,57** |

- **Las 43 alertas quitadas tienen su pareja,** comprobado en los registros crudos con otro programa. No queda ninguna pareja sin unir.
- **No es una excepción para Azure.** También une 27 parejas de otros programas, casi todos del ataque. Esas campañas siguen, con menos evidencia
  repetida: la mayor pasa de 41 alertas a 33.
- **COMISET no cambia** porque no trae registros de Security. El efecto en un equipo de uso normal sigue sin medir.

## El otro filtro previsto ya estaba hecho

El plan incluía el filtro por servicio de la v3, que quitaba 1.647 alertas de una regla de antivirus aplicada al registro equivocado. Desde
E1.0 cada regla mira solo su registro: en la v4 esa regla da 0 alertas.

## Qué queda

- **Una campaña falsa de Sysmon.** En `SDWIN-220630130349`, Sysmon abre LSASS cuatro veces. Son aperturas distintas, así que esta regla no las
  une. Haría falta excluir a Sysmon por su ruta completa, no solo por el nombre.
- **Dos reglas sobre una apertura aún abren una campaña.** Entre las nuevas, pasa en `SDWIN-190518202151` y `SDWIN-200922042230`, y en las dos hay un robo de
  credenciales real. Si lo hiciera un programa legítimo, la campaña sería falsa.
- **Un ataque con una sola apertura y una sola regla da una alerta, pero no una campaña.** No ocurre en ninguna de estas capturas.
- **Revisar a mano las 12 campañas nuevas.** Están en `eval/resultados/v4/e1.1-campanas.csv`. La de `SDWIN-190518184306` junta una alerta
  del agente de Azure con otra del ataque.
- **Al conectarla a Redpanda,** los registros de un equipo tienen que llegar al mismo proceso, que es quien recuerda las aperturas.

## Repetirlo

```bash
python -m pytest detection/v4/test_aperturas.py          # 23 pruebas, menos de un segundo
python -m eval.v4.medir banco /tmp/v4
python -m eval.v4.medir correlacion /tmp/v4
python -m eval.v4.medir ruido /tmp/v4
python -m eval.v4.medir resumen /tmp/v4 e1.1
```

**Origen.** Documentación de Microsoft de los eventos [4656](https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4656) y
[4663](https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-10/security/threat-protection/auditing/event-4663).
