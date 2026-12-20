# De Ventas a Finanzas · Demo de Ciberconciencia

Propuesta para una demostración de cinco minutos con dos dispositivos. Documento independiente de F6. Todo lo referido al controlador remoto y al ejecutor de medidas es trabajo propuesto.

Para la defensa se usará el [montaje de tres minutos](recordly.md). Volver al [plan general](README.md).

**Pregunta para abrir la demo**  
«Hay actividad sospechosa en el ordenador de Ventas. ¿Qué evidencia justificaría desconectarlo, qué perderíamos y cómo sabríamos si ha funcionado?»

## 1. La empresa que verá el público

DMEVALS Distribución es una empresa ficticia que vende material de oficina. Ventas registra pedidos, Finanzas factura y TI mantiene las identidades y la recuperación. El cierre de facturación está en curso. El objetivo operativo es contener la incidencia sin interrumpir el trabajo de toda la empresa.

| Responsable | Activo | Servicio y dependencia | Consecuencia de aislarlo | Procedencia |
|---|---|---|---|---|
| Ventas | SCRANTON | Puesto de pedidos, identidad corporativa | Un comercial pierde acceso | Equipo de APT29, función ficticia |
| Finanzas | NASHUA | Puesto de facturación, usa FS01 | Se para la revisión de facturas en ese puesto | Equipo de APT29, función ficticia |
| RR. HH. | UTICA | Gestión de personal, identidad corporativa | Se interrumpe el trabajo de RR. HH. | Equipo de APT29, función ficticia |
| TI | NEWYORK | Directorio corporativo | Riesgo de interrupción general de autenticación | Controlador de dominio de APT29 |
| Finanzas | FS01 | Documentos compartidos y enlace con ERP | Facturas inaccesibles | Extensión ficticia |
| Finanzas | ERP-DB | Registro de pedidos y facturación | Se detiene el cierre | Extensión ficticia |
| TI | BACKUP01 | Recuperación de sistemas | Se pierde capacidad de recuperación | Extensión ficticia |

Cada ficha mostrará propietario, función, dependencias, criticidad en su escala original, última evidencia, medidas autorizadas y modo de recuperación. Mantener los identificadores de los equipos. Mostrar los departamentos como alias. La criticidad visual del portal y la del grafo tienen escalas distintas.

## 2. Qué ocurre en cada dispositivo

**Dispositivo 1 · portátil o móvil del presentador.** Una consola local autenticada permite elegir un caso, iniciar, pausar, avanzar al siguiente hito, aprobar una medida, revertir y restablecer. Los scripts solo envían órdenes de un catálogo cerrado con identificador de sesión. El dispositivo no necesita acceso a las máquinas representadas ni a las bases de datos.

**Dispositivo 2 · equipo del TFG y proyector.** Un coordinador aislado reproduce telemetría guardada con el orden y las horas originales. El tiempo de espera se puede comprimir. En pantalla se ven la organización, las evidencias y la decisión del analista. La sesión debe funcionar en una red local sin Internet.

    Consola → coordinador → replay de registros → detección → campañas
                                                       ↓
    Pantalla ← evidencia y prioridad ← grafo y lectura de F6
        ↓
    Política → ejecutor aislado → comprobación independiente → auditoría

**Dos modos explícitos.** En directo, el portal solo avanza cuando recibe resultados de la sesión. En modo grabado, muestra resultados previamente calculados y rotulados como tales. La hora del evento y el tiempo de procesamiento se muestran por separado. Una pausa del presentador no modifica las ventanas de correlación.

## 3. Catálogo de casos que activan los scripts

| Caso | Entrada | Qué debe poder inspeccionarse | Criterio de interpretación |
|---|---|---|---|
| 00 · Jornada normal | Captura etiquetada de actividad benigna | Actividad y posibles alertas aisladas | Cero contenciones automáticas. Registrar cualquier falso positivo |
| 01 · Escalada | APT29 día 1, SCRANTON | P3, evidencia de elevación acompañada de descubrimiento o persistencia | Mostrar qué eventos justifican la agrupación |
| 02 · Credenciales | APT29 día 1, SCRANTON | P1, evidencia de acceso a memoria de LSASS y etapas correlacionadas | Un indicio de acceso no prueba que se obtuvieran contraseñas |
| 03 · Movimiento lateral | APT29 día 1, SCRANTON → NASHUA | P2, conexión desde el origen y ejecución correlacionada en destino | Mostrar ambos extremos y la diferencia temporal |
| 04 · Incidente completo | Día 1 en orden original | P3, P1 y P2 en contexto, rutas y medidas | Conservar el historial aunque se aplique una medida |
| 05 · Segundo escenario | APT29 día 2, sesión independiente | Comparar rutas hacia NEWYORK con otra distribución de sesiones | No mezclar identidades ni hechos de ambos días |

Empezar por 04 y 00. Los casos individuales serán puntos de navegación de una reproducción completa, con el contexto previo necesario para correlacionar. Probar los recortes antes de ofrecerlos como casos independientes. El caso 05 queda como ampliación.

**Límites de la evidencia.** Ejecutar los scripts reproduce registros, sin lanzar ataques contra equipos. La cronología del portal incluye pasos narrativos que no constituyen detecciones independientes. La [revisión del 20 de diciembre](../../scoring/mejoras.md) clasifica P1 de NASHUA como falso positivo de categoría M. El salto P2 sigue respaldado. No usarlo para activar una medida. ERP y copias se muestran como hipótesis de negocio. Solo atribuir rutas al razonador cuando haya una prueba devuelta por él.

## 4. Ensayo extendido de cinco minutos

| Tiempo | Acción del presentador | Qué se ve y qué se explica |
|---|---|---|
| 0:00–0:35 | Abrir el mapa 2D y seleccionar Finanzas | Mostrar qué servicios dependen del dominio y cuánto costaría aislarlo. Una comprobación benigna muestra la conectividad inicial |
| 0:35–1:25 | Iniciar el caso completo desde el segundo dispositivo | Se ilumina SCRANTON. Abrir la evidencia de P3 y P1. Explicar por qué dos señales elevan la preocupación |
| 1:25–2:10 | Avanzar al salto entre departamentos | Abrir P2 y mostrar origen, destino y eventos. «Ahora hay que investigar también Finanzas» |
| 2:10–3:00 | Seleccionar el incidente y la ruta | Distinguir pasos respaldados, inferencias y activos ficticios. Mostrar factores, cobertura y datos ausentes de F6 si están disponibles |
| 3:00–4:15 | Aprobar el aislamiento del puesto de prueba asociado a Ventas | Ver el cambio aplicado, la pérdida de conectividad de prueba y la continuidad del servicio de control en RR. HH. NASHUA sigue bajo investigación |
| 4:15–5:00 | Revertir y mostrar el registro | Recuperar conectividad y cerrar con el riesgo residual. Comparar con una rama hipotética donde se interviene antes del salto |

Los tiempos son objetivos de presentación. Ensayar primero las latencias. La detección puede cerrarse después del evento por las ventanas de correlación. Si una alerta llega tarde, usar la rama hipotética solo como análisis retrospectivo.

## 5. Qué significa ejecutar una mitigación

Separar el historial inmutable de APT29, el estado hipotético de la organización y el estado comprobable del entorno de prueba. Una reproducción histórica seguirá conteniendo el salto aunque se desconecte un contenedor. No retirar pruebas ni afirmar que se evitó aquel salto.

| Medida | Modo propuesto | Verificación |
|---|---|---|
| Abrir expediente y adjuntar evidencias | Automático al recibir una campaña de esta sesión | Un expediente por incidente aunque se repita la notificación |
| Aislar el puesto de prueba de Ventas | Primero con aprobación. Después automático solo en el laboratorio preautorizado | Un cliente de prueba de Ventas deja de alcanzar el servicio ficticio y otro de RR. HH. lo sigue alcanzando |
| Investigar Finanzas tras P2 | Automático para generar tarea y conservar contexto | La tarea permanece abierta tras aislar Ventas |
| Restringir una cuenta, aislar el dominio o detener el ERP | Simulación de impacto y revisión humana | El portal explica dependencias y no ejecuta cambios sobre esos activos |

**Política de demostración.** Solo habilitar aislamiento automático con sesión armada, objetivo desechable autorizado, evidencia P1 y P3 sobre el mismo origen validada para esa sesión y comprobaciones iniciales correctas. F6 aporta contexto. Una puntuación por sí sola no concede permiso. Para enseñar P2 antes de la respuesta, usar aprobación manual en la pasada principal y reservar la respuesta automática para una segunda pasada.

**Ejecución reversible.** Dos clientes y un servicio de prueba en una red virtual independiente bastan para el primer ensayo. El ejecutor admite únicamente acciones predefinidas sobre esos recursos. Mantiene separado el canal de gestión, registra el estado previo, aplica una vez, verifica y revierte al caducar la medida o al pulsar Restaurar. Bloquear ante destino desconocido, telemetría antigua o sesión ajena. Si falla la verificación, mostrar «sin verificar», intentar revertir y comprobar la recuperación. Conservar motivo, hora, responsable, objetivo, evidencia y pruebas antes y después.

## 6. Construcción sin interferir con F6

1. **Ensayo de datos.** En un entorno independiente, reproducir día 1 y comprobar qué campañas produce realmente cada versión. Verificar los eventos de red de P2, cierre de ventanas y diferencias entre Flink y las vistas v2 de ClickHouse. Guardar evidencia por hito y medir la espera. No consultar resultados futuros para simular una detección en directo.
2. **Control remoto.** Crear un proyecto separado para el coordinador, los guiones, el inventario y los resultados de ensayo. Aislar almacenamiento, colas e identificadores de ejecución. Si el procesamiento aún no está listo, ensayar con exportaciones de solo lectura.
3. **Vista del analista.** Reutilizar la organización DMEVALS y el panel «Por qué» cuando se integre el portal. Mientras tanto, preparar una vista independiente. Consumir solo lecturas de incidentes, detalle y rutas. Comprobar la correspondencia con el escenario y el corte temporal. Si falta un dato, indicarlo. No duplicar la fórmula de F6.
4. **Respuesta.** Construir primero la vista previa de impacto, luego la acción aprobada y finalmente el modo automático acotado. Probar cancelación, duplicados, fallo del ejecutor y restauración.
5. **Defensa.** Tres ensayos cronometrados, exportación local navegable y vídeo de respaldo. Registrar versión de reglas, corpus, modo, duración y resultado de cada ensayo.

### Criterios para dar la demo por preparada

- El segundo dispositivo inicia y pausa la sesión sin acceso directo al backend de datos.
- El público puede recorrer desde una campaña hasta sus eventos y distinguir lo observado de una hipótesis.
- La actividad benigna no provoca aislamiento. Una orden duplicada no altera dos veces el entorno.
- El aislamiento cambia una prueba de conectividad, la prueba de control sigue funcionando y ambas funcionan tras revertir.
- La pantalla conserva el riesgo residual en Finanzas y vuelve a un estado inicial limpio al reiniciar.
- El modo de respaldo funciona sin Internet y deja visible su procedencia.

## Referencias internas para implementarlo

- Portal y organización · `frontend/src/paginas/conciencia/organizaciones/dmevals.ts`, `frontend/src/paginas/respuesta/plan.ts`.
- Cronología y reproducción · `docs/scenarios/apt29-day1.md`, `pipeline/replay_dataset.py`.
- Detección · `detection/patterns/v2/` y `Memoria/sections/pilarA.tex` del repositorio de memoria.
- Evidencia y rutas · `graph/model.md`, `graph/seed/apt29.json`, `api/modelos.py`.
- Estado de los experimentos · `BITACORA.md` del repositorio de memoria. Plan de defensa en `docs/ROADMAP.md`.
