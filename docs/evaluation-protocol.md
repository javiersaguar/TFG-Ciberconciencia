# Protocolo de evaluación (F7)

Fecha: 20-12-2026. Se escribe **antes de medir lo que falta**: la capacidad, la latencia, la exhaustividad por técnica y
qué añade ML-1 a las reglas. **El resto ya estaba medido** cuando se escribió, y aquí no se presenta como nuevo.

**Estado:** pendiente de que Javier lo apruebe. No se ha ejecutado ningún experimento.

## Preguntas

| | Pregunta | Estado | Medida principal |
|---|---|---|---|
| P1 | ¿Las campañas detectadas son reales y cuántas se escapan? | Medido; falta juntarlo para v2 | Precisión por campaña y exhaustividad por captura |
| P2 | ¿Qué gana el analista con las campañas frente a las alertas sueltas? (B1) | Medido; falta juntarlo para v2 | Reducción sobre la evidencia y global |
| P3 | ¿Cuánto avisa el sistema cuando no hay ataque? | Medido | Alertas y campañas por equipo y hora |
| P4 | ¿Qué técnicas de las usadas dejan alguna alerta? | **Por medir** | Exhaustividad por técnica |
| P5 | ¿ML-1 ve algo que las reglas no ven? (B2) | **Por medir** | Ventanas marcadas con y sin ataque |
| P6 | ¿Extrae bien las técnicas de los informes? (ML-2) | Medido | F1 por frase |
| P7 | ¿Las rutas derivadas coinciden con el ataque? | Medido | Campañas explicadas en el día 2 |
| P8 | ¿ML-3 mejora a la popularidad? (B4) | Medido | MRR |
| P9 | ¿Ordena mejor que la severidad? (B3) | Medido | AUC |
| P10 | ¿Sigue el ritmo real y cuánto tarda en avisar? | **Por medir** | Eventos por segundo y latencia p50, p95 y p99 |

## Qué se sabe antes de escribir

Estas cifras están publicadas en el repositorio. F7 las reúne y **comprueba que salen otra vez**; no las mejora.

| | Resultado conocido | Fuente |
|---|---|---|
| P1 | F3 (v1): 36 campañas reales de 55, precisión 0,65. Versión actual (v2): 53 de 69, 0,77 | `detection/evaluation/f3_revision_fp.md`, `scoring/model.md` |
| P2 | v1: 0,859 sobre la evidencia y 0,122 global. Solo el 14 % de las alertas acaba en una campaña | ROADMAP, F3 |
| P3 | 15 equipos normales, 50,6 h: 0,95 alertas por equipo y hora, 0 campañas | ROADMAP, FA.3 |
| P5 | AUC de 0,995, con 28 ventanas. Solo con el volumen, 0,941 | `ml/anomaly/resultados.json` |
| P6 | Sistema en uso, en validación cruzada: F1 de 0,518 por frase y 0,700 por informe. El diccionario solo, 0,249 y 0,479. El 0,590 y el 0,713 de la memoria son del modelo anterior, en la partición de prueba | ROADMAP, F4.3 |
| P7 | Día 1 (diseño): 4 de 4. Día 2 (validación): **3 de 6** con las reglas v1. La v2 da 6 de 6, pero se ajustó viendo el día 2 | ROADMAP, F5.3 |
| P8 | MRR de 0,691 con vecinos y 0,610 con popularidad. Los modelos aprendidos **no mejoran** a los vecinos | ROADMAP, F5.4 |
| P9 | Campañas: 0,65 frente a 0,58, **sin demostrar** que mejore. Alertas: 0,92 frente a 0,61 en siete escenarios externos | `scoring/model.md`, `scoring/protocolo-ataque-normal.md` |
| P10 | Un detector ha ido a entre 78 y 182 eventos/s y seis a la vez, a unos 630. Nunca se ha medido la latencia | ROADMAP, F2.1; bitácora |

### Tres límites que salen al preparar el protocolo

1. **El 0,995 de ML-1 mide acuerdo con las reglas.** La etiqueta de esa prueba es «la ventana tiene una alerta de Sigma».
   Sirve para saber si los dos detectores coinciden, pero no para saber qué añade uno al otro. P5 necesita otra verdad.
2. **Esa otra verdad es muy pequeña.** Solo el laboratorio propio etiqueta por la hora de cada prueba y no por reglas. Sus 29
   pruebas caen en **4 ventanas de 5 minutos**. P5 será un caso de estudio y no puede demostrar nada.
3. **No hay cadena continua hasta la campaña.** Los patrones leen un flujo intermedio que publica un trabajo por lotes, y la v2
   solo existe por lotes. Hoy se puede medir la latencia **hasta la alerta**, no hasta la campaña.

## Reglas comunes

- **Qué se evalúa.** La versión actual del sistema (patrones y reglas Datalog v2). Al lado van siempre las cifras v1, que se
  fijaron antes de los ajustes. Si una v2 se ajustó viendo los datos con que se mide, se dice en la misma tabla.
- **Intervalos.** Toda proporción lleva el suyo, del 95 %. Wilson cuando cada caso es independiente, que se recomienda con
  muestras pequeñas ([Brown et al., 2001](https://doi.org/10.1214/ss/1009213286)). Si hay varios casos por captura, informe o
  equipo, remuestreo de esos grupos (10.000 muestras), porque los casos de un mismo grupo se parecen.
- **Comparaciones.** Se informa la diferencia con su intervalo. Si incluye el cero, se escribe «no se demuestra que mejore».
- **Repeticiones.** Tres como mínimo en todo lo que depende de la máquina, con la media, el mínimo y el máximo. Lo que siempre
  da lo mismo se ejecuta una vez y se comprueba con una segunda. Los modelos con azar se repiten con varias semillas.
- **Resultados malos.** Se publican igual que los buenos, con su explicación.
- **Cambios.** Lo que se cambie después de ver un resultado se anota al final, con la fecha y el motivo. No se borra nada.
- **Etiquetas.** Las 7 campañas marcadas «revision 19-12-2026» están pendientes de que las confirme Javier. Las cifras
  que dependen de ellas se dan también cambiando de lado las 3 dudosas.

## Datos

| Conjunto | Para qué | Verdad |
|---|---|---|
| 9 capturas del corpus y 95 atómicas | P1, P2, P4 | Completa: ficha de OTRF o plan de emulación |
| 6 atómicas | P1, P2 | Parcial: solo carpeta y nombre |
| APT29 día 1 | P7, P10 | Plan de emulación. Se usó para diseñar |
| APT29 día 2 | P1, P7 | Parcial. Las reglas v1 no lo habían visto |
| COMISET, 15 equipos normales | P3, P5 | Se supone normal. Nadie la ha etiquetado |
| Laboratorio propio | P5 | Hora de inicio y fin de cada prueba |
| AnnoCTR | P6 | Anotación humana |
| ATT&CK, 202 grupos y campañas | P8 | Técnicas atribuidas |
| AIT, siete escenarios | P9 | Etiquetas de los autores |

## Líneas base

| | Qué se quita | Con qué se compara | Pregunta |
|---|---|---|---|
| B1 | La correlación | Cada alerta de Sigma por separado | P2 |
| B2 | ML-1 | Solo las reglas | P5 |
| B3 | El contexto de la prioridad | Ordenar por severidad | P9 |
| B4 | El aprendizaje sobre el grafo | Ordenar las técnicas por popularidad | P8 |

**B4 cambia respecto al ROADMAP.** Allí era «razonamiento sin el modelo de grafo». ML-3 aprende qué técnicas usan juntos los
grupos de ATT&CK, no los equipos de la red, y el razonador da las mismas rutas con él o sin él. Esa comparación saldría igual
siempre. La que sí dice algo es ML-3 frente a la popularidad, y ya está hecha.

## Lo que falta por medir

### P1 y P2. Cifras de la v2

Con las etiquetas que ya existen (`verdad_datasets.csv` y `revision_campanas_v2.csv`) se calculan para la v2, por patrón y en
conjunto, las mismas cifras que se dieron para la v1:

- precisión por campaña;
- exhaustividad: capturas donde el patrón se esperaba y salió. La lista de capturas es la misma que en F3;
- reducción sobre la evidencia, `1 − campañas / alertas con campaña`, y global, `1 − (alertas sueltas + campañas) / alertas`.

La v2 se ajustó viendo las atómicas, así que su mejora ahí es optimista y se dice.

### P4. Exhaustividad por técnica

- **Datos:** las 104 capturas con verdad completa. Las alertas son las de la versión actual.
- **Acierto:** una técnica de la ficha cuenta como vista si alguna alerta de esa captura la lleva. Se compara la técnica padre,
  y antes se pasan las dos partes a ATT&CK v19.
- **Se informa:** el total, por táctica, y las técnicas con 3 capturas o más. Las demás van en una lista, sin porcentaje.
- **Lo que no se calcula:** precisión ni F1 por técnica, aunque el ROADMAP los pedía. Una alerta con una técnica que la ficha
  no menciona no es un error: en la revisión de F3, 6 de las 22 candidatas a falsas eran ataques que la ficha callaba.
- **Cuidado:** que haya alerta no significa que la causara esa técnica. La cifra es una cota superior.

### P5. Qué añade ML-1 a las reglas

Caso de estudio. La unidad es la ventana de 5 minutos de un equipo.

- **Modelo:** el mismo de F2, sin ajustar nada. Isolation Forest con 200 árboles y sin las características que ya miran los
  indicios de ataque (configuración C). Se entrena solo con los 15 equipos normales de COMISET, que no comparten nada con el
  laboratorio.
- **Eventos:** solo procesos, ficheros y red, que son los tipos que hay en los dos sitios.
- **Control:** el mismo modelo con solo el número de eventos.
- **Reglas:** una ventana está avisada si tiene una alerta de nivel medio o superior. La
  [especificación de Sigma](https://github.com/SigmaHQ/sigma-specification) dice que las de nivel bajo rara vez son un
  incidente. Se informa también con nivel alto o superior.
- **Umbral de ML-1:** se puntúa cada equipo normal con un modelo entrenado sin él. El umbral es el que deja marcar, como
  mucho, **tantas ventanas normales como marcan las reglas**. Así se comparan con el mismo ruido.
- **Ventanas con ataque:** las 4 donde cae alguna prueba. Las otras 11 de esa parte son preparación y restos, y no cuentan.
- **Ventanas sin ataque:** las 66 de la línea base menos la de las 10:50, en la que se activa la persistencia de una prueba.
- **Azar:** 10 semillas. Una ventana está marcada si lo está en más de la mitad.

Ya se sabe que las reglas no avisan de la inyección de procesos (T1055), que Defender bloqueó. Es la única ventana donde ML-1
puede añadir algo. Lo que se escribirá en la memoria queda fijado:

| Resultado | Qué se escribe |
|---|---|
| ML-1 marca esa ventana y, en la línea base, no más ventanas que las reglas | «Hay un indicio de que añade algo, en un solo caso» |
| Cualquier otro | «No se ha observado que añada nada a las reglas» |
| El control de volumen sale igual que ML-1 | Se añade: «lo mismo se consigue contando eventos» |

**Qué no puede demostrar:** que ML-1 sirva en general. Son 4 ventanas, de un equipo y con una herramienta de pruebas que abre
PowerShell en todas. Si las marca, puede ser por la herramienta y no por el ataque.

### P10. Capacidad y latencia

Todo con APT29 día 1 entero (196.081 eventos, unos 33 minutos), en el portátil del proyecto. Los *topics*, los grupos de
consumo y las tablas son propios de la prueba: los resultados oficiales no se tocan.

**A. Capacidad.** Cada etapa por separado, con su entrada ya llena: publicar, normalizar, detectar, guardar eventos, guardar
alertas y los patrones por lotes. Se mide del primer mensaje al último, sin contar la espera final. La detección, con 1 y con
6 procesos, que son las particiones que tiene.

**B. Latencia a velocidad real.** Se publica el día 1 a su ritmo original y con 6 detectores. La hora de envío se anota aparte,
sin tocar el evento. Se mide de ese envío a la alerta publicada y a la alerta consultable en ClickHouse: p50, p95 y p99.

**Criterio.** El sistema **sigue el ritmo** si la cola vuelve a cero antes de que acabe la captura. No se fija un tiempo máximo:
no hay un requisito del que sacarlo. Se publica también la cola máxima y cuánto tarda en vaciarse.

**Qué se espera.** La captura va a 96 eventos/s de media, pero su minuto más cargado llega a 614. Con un solo detector no
debería dar tiempo en ese minuto. Con seis va muy justo, así que seguramente se forme algo de cola.

**C. Recursos.** CPU y memoria de cada proceso y contenedor cada 5 segundos, durante A y B.

**D. API.** 200 peticiones a cada consulta del portal, tras 20 de calentamiento y con un solo cliente: p50, p95 y p99.

**E. Coste de los modelos.** Tiempo de entrenar ML-1 y ML-3, y de analizar un informe con ML-2. ML-2 no se vuelve a entrenar:
se usa lo ya medido, unos 5,5 minutos por entrenamiento.

**Comprobación.** Las alertas de cada repetición tienen que ser las mismas. Si no lo son, se para y se busca el motivo.

**Qué no puede demostrar:** la latencia hasta la campaña, ni el comportamiento con más equipos o en otra máquina.

## Un solo comando

`eval/run_evaluation.py` hará tres cosas, y cada una se podrá pedir por separado:

1. **Reunir** lo ya medido, volviendo a calcular lo que sea rápido. Si una cifra no coincide con la publicada, termina con
   error y dice cuál.
2. **Medir** P4, P5 y P10.
3. **Escribir** `eval/resultados/` (JSON con la fecha, el commit y la máquina), las figuras de la memoria y `docs/results.md`.

Lo que tarda horas, como entrenar ML-2 o recargar el corpus, no se repite: se lee su resultado guardado y se dice.

## Fuera del MVP

- Cargas ×10 y ×100. El diseño está en `docs/demo/evaluacion.md` y sus resultados irían aparte.
- Latencia hasta la campaña, que necesita montar antes la cadena continua.
- Log4Shell y GoldenSAML, que piden fuentes sin normalizador.
- Comparación con Wazuh (B5) y prioridad aprendida (ML-4).
- Comparación del detector con la misma regla en SQL.
- Modelos secuenciales y autoencoder para ML-1.

## Qué cambia respecto al ROADMAP

| Pedía | Se hace | Motivo |
|---|---|---|
| B4: razonar sin el modelo de grafo | ML-3 frente a la popularidad | El razonador no usa el modelo para derivar rutas |
| Precisión y F1 por técnica | Solo exhaustividad | Las fichas no listan todo lo que pasa en la captura |
| B2 como demostración del valor de ML-1 | Caso de estudio | Solo hay 4 ventanas con una verdad ajena a las reglas |
| Correlación de la puntuación con la gravedad real | AUC, reales frente a falsas | Nadie ha etiquetado la gravedad de cada campaña |
| MRR de la prioridad | Se informa, pero no cuenta | Hay una sola lista y casi todo en ella es real: siempre da 1 |

## Orden y paradas

Cada paso se propone, se aprueba y se revisa antes del siguiente.

1. **Este protocolo.** Parada: lo aprueba Javier.
2. **Reunir lo ya medido** en un comando, con P1 y P2 para la v2. Parada: las cifras publicadas salen otra vez.
3. **P4**, exhaustividad por técnica.
4. **P5**, ML-1 frente a las reglas.
5. **P10**, capacidad y latencia.
6. **`docs/results.md`, figuras y memoria.**

Si falta tiempo se recorta P10, como dice el ROADMAP. Los pasos 2, 3 y 6 no se recortan.

## Cambios después de aprobarlo

Ninguno.
