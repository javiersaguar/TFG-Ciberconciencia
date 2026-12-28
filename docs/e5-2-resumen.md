# E5.2 · Qué demostró Zenit en el portátil

**Cierre del 28 de diciembre de 2026.** La evaluación local queda cerrada con la serie `d02`. No hace falta repetirla para continuar el TFG.

## Resultado principal

Zenit conservó las **742 alertas y las cuatro campañas de APT29** del control al añadir el tráfico real de 13 equipos de COMISET. Coincidieron los identificadores y las huellas en las cuatro mezclas válidas. Las seis particiones de Sigma acumularon cola en todas ellas. El sistema terminó de procesar los datos, pero las alertas llegaron con retraso.

Cada repetición de la hora 06 recibió 5.451.551 registros. Se normalizaron 5.447.858 y quedaron 3.693 rechazos con motivo registrado. Para procesarlos en una hora hacían falta 1.513 eventos normalizados/s. Incluso la repetición más rápida alcanzó solo 1.037 eventos/s, contando el tiempo de vaciado de la cola.

| Ventana de COMISET | Eventos normalizados/s | Tiempo adicional para vaciar la cola | Latencia mediana de alerta de APT29 |
|---|---:|---:|---:|
| 06 · primera | 1.037 | 27,57 min | 10,73 min |
| 06 · segunda | 1.004 | 30,41 min | 12,04 min |
| 06 · tercera | 809 | 52,29 min | 18,23 min |
| 07 · contraste | 838 | 29,23 min | 14,76 min |

Sin tráfico de fondo, la mediana de alerta de APT29 fue de 0,58 segundos. La latencia se mide desde el envío hasta la lectura de la alerta. La correlación posterior de campañas por lotes queda fuera de ese tiempo.

## Límites de la interpretación

- **Energía.** El registro de Windows sitúa un cambio de MSI Center a las 23:11:50 CET, compatible con el paso a Equilibrado indicado por el operador. Los detectores de la segunda mezcla habían terminado a las 23:08:55 y la tercera empezó a las 23:13. Las tres cumplen los umbrales de emisión. La mediana conjunta de 1.004 eventos/s describe sesiones con condiciones distintas. La diferencia entre ellas no permite cuantificar el efecto del perfil energético.
- **Transporte.** Al saturarse Sigma a velocidad real, los ensayos a 2× y 4× se limitaron al emisor y al bus. Ambos cumplieron los plazos. Con 13 equipos originales y 37 copias se releyeron los 20.554.213 registros, pero el p99 de emisión fue de 364,16 ms frente al límite de 250 ms. Queda sin demostrar la detección en tiempo real para 50 equipos.
- **Alcance.** Se midió un único portátil con seis lectores Sigma. Las cifras dependen del equipo y de estas ventanas de tráfico. Las alertas de fondo carecen de etiquetas que permitan clasificarlas como falsas alarmas.

## Si se dispone de hardware prestado

La repetición es opcional. Abrir una serie independiente, conservar los datos, la semilla y los umbrales, y registrar hardware, recursos, perfil energético y carga concurrente. Empezar por la hora 06 con seis lectores como referencia en el nuevo equipo. Para evaluar el escalado, comparar después seis y doce particiones con un lector por partición en ese mismo equipo. Mantener los resultados separados de `d02`.

[Mediciones](e5-2d-resultados.md) · [Método, incidencias y verificación sin clúster](e5-2d-matriz.md) · [Resultados en JSON](../eval/resultados/e52d.json)
