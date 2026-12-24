# Zenit · F7 · Paso 4 · Decisiones de medición

El [protocolo del 24 de diciembre](evaluation-protocol.md) y la [referencia de P4](f7-subpasos.md)
fijan las preguntas. Estas decisiones concretan los casos ambiguos antes del ajuste de umbrales.
El corte de partida es `a078ad7`. Las tablas son históricas y se consultan en modo de lectura.

### P5 · Comparación con el mismo presupuesto de ventanas

- Una unidad por equipo y tramo UTC de cinco minutos con eventos. No se rellenan los huecos sin
  telemetría. Se usan procesos, ficheros y red (1007, 1001 y 4001) tanto para los atributos como para
  la comparación con Sigma v2. Se informa también de la señal de Sigma con todas sus fuentes.
- Se conserva el esquema C de F2, 34 columnas después de excluir las ocho circulares. El ajuste
  principal emplea todo COMISET REAL v2 sin ataque conocido. El filtro adicional de indicios de F2
  dejaría 36 ventanas de 11 equipos. Se repite como análisis de sensibilidad, aplicando el filtro
  solo al ajuste. Los 15 equipos y las 440 ventanas siguen entrando en la evaluación de calibración.
- Los ajustes de escala y del bosque excluyen por completo al equipo que se puntúa. En la prueba se
  reentrena con los 15 equipos disponibles, sin recalibrar. Cada modelo usa diez semillas, de 0 a 9,
  con 200 árboles por semilla. El control solo ve el número de eventos. Se conservan las diez
  puntuaciones y el sexto valor más alto. Se exige un mínimo de seis votos.
- Se usan dos presupuestos separados. El primero es el número de ventanas de COMISET con regla de
  nivel medio o superior, el segundo usa nivel alto o superior. Se prueban todos los cortes de Sigma
  hasta desactivarlo, y cada modelo por separado. Se cuenta la unión y se conserva la opción sin modelo.
  Si Sigma ya supera el presupuesto, ese corte queda fuera. El umbral mínimo admisible es el siguiente
  número de coma flotante por encima de la primera puntuación que desbordaría la unión. Se incluyen
  valores iguales al umbral y nunca se divide un empate. Si caben todas, se usa cero.
- Se compara cada alternativa con Sigma al nivel del presupuesto. Se publican ventanas ganadas y
  perdidas y cuántas ventanas de referencia resultan marcadas. El coste real del laboratorio debe
  ser igual o menor para poder hablar de mejora. No se elige un corte según el resultado en prueba.
- En la VM cuentan los intervalos del manifiesto, incluido el intento bloqueado. Se excluyen
  preparación, restos y las 10:50 UTC. La curva de precisión y exhaustividad se calcula solo en
  las ventanas etiquetadas de la VM. Cada día de APT29 se informa por separado. Se localizan los
  originales con evidencia directa de P4, sin consultar si generaron alerta. El resto de ventanas
  queda indeterminado. Una alerta cualquiera en una ventana positiva no demuestra por sí misma la
  detección del subpaso. Esa atribución pertenece a P4.

### P9 · Comparación con el mismo número de filas

- Se usan las 67 y 74 filas de F6.3, una cola por día. Se valida la identidad de las filas y de
  sus alertas con las huellas de P4. Un hito es un subpaso confirmado y con alerta enlazada al
  registro exacto. Los eventos directos sin alerta no están en esta cola.
- Orden descendente por una sola variable, variedad o severidad. Para K de 5, 10, 20 y 50 se calcula
  la esperanza uniforme sobre las filas empatadas en el corte. Si quedan k puestos para n filas y
  m de ellas incluyen un hito aún no visto, su probabilidad es 1 − C(n−m,k)/C(n,k). Para totales
  aditivos, cada fila empatada aporta k/n de sus alertas y de su indicador de ausencia de hito.
- Un hito repetido se cuenta una sola vez. Una fila puede explicar varios hitos. La ausencia de
  vínculo tampoco acredita una falsa alarma. Es una lectura retrospectiva con dos escenarios, sin
  inferencia de anticipación ni de superioridad general. Se conservan aparte las métricas históricas
  de campañas y de AIT.
