# Guion de defensa · Dos pantallas en tres minutos

[Plan general](README.md) · [Ensayo extendido de cinco minutos](dmevals.md)

**Idea de montaje.** El público ve la orden en la consola y después su efecto en el SOC. La voz explica por qué cambia la decisión. Usar Recordly para capturar las dos vistas, con tomas independientes si hace falta. Preparar una pista de narración continua y conservar los originales. Las frases siguientes son de ensayo y se ajustan a lo que realmente aparezca.

| Tiempo | Dispositivo 1 · mando | Dispositivo 2 · SOC | Narración propuesta |
|---|---|---|---|
| 0:00–0:18 | Elegir DMEVALS | Plano general y ficha de Finanzas | «DMEVALS está cerrando la facturación. ¿Cuándo justificaría una alerta en Ventas desconectar un puesto de trabajo?» |
| 0:18–0:35 | Mostrar Casos, abrir C01 y pulsar Empezar | Mostrar sesión y comienzo del flujo | «Desde este segundo equipo reproduzco registros de una emulación documentada. El reloj superior indica la hora original.» |
| 0:35–1:00 | Marcar H01 y H02 | Abrir SCRANTON y evidencias disponibles | «En Ventas aparecen indicios de elevación de privilegios y acceso a credenciales. Aquí se puede revisar qué eventos sostienen cada conclusión.» |
| 1:00–1:25 | Seleccionar H03 | Mostrar P2 entre SCRANTON y NASHUA | «Esta conexión y la actividad en el destino relacionan dos puestos. Ahora Finanzas también requiere investigación.» |
| 1:25–1:50 | Mantener en pausa | Ruta, origen de cada paso y factores de prioridad | «El grafo separa lo observado de lo posible. El ERP es una dependencia ficticia. Esta es la evidencia que explica la prioridad y aquí vemos qué información falta.» |
| 1:50–2:20 | Mostrar el modo automático armado en una segunda toma R02 | Presentar medida, motivo, confirmación y dos pruebas de conectividad | «Repetimos el caso con respuesta automática autorizada en el laboratorio. Comprobamos si Ventas queda aislada y si el puesto de control sigue trabajando.» |
| 2:20–2:45 | Pulsar Restaurar | Verificar recuperación y tarea de Finanzas | «Restauramos la conexión y queda constancia de la medida. Aislar el origen no resuelve lo que ya ha ocurrido en Finanzas.» |
| 2:45–3:00 | Mostrar resumen de la sesión | Cerrar con evidencia, decisión y resultado | «Podemos revisar qué se detectó, qué riesgo justificó la intervención y qué efecto tuvo.» |

## Usar la salida de D1

Abrir `summary.md` para ensayar. El [mando D2](d2.md) carga `view.json` al iniciarse. Usar C01 para la cronología y H05 para las rutas. R02 solo permite ensayar una decisión ficticia. Hasta disponer de D4, sustituir la escena de aislamiento por la revisión de NASHUA. El resultado representa el final del lote. No presentar el orden de emisión de los trabajos SQL como tiempo real del ataque. Al abrir la tarjeta P2, mostrar que el salto a Finanzas sí está respaldado y que el supuesto robo posterior de credenciales en NASHUA se descartó en la revisión. La puntuación se calculó antes de esa revisión. Ningún efecto de aislamiento puede atribuirse a D1.

## Preparación y montaje

- [ ] Ensayar tres veces. Preparar un caso y una semilla fijos. Ocultar notificaciones, credenciales, pestañas ajenas y datos personales. Hacer una prueba de diez segundos y comprobar legibilidad y audio.
- [ ] Capturar ambas pantallas a resolución y frecuencia comunes cuando sea posible. Objetivo de salida 1080p, 30 fps. Mostrar el mismo identificador y una cuenta atrás en las dos vistas. Alinear los clips por el cambio a «sesión iniciada» y comprobar sincronía al final.
- [ ] Usar pantalla completa para leer pruebas y pantalla dividida para la relación entre orden y resultado. Conservar visible la procedencia. Rotular «reproducción acelerada», «análisis posterior», «simulación» y «segunda ejecución» cuando proceda.
- [ ] Grabar la voz en una sola pista siguiendo el montaje. No deducir latencias del vídeo editado. Si se muestran cifras, tomarlas del registro de esa ejecución. No anticipar la emisión de una campaña para sincronizar la voz.
- [ ] Si la automatización no está validada, enseñar la propuesta de respuesta y sustituir la narración de ejecución por «Esta es la medida propuesta y estas son las comprobaciones necesarias para verificarla». Si falta el grafo en directo, identificar la vista precalculada.
- [ ] Exportar una versión de tres minutos, una extendida y capturas estáticas de respaldo. Probar el vídeo local sin Internet en el equipo de presentación. Guardar originales, narración, exportación y manifiesto de sesión fuera del repositorio.
