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
