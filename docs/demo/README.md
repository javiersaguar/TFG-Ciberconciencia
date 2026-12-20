# Demo Lab · Del incidente a la respuesta

Plan de trabajo del 20 de diciembre de 2026 · [Roadmap](../ROADMAP.md) · F8, F9 y extensión experimental de F7.

En la defensa queremos enseñar cómo cambia la decisión del analista cuando una alerta en Ventas pasa a afectar a Finanzas. Después estudiaremos si la misma campaña sigue siendo detectable entre miles de eventos legítimos y qué coste tiene automatizar la respuesta.

| Documento | Para qué sirve |
|---|---|
| [D1 · Ejecución reproducible](d1.md) | Comando, requisitos, validación de campañas, resultados y entrega al mando |
| [D2 y D3 · Mando y pantalla](d2.md) | Lanzador Windows, QR, 25 recorridos, pantalla del ataque y pruebas |
| [DMEVALS](dmevals.md) | Empresa, inventario, arquitectura de dos dispositivos, mitigaciones reversibles y ensayo de cinco minutos |
| [Catálogo y mando](catalogo.md) | Casos, fuentes disponibles, controles de variación y contrato de sesión |
| [Escala y respuesta](evaluacion.md) | Organizaciones mayores, medición bajo carga y futuro agente de respuesta |
| [Grabación en Recordly](recordly.md) | Guion narrado de tres minutos, dos pantallas y respaldo local |

## Orden de construcción

Primera estimación por sesiones concentradas de 2–3 horas, suponiendo servicios disponibles. Revisarla tras el primer ensayo. Son objetivos de trabajo, sin compromiso de fechas. La grabación de defensa cabe dentro de F9. Las ampliaciones experimentales quedan fuera del camino crítico del MVP.

| Orden | Sesiones | Entrega y comprobación |
|---|---:|---|
| D0 · Fuentes | Hecho | Inventario de diez ficheros, control de lectura y documentación. Verificación local completada |
| [D1 · Primer recorrido](d1.md) | Hecho | Dos ejecuciones coincidentes de APT29 día 1. 742 alertas, 4 campañas, 5 rutas y 4 prioridades. 7 min 36 s y 8 min 40 s |
| [D2 · Mando](d2.md) | Implementado | Probado con tres navegadores y dos interfaces del anfitrión. Pendiente el ensayo con dispositivos externos |
| [D3 · Pantalla del ataque](d2.md) | Hecho | Mapa 2D y 3D, evidencia de P2, ruta posible y factores de la prioridad. Resultados rotulados como precalculados. Se sirve entera desde el propio equipo |
| D4 · Contención | 1–2 | Aprobar y repetir en automático sobre un recurso desechable. Comprobar efecto, continuidad de un segundo servicio, caducidad y reversión |
| D5 · Defensa | 1 | Tres ensayos, capturas sincronizadas, voz y vídeo de tres minutos. Guardar también el recorrido largo |
| D6 · Ampliaciones | Por piloto | Más fuentes y organizaciones, carga graduada y experimento de respuesta con agente |

**Objetivo inicial de D1 a D5** · 5–7 sesiones (10–21 horas). Si las ventanas de correlación o la integración de datos requieren más tiempo, mantener una versión navegable con resultados precalculados identificados y medir el trabajo pendiente. El objetivo mínimo de F9 sigue siendo mostrar alerta, campaña, ruta y prioridad.

## Procedimiento de referencia del primer ensayo

1. Ejecutar `python3 demo/check_sources.py` desde la raíz con Python 3.11 o posterior. Lee los JSON por líneas y comprueba los dos ZIP contra el inventario del proyecto. No requiere servicios. Un fallo devuelve un código distinto de cero.
2. Preparar una sesión aislada con almacenamiento, topics y estado de Flink propios. Conservar el identificador de captura para consultar referencias y separar la ejecución con un identificador nuevo. No escribir en las tablas de F6 ni reutilizar campañas antiguas como si acabaran de llegar.
3. Revisar la lectura del ZIP y el reloj antes de conectar `pipeline/replay_dataset.py`. Espera JSONL, usa campos de tiempo en un orden concreto y omite esperas largas. Contrastar UTC con el normalizador, medir retrocesos de tiempo y comprobar el cierre de ventanas por partición. No forzar el orden de los hechos para encajar el guion.
4. Capturar una tabla por hito con hora de evidencia, recepción, emisión, identificador de campaña, versión y enlace a la prueba. Contrastar Flink con ClickHouse v2 sin asumir equivalencia. Confirmar que P2 recibe eventos y alertas. Si el grafo solo está calculado para el día completo, mostrarlo como análisis posterior.
5. Conservar para el ensayo una exportación sin datos sensibles de cada vista y un informe de diferencias. Guardar datos y grabaciones fuera de Git. La API se consume en lectura cuando su contrato esté disponible. Ningún paso de este plan cambia el modelo de F6.

**Estado actual.** [D1](d1.md) procesa APT29 día 1 por lotes y exporta la cronología y los resultados al terminar. El mando D2 mueve la pantalla del ataque D3. Faltan la prueba física en la red de la defensa, los ensayos de carga, la mitigación y el vídeo.
