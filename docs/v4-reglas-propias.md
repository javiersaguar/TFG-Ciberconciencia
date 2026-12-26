# Reglas propias, primer bloque (E1.4)

Cinco reglas nuevas en formato Sigma, en `detection/rules/windows/`. Se cargan en la candidata v4 junto a las de SigmaHQ. La v2 no cambia.

## Condiciones, fijadas antes de la medida final

Escritas el 27-12-2026. Una regla que no las cumple no se carga como alerta.

| Condición | Límite |
|---|---|
| **Comportamiento** | Sin nombres de fichero, direcciones, usuarios ni equipos de las capturas |
| **Origen** | Cita ATT&CK, documentación del fabricante o una regla pública |
| **Otra captura** | Salta sobre un programa del ataque en al menos una captura que no es APT29 |
| **Ruido** | Como mucho 0,01 alertas por equipo y hora en la parte de ajuste de COMISET: 12 en 1.269 horas |
| **Evasión** | Cambiar nombre, extensión o mayúsculas tiene que dejar una alerta. Si la da otra regla ya cargada, se dice cuál |
| **Campañas** | No se pierde ninguna de las 53 correctas de la v2 ni aparece ninguna nueva |
| **Traducción** | Las dos pruebas de E1.0, también para estas reglas |

**De dónde sale el límite de ruido.** El plan admite 1 alerta por equipo y hora en total y la v4 ya gasta 0,57. Quedan 0,43 para las 16 reglas
propias y para las públicas de E1.2. Con 0,01 por regla, las 16 gastan como mucho 0,16.

**Lo que ya se sabía al fijarlas.** Los borradores y sus variantes se han probado sobre APT29, las demás capturas de desarrollo y la parte de
ajuste. Por eso cumplir estas condiciones es un filtro, no una prueba de que generalicen. La prueba son la parte de comprobación de COMISET
(E1.9) y la reserva sellada (E7), que siguen sin abrir.
