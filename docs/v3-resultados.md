# Zenit v3 · Resultados y decisión

25 de diciembre de 2026 · [Protocolo previo](v3-metodo.md) · [Resumen](../eval/resultados/v3/summary.json) ·
[Acciones](../eval/resultados/v3/units.csv) · [Campañas](../eval/resultados/v3/campaigns.csv) ·
[Alertas filtradas](../eval/resultados/v3/filtered.csv) · [Coste en el histórico](../eval/resultados/v3/operation.json)

**La v3 lleva más acciones a una campaña, pero no se adopta.** El P1 más estricto pierde 13 de sus 32 campañas
correctas y el P4 abre 105 campañas en un equipo sin ataque. La v2 sigue siendo la versión validada y la del portal.
El filtro por servicio es el único cambio que conviene incorporar.

## Cobertura

Dos series idénticas de cada versión sobre las mismas entradas. Una acción cuenta si la alerta salta en su registro exacto.

| Captura | Acciones | Alerta exacta v2 / v3 | En campaña v2 / v3 | Alertas v2 / v3 | Campañas v2 / v3 |
|---|---:|---:|---:|---:|---:|
| Splunk, pruebas sueltas · reserva | 10 | 9 / 9 | 2 / 5 | 3.392 / 3.345 | 5 / 33 |
| Splunk, simulación · reserva | 7 | 4 / 4 | 1 / 3 | 3.888 / 3.882 | 1 / 2 |
| APT3, CALDERA · regresión | 23 | 10 / 10 | 0 / 5 | 36.695 / 18.532 | 0 / 3 |
| APT3, Empire · regresión | 45 | 15 / 15 | 0 / 8 | 662 / 662 | 1 / 24 |

- Ninguna acción con alerta en v2 la pierde en v3.
- Casi todo lo que gana v3 en campañas viene de P4. En la reserva, P1 y P3 dan las mismas campañas en las dos versiones.
- De las 33 campañas de v3 en las pruebas sueltas, 25 no contienen ninguna acción anotada. En Empire son 20 de 24. No se
  pueden llamar falsas, porque la referencia no cubre todo lo que ocurrió, pero tampoco hay prueba de que acierten.
- Las capturas de prueba suelta traen ruido de preparación de la propia herramienta. Son diecisiete acciones elegidas a
  propósito: no permiten estimar una tasa general.

## Coste en el corte histórico

Medido con [`eval/v3/operation.py`](../eval/v3/operation.py) y [`history.py`](../eval/v3/history.py) sobre las 6.927
alertas de la v2, en solo lectura. **`operation.py` se escribió después de leer la primera serie.** Describe el coste de cada cambio y no
se ha usado para ajustar la v3.

| Cambio | Efecto | Decisión |
|---|---|---|
| Filtro por servicio | Quita 1.647 alertas, todas de *Relevant Anti-Virus Signature Keywords In Application Log*. Las 69 campañas conservan toda su evidencia. Las unidades de revisión bajan de 6.387 a 4.740 | Conviene incorporarlo |
| P1 con dos reglas y dos eventos | De 41 a 20 campañas. Pierde 7 M, 1 R y **13 V**: diez por tener una sola regla y tres por no incluir acceso, fichero ni limpieza | No |
| P4, descubrimiento | 193 candidatas: 24 en capturas con ataque y 169 en el laboratorio propio, **105 de ellas en su línea base**. Ninguna en los 108 fragmentos normales de COMISET | No en su forma actual |
| Transporte por páginas | 3.401.658 bytes en 9 páginas, la mayor de 524.360, y reconstrucción idéntica | Válido si hace falta |

La línea base del laboratorio es actividad legítima simulada que consulta el usuario y el sistema de forma periódica con
`whoami` y `systeminfo`. Es un caso exigente, pero un inventario automático en una red real se comporta igual.

El protocolo decía que una pérdida de cobertura o la falta de evidencia sobre la precisión impedían sustituir la versión
validada. Se cumplen las dos condiciones.

## Límites

- Una revisión técnica, sin segunda persona. Los autores de las reglas públicas pueden conocer estos ejercicios.
- Una de las 20 campañas de P1 que se mantienen no se pudo comparar entera. Al repetir la v2, dos campañas de COMISET citan
  cinco alertas que ya no están en la tabla, y las otras 39 coinciden.
- Splunk y APT3 quedan consumidos. Otra versión necesita otra reserva.
- No se ha medido velocidad ni se han cargado las campañas de v3 en el almacén o en el portal.

## Qué probar después

1. El filtro por servicio sobre la v2, regenerando la consolidación.
2. P4 solo cuando el descubrimiento sea raro para ese equipo o ese proceso padre, medido contra las 105 campañas de la línea base.
3. Revisar las diez campañas correctas que P1 pierde por tener una sola regla, para buscar un requisito menos tosco.

## Comprobar y repetir

```bash
.venv/bin/python -m eval.v3.report --check      # recalcula tablas y huellas sin datos originales
PYTHONHASHSEED=0 .venv/bin/python -m eval.v3.history --check
PYTHONHASHSEED=0 .venv/bin/python -m eval.v3.operation --check   # estos dos leen ClickHouse
.venv/bin/python -m pytest -q detection/v3 eval/v3
bash eval/v3/run.sh                             # ensayo completo, en torno a media hora y con Docker
```
