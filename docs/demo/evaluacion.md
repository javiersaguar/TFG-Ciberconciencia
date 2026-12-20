# Escala, detección y respuesta

[Plan general](README.md) · Protocolo piloto propuesto. Los tamaños son objetivos sintéticos. No se ha medido todavía la capacidad del sistema.

## Organizaciones intercambiables

| Perfil | Inventario de diseño | Pregunta que permite estudiar |
|---|---|---|
| DMEVALS Distribución | 4 equipos de captura y 3 activos ficticios | ¿Podemos explicar una campaña de extremo a extremo? |
| Helios Farmacéutica | Reutilizar la maqueta de I+D, TI y planta del portal | ¿Qué cambia al priorizar fórmulas, continuidad industrial o copias? Mantener la etiqueta ilustrativa hasta contar con telemetría propia |
| Red regional | 3 sedes y 100 equipos virtuales | ¿Se mantienen separadas las campañas simultáneas entre delegaciones? |
| Grupo nacional | 10 sedes y 1.000 equipos virtuales | ¿Sigue visible la misma campaña durante el cierre de facturación? |
| Grupo multisede | 50 sedes y 10.000 identidades de equipo simuladas | ¿Qué componente se satura primero y cuánto tarda en recuperarse? |

Cada perfil versiona sedes, áreas, responsables, dependencias, identidades, segmentos, criticidad, sensores, horarios, límites de respuesta y coste de indisponibilidad. Distinguir equipos inventariados, emisores activos y máquinas físicas. En el portal, agrupar por sede y servicio, desplegar solo el área afectada y permitir ir de la cifra agregada al evento. Medir aparte el tiempo de renderizado.

## Prueba de carga reproducible

1. **Base funcional.** Fijar hardware, memoria disponible, particiones, versiones, semillas y reloj. Reproducir C01 sin fondo. Registrar eventos identificables, campañas, etapas y correspondencia con la referencia documentada. Ejecutar B01 y el fondo solo. Revisar falsos positivos antes de mezclar.
2. **Fondo.** Usar COMISET REAL depurado según FA.3, excluyendo `fa_art`. Mantener sus equipos y configuración Sysmon separados de APT29. Para replicar sedes, asignar identidades coherentes por réplica a equipos, cuentas, direcciones y referencias cruzadas. Registrar cualquier desplazamiento de tiempo y conservar la clave de origen. Una réplica añade carga, no evidencia independiente.
3. **Calibración.** Enviar registros locales al entorno de laboratorio. Empezar por 100 eventos/s y duplicar hasta observar cola creciente o alcanzar el presupuesto local. Parar ante límites de recursos, pérdidas o interferencias con otros trabajos. Medir la tasa realmente recibida y localizar el mayor nivel sostenible observado, R. Si se alcanza el tope de ensayo, informar una cota inferior.
4. **Piloto.** Para un tamaño fijo, probar 25 %, 50 % y 80 % de R, una ráfaga corta al 120 % y recuperación al 25 %. Propuesta inicial de 1 min de calentamiento, 5 min estables, 30 s de ráfaga y hasta 5 min de drenaje. Después mantener la tasa y variar el número de emisores. Separar estos factores de la velocidad de la campaña. Tres repeticiones por condición, con orden alternado, mismas semillas por pareja y estado limpio.
5. **Calidad.** Mantener constante el calendario de envío de la campaña entre condiciones y sumar fondo en paralelo. Incluir tiempo suficiente para entregar la captura completa y cerrar ventanas. Comparar por equipo, intervalo, patrón y evidencia, sin depender de identificadores regenerados. Si cambia un resultado, localizar la primera etapa donde diverge. No usar eventos futuros ni etiquetas como entradas del detector.
6. **Informe.** Guardar una fila por ejecución y las curvas de carga frente a retraso, campañas recuperadas y falsas alarmas. Separar repeticiones de rendimiento y número de ataques distintos. La evaluación formal se coordina con F7.

| Dimensión | Medida |
|---|---|
| Capacidad | Eventos/s ofrecidos, recibidos y procesados, bytes/s, CPU, RAM, disco, retraso por partición y tiempo de drenaje |
| Integridad | Registros únicos enviados, persistidos, duplicados, pendientes y en DLQ con causa, conciliados por etapa antes de expandir eventos a alertas |
| Latencia | p50, p95 y p99 de ingesta a alerta. Para campaña medir desde la recepción de la última evidencia necesaria hasta publicación y separar la espera de ventana. Publicar los tiempos individuales con pocas campañas |
| Detección | Campañas de referencia conservadas sobre las de base, omisiones, fusiones entre equipos y falsos positivos revisados por equipo-hora. Calcular precisión y exhaustividad solo con verdad independiente suficiente |
| Operación | Tiempo hasta que el analista ve el incidente, tiempo hasta contener, continuidad de servicios y tiempo de recuperación |

**Criterio piloto.** Considerar aceptable un nivel si no hay pérdidas sin explicar, la cola no crece sostenidamente en el tramo estable, se vacía dentro del plazo de drenaje y se conservan las campañas detectadas en la referencia sin fusionar sedes. Informar cambios de latencia y falsas alarmas aunque pase. Fijar objetivos de servicio antes del ensayo formal. Si falla, publicar hasta qué carga se sostuvo y la primera condición fallida. No extrapolar tráfico de paquetes ni eficacia en producción desde una tasa de registros.

## Comparar la política con un agente futuro

Este experimento mide respuesta a incidentes, separado del agente detector de FB y de la puntuación de F6.

| Variante | Decisor | Ejecución |
|---|---|---|
| M | Analista con sugerencias | Aprobación explícita |
| P | Reglas deterministas | Automática dentro de la política |
| A | Agente que elige entre acciones permitidas o se abstiene | Primero en observación. Solo tras revisión, mismo ejecutor restringido de P |

Congelar antes de probar los casos, medidas admisibles, objetivos, límites y criterios de éxito. Incluir actividad normal, incidente ambiguo, respuesta tardía, disrupción de un servicio crítico y fallo de verificación. Dar a los tres modos la misma evidencia disponible hasta el instante de decisión. Repetir con orden alternado y estado inicial idéntico. Registrar versión del agente y variación entre repeticiones. Separar el efecto de la aprobación humana del tiempo de cálculo.

El ejecutor comprueba objetivo desechable autorizado, alcance, caducidad, duplicados y posibilidad de reversión. Una propuesta fuera de catálogo queda bloqueada y registrada. El agente no obtiene acceso general al sistema. La pérdida del controlador impide nuevas acciones y el temporizador local restaura las ya aplicadas.

**Resultado principal** · proporción de casos con contención verificada dentro del plazo prefijado y servicio de control operativo. En los casos benignos medir intervenciones innecesarias. Publicar además omisiones, abstenciones, intentos bloqueados, tiempo hasta verificar, minutos de interrupción, reversiones fallidas, coste y riesgo residual. Comparar por pares con el mismo caso. Un cambio de color en el mapa no acredita contención.
