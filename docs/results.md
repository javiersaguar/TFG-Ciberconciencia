# Resultados de la evaluación

25 de diciembre de 2026 · Versión evaluada: **v2**. Resumen de los informes de F7. El análisis completo está en el capítulo
de Resultados de la memoria.

```bash
./scripts/evaluar.sh             # recalcula y compara todas las cifras; necesita ClickHouse
./scripts/evaluar.sh --offline   # solo con los ficheros del repositorio
```

| Pregunta | Resultado | Informe |
|---|---|---|
| ¿Qué acciones de APT29 dejan alerta? | 13 de 51 confirmadas (25,5 %). 36 llegan normalizadas y ninguna regla salta | [Subpasos](f7-subpasos.md) |
| ¿Y en APT3, sin usar en el diseño? | 10 de 23 con CALDERA y 15 de 45 con Empire. Ninguna llega a una campaña | [APT3](f7-apt3.md) |
| ¿Aciertan las campañas? | 53 de 69 con el patrón correcto (76,8 %, IC 66,1–86,8). 38 de 70 casos esperados | [Consolidación](f7-consolidacion.md) |
| ¿Hay ruido en actividad normal? | 0,95 alertas por equipo y hora y ninguna campaña en 50,6 h de 15 equipos | [Consolidación](f7-consolidacion.md) |
| ¿Aporta el detector de anomalías? | No al mismo coste: de 3 a 58 avisos en 65 ventanas normales, sin ganar ninguna | [Presupuestos](f7-presupuestos.md) |
| ¿Qué orden enseña antes el ataque? | En APT29, la severidad en 6 de 8 comparaciones. En AIT (Linux), la variedad | [Presupuestos](f7-presupuestos.md) |
| ¿Sigue el ritmo real? | Sí, con seis detectores: 836 registros/s, mediana de 1,9 s hasta poder consultar la alerta | [Rendimiento](f7-rendimiento.md) |
| ¿Mejora la v3? | Recoge más acciones, pero pierde campañas correctas y añade ruido. No se adopta | [v3](v3-resultados.md) |

## Dónde falla y por qué

- **Las reglas son el límite principal.** Se pierde más en Sigma que en la ingesta, la correlación o la prioridad.
- **Tres patrones no cubren cualquier ataque.** El descubrimiento de APT3 deja alertas que ningún patrón recoge.
- **Una regla de otro registro llena la cola.** El evaluador solo filtraba por categoría. Está corregido y medido en la v3.
- **Un AUC alto no era detección.** El 0,995 de ML-1 medía su acuerdo con Sigma.

## Pendiente

Revisión a ciegas de 117 casos y siete confirmaciones históricas. Si cambian etiquetas, hay que regenerar la consolidación y las
cifras de la memoria.
