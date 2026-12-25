# Zenit v3 · Protocolo previo de regresión y reserva

25 de diciembre de 2026. Base `d1ffb03`. Este corte se guarda antes de ejecutar Sigma sobre
la reserva. La referencia se ha preparado leyendo registros originales. Hay una sola revisión
técnica y el desarrollo conoce el formato y el tipo de acciones. La separación es respecto a las
salidas del detector y al ajuste de v2. Es una autoevaluación, sin revisión ciega externa.

## Datos separados

- APT3 es regresión conocida. Se mantienen sus 23 y 45 acciones y la [línea base](f7-apt3.md).
  Se usarán sus dos capturas completas para probar el filtrado por canal, P1 y la cobertura.
- La reserva procede de [Splunk Attack Data](https://github.com/splunk/attack_data/tree/5950536c6392deaf5332da997ce41c48f4ac4e05/datasets).
  Se congelan estos [13 XML de eventos](../eval/v3/sources.json) por revisión y SHA-256. Se
  eligieron diez pruebas Windows de descubrimiento, credenciales, ejecución, persistencia y
  limpieza con Sysmon en formato común, y las tres fuentes Windows de la simulación conjunta
  [ActiveMQ / LockBit](https://github.com/splunk/attack_data/tree/5950536c6392deaf5332da997ce41c48f4ac4e05/datasets/apt_simulations/ActiveMQ_exploit_Lockbit_Ransomware).
  La muestra es intencional. No se ejecuta contenido del corpus.
- Los otros ficheros de Splunk inventariados en FA eran distintos. No hay identificadores de
  equipo comunes al reducir el nombre a minúsculas antes del primer punto en las tablas conservadas
  [events y events_dedup](../eval/resultados/v3/separation.json). Las fechas se solapan con las
  del desarrollo. No se puede descartar que los autores de reglas públicas conocieran ejercicios
  similares ni que se repitan procedimientos de Atomic Red Team. Se buscaron las cadenas
  `attack_data`, `attackrange` y `ActiveMQ_exploit_Lockbit` en los YAML Windows de Sigma sin coincidencias.
- La [lectura](../eval/v3/reference.py) conserva equipo, fecha UTC a microsegundos, canal,
  número de registro y datos estructurados. Se exige unicidad de ese conjunto de cuatro campos
  de identidad. No se unen nombres cortos y completos para correlacionar. Se admiten varias fechas
  y equipos en una misma prueba. Ningún descarte desaparece del [balance](../eval/resultados/v3/sources.json).

## Criterios de medida

Se usa el mismo código OCSF, Sigma `4faa9d9d` y el mismo conjunto de 2.093 reglas que en APT3.
No se añaden reglas por nombre de proceso ni por palabras observadas en la reserva. Cada prueba
atómica conserva su identificador de captura. Los tres canales de la simulación se evalúan juntos.
Se comparan v2 y v3 sobre entradas idénticas. Se repiten los pases y se comparan identificadores,
vínculos y conjuntos de evidencias. No se mide velocidad ni se mezclan las cifras con APT29.

1. **Cobertura.** Se congela [la relación por ordinal XML](../eval/resultados/v3/reference.csv).
   Son diez unidades de técnica y siete de actividad en la simulación. Se acepta una alerta
   si enlaza con la huella exacta de alguna de las líneas de esa unidad. Las distintas observaciones
   de la misma unidad cuentan una vez. Se valida el evento concreto, imagen y, según el caso,
   el destino o el contexto. Una creación de proceso no prueba el éxito de la acción ni intención.
   Los dos lanzamientos de la simulación se cuentan como lanzamientos, sin inferir impacto.
2. **Canales.** V3 debe impedir coincidencias de reglas de servicio en canales ajenos. Registrar
   volumen, reglas afectadas y unidades perdidas o ganadas. Objetivo de no perder unidades de la
   reserva. Cualquier pérdida se publica aunque se deba a eliminar una coincidencia improcedente.
3. **Correlación.** P1 requerirá actividad de credenciales con acceso a proceso, fichero o limpieza
   y al menos dos reglas y eventos distintos. P2 y P3 mantienen su semántica. P4 señalará
   descubrimiento combinado con dos familias, dos reglas y tres instantes distintos en diez minutos
   por equipo y captura. Solo cuentan etiquetas Sigma del inventario de descubrimiento. No se acepta
   una única regla repetida ni que una sola etiqueta múltiple justifique dos familias.
   Medir unidades con evidencia en campaña por identificador exacto. Publicar las demás sin
   adjudicarlas. No se infiere precisión ni tasa de falsos positivos de los registros sin etiqueta.
4. **Transporte.** Conservar el límite habitual del productor y reconstruir sin truncamiento un
   documento mayor que el de CALDERA. Rechazar páginas duplicadas, incompletas o alteradas.
   El control artificial se mantiene fuera de las métricas.
5. **Decisión.** Un fallo de integridad, una pérdida de cobertura o falta de evidencia sobre precisión
   impiden sustituir automáticamente la versión validada en el portal. No se retoca v3 siguiendo las
   salidas de la reserva. Una vez leída, solo servirá para regresión en iteraciones posteriores.
