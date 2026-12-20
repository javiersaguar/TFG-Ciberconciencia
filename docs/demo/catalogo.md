# Dispositivo 1 · Catálogo y diseño del mando

[Plan general](README.md) · [Inventario externo](../datasets-externos.md) · [Cronología de referencia](../scenarios/apt29-day1.md)

## Entrega D2

El [mando implementado](d2.md) ofrece 25 recorridos en esta instalación. El listado siguiente conserva el diseño ampliado. B02 y L01–L03 siguen pendientes. R01–R03 son decisiones ficticias con dos desenlaces. Se añaden H06 para revisar la falsa alarma de NASHUA y F01–F05 para ejercicios de Helios.

## Boceto de la ampliación

```text
DMEVALS Distribución      Sesión 042       Ensayo · sin acciones
Campañas   Casos cortos   Controles   Carga   Respuesta   Mis sesiones

Caso       Ventas → Finanzas            Fuente    APT29 día 1
Vista      Campaña completa             Hito      Primer salto
Ritmo      ×1  ×5  ×10  ×30  Por hito   Fondo     Sin fondo añadido
Respuesta  Observar / Aprobar / Automática en laboratorio
Variante   Fija / Sorteo compatible     Semilla   42

[Preparar]  [Iniciar]  [Pausa]  [Siguiente hito]  [Repetir]  [Restaurar]
Eventos recibidos  —    Retraso  —    Último hito confirmado  —
```

El catálogo filtra por organización, plataforma, táctica, fuente, duración, patrón, calidad de etiquetas y estado de integración. Ofrecer un modo a ciegas que esconda la solución al analista hasta terminar, una cola de casos y una comparación de dos sesiones. Una tarjeta sin adaptador explica qué falta. El mando debe distinguir **fichero leído**, **reproducible**, **detección contrastada** y **listo para grabar**.

## Casos iniciales

| ID | Elegir desde el mando | Fuente y límite |
|---|---|---|
| B01 | Jornada normal | VM base, 7.496 eventos. Control de falsas alarmas |
| B02 | Oficina con actividad de fondo | COMISET REAL depurado. Mantener fuera las sesiones de pruebas Atomic |
| C01 | Campaña guiada de Ventas a Finanzas | APT29 día 1 completo |
| C02 | Segundo día con otras identidades | APT29 día 2, inventario y sesiones independientes |
| H01 | Escalada con descubrimiento o persistencia | Hito P3 de C01 |
| H02 | Evidencias de acceso a credenciales | Hito P1 de C01 |
| H03 | Salto entre equipos | Hito P2 de C01. Ver ambos extremos |
| H04 | Qué se sabía antes del salto | Pausa retrospectiva de C01. Ocultar resultados posteriores |
| H05 | Qué queda expuesto después | Análisis de rutas de C01, con origen de cada paso |
| V01–V07 | Elegir entre siete variantes de LSASS | Siete capturas de OTRF. Comparar aciertos, ausencias y evidencias dudosas de P1. Mantener cada una en su laboratorio original |
| V08 | Sesión del laboratorio propio | VM ataque, 7.530 eventos. Comparar con B01 y señalar actividad bloqueada |
| R01 | Decisión del analista | C01 con aprobación y comprobación del efecto |
| R02 | Política automática | Misma entrada que R01 con ejecutor de laboratorio |
| R03 | Fallo y recuperación | Simular verificación fallida y revisar la reversión |
| L01–L03 | Hora punta, ráfaga y recuperación | Requieren el piloto de carga y fondo aislado |

H y R reutilizan capturas. Sumar sus botones como ataques independientes falsearía el tamaño de la muestra. Las capturas ajenas a DMEVALS se presentan en su contexto de origen o como simulaciones etiquetadas con una correspondencia explícita. El día 2 nunca hereda el estado del día 1.

## Variación sin nuevas descargas

- **Presentación** · recorrido completo, hito con contexto previo, aleatorio compatible o repetición exacta. La velocidad cambia el tiempo de envío. No cambia la hora de los eventos.
- **Operación** · fondo legítimo, horario, ráfagas, concurrencia de sesiones aisladas y demora de entrega controlada. Una mezcla es sintética. Registrar desfases y semillas. Mantener intactas las relaciones entre equipos y cuentas de cada captura.
- **Negocio** · variar dependencias, servicio prioritario y coste de aislamiento en una copia del inventario. Conservar evidencia y puntuación originales si el backend no ha recalculado el escenario.
- **Respuesta** · observar, aprobar, aplicar política acotada o ensayar un fallo. El sorteo nunca habilita acciones. Desarmar al finalizar, perder conexión o cambiar de sesión.

## Sesión reproducible

Guardar organización y versión, caso, captura y huella, semilla, transformaciones, perfil de carga, versión de reglas y grafo, reloj, modo de respuesta, objetivo autorizado, hitos y resultados. El coordinador valida la combinación antes de iniciar. El dispositivo 1 solo envía identificadores permitidos. El dispositivo 2 confirma cada transición y descarta órdenes repetidas. La restauración genera una nueva sesión y conserva la auditoría anterior.

## Fuentes comprobadas el 20 de diciembre de 2026

Resultado de `python3 demo/check_sources.py`. Los recuentos corresponden a objetos JSON legibles antes de normalizar.

| Captura | Registros | Comprobación |
|---|---:|---|
| APT29 D1 | 196081 | SHA-256, ZIP y JSONL |
| APT29 D2 | 587286 | SHA-256, ZIP y JSONL |
| LSASS 01 | 53698 | JSONL |
| LSASS 02 | 42482 | JSONL |
| LSASS 03 | 41954 | JSONL |
| LSASS 04 | 40568 | JSONL |
| LSASS 05 | 59707 | JSONL |
| LSASS 06 | 58096 | JSONL |
| LSASS 07 | 57724 | JSONL |
| VM completa | 15026 | JSONL |

Además, los cuatro manifiestos locales de COMISET REAL v2 apuntan a 110 ficheros presentes y declaran 1.748.255 registros antes de separar Atomic. Esta comprobación adicional es de existencia. No se ha leído aquí todo su contenido.

## Siguientes familias candidatas

| Familia | Fuente candidata | Requisito para activar la tarjeta |
|---|---|---|
| Red y correlación con Windows | Zeek de APT29 | Validar el reloj, las identidades y el enlace con eventos de equipo |
| Identidad federada y correo | GoldenSAML | Mapear identidades y eventos cloud y fijar evidencia esperada |
| Servicios web | Log4Shell | Separar formatos de registro y validar reglas por fuente |
| Linux y persistencia | Splunk auditd y cron | Normalizador y corpus de control Linux |
| Campañas heterogéneas | AttackMate, AIT | Separar eventos de alertas ya generadas. Comprobar etiquetas independientes |
| macOS | Splunk Gatekeeper | Verificar cobertura y explicar las lagunas |
| Picos de tráfico de red | Corpus de flujos de FA | Medir flujos por separado de los eventos Windows |

Revisar procedencia, licencia, disponibilidad y compatibilidad en el inventario de FA antes de incorporar cada familia. Reservar los conjuntos de evaluación de F7 hasta cerrar su protocolo. Los datos usados para diseñar la demo se identifican como exploratorios.
