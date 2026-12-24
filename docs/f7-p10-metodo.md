# Zenit · F7 · P10 · Condiciones fijadas antes de medir

El [protocolo de evaluación](evaluation-protocol.md#p10--capacidad-y-latencia) fija los dos días de
APT29, tres repeticiones por prueba, las etapas y las métricas. Se usa el equipo local con WSL y
el código de partida `fdd2aa1`. No se cambia el detector ni se ejecutan acciones de las capturas.
El trabajo consiste en reproducir telemetría histórica y medir su procesamiento defensivo.

## Ritmo y criterios acordados

- Ordenar por tiempo de evento UTC del normalizador y, en empate, por número de línea original.
  Los retrocesos se registran antes de ordenar. No se eliminan pausas. El productor mantiene el
  ordinal original en la cabecera y deja el cuerpo intacto. Los instantes reales se guardan aparte.
- Para cada registro, objetivo = instante monotónico de inicio + diferencia respecto al primer
  tiempo UTC del día. Medir el retraso real en la llamada al productor. **p99 ≤ 250 ms y máximo ≤ 1 s**.
  Diagnosticar por separado la desviación del emisor y la acumulación de la cadena.
- Tomar muestras cada 5 s del extremo publicado y de la posición procesada de cada partición.
  Una partición incumple si crece en tres intervalos consecutivos de un minuto sin vaciarse en
  ninguna muestra intermedia. Evaluar ventanas deslizantes de 36 intervalos de cinco segundos,
  comparando los extremos de cada minuto. El muestreo no permite detectar vaciados entre muestras.
  Comprobar además la cola al último envío y el drenaje hasta procesar y guardar todas las salidas.
- Exigir conteos, continuidad de desplazamientos, motivos de descarte, huellas de las alertas
  frente a la v2 histórica y ausencia de pérdidas o duplicados sin explicar. Si falla la identidad
  de las alertas, detener el lote y diagnosticarlo antes de seguir.
- Informar por día y repetición. Cumplir el criterio exige respetar el emisor y el límite de
  crecimiento en todas las particiones, terminar sin cola y pasar las comprobaciones de integridad.
  Las pruebas fallidas se conservan. No se recorta una repetición lenta.

## Separación de medidas

- B usa una reproducción por vez en tiempo real, con seis lectores fijos. Cada día tiene su
  propio entorno temporal. Inicio de latencia en la llamada de envío y fin en la primera lectura
  de la alerta publicada por un consumidor de observación o en la primera consulta positiva a
  ClickHouse tras insertar el lote. Son cotas superiores que incluyen el coste de observar.
- Para cada subpaso de P4 con acción confirmada se toma el envío de su primer registro de evidencia.
  Se busca la primera alerta válida entre las de todos sus registros. Conservar los que no generan
  alerta. El inicio de la acción observable puede ser posterior al inicio real de la técnica.
- A usa el primer día completo. Se mide cada etapa con su entrada cerrada, sin el tiempo de carga
  de reglas ni la espera de salida por inactividad. Medir aparte los trabajos por lotes de Flink
  y distinguir el tiempo de arranque del cliente cuando esté incluido en el tiempo de pared.
- C registra CPU y memoria de los procesos y contenedores del ensayo cada cinco segundos y en
  los límites de las etapas. D y E se ejecutan aparte del circuito de medida de A y B.
- D usa un cliente local, 20 llamadas de calentamiento por consulta y 200 medidas por repetición.
  E mide ajuste de ML-1 y ML-3 e inferencia de ML-2. El tiempo de entrenamiento de ML-2 es histórico.
  Para tiempos se publican las repeticiones y su media, desviación típica muestral y extremos.
