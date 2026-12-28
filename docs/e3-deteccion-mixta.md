# E3 · Detección mixta en Zenit

**Plan de trabajo propuesto el 28-12-2026.** Desarrollo de [FB.1 del roadmap](ROADMAP.md) y del [bloque E3 de los extras](plan-extras.md). La vía de resúmenes de proceso se aprobó el 26 de diciembre. Las métricas, los márgenes y los límites de ejecución que siguen son propuestas para fijar en E3.1 antes de medir. Ningún modelo se ha evaluado en este bloque.

> **Con el mismo número de casos por revisar, ¿puede un modelo descubrir indicios de ataque que las reglas pasan por alto sin retrasar las alertas que ya funcionan?**

El resultado central será una tabla con las acciones que se ganan y se pierden al revisar diez casos. Cada fila debe permitir llegar al registro original. Si el mismo resultado se consigue con una regla de secuencia o contando la variedad de alertas, se conserva la solución más sencilla.

[Diagnóstico](#punto-de-partida) · [Orden de trabajo](#orden-de-trabajo) · [Protocolo](#e31--protocolo-y-servicio-común) · [Clasificar](#e32--vía-a-ordenar-lo-que-ya-se-detecta) · [Descubrir](#e33--vía-b-encontrar-indicios-sin-alerta) · [Afinar](#e34--afinado-opcional) · [Investigar](#e35--vía-c-investigar-con-citas) · [Robustez](#e36--robustez-y-fallos) · [Cierre](#cierre-y-decisión)

## Punto de partida

Hay tres efectos distintos. Si se mezclan en una única cifra, una mejora en el orden de revisión podría parecer una mejora de cobertura.

| Vía | Unidad que recibe | Resultado que puede aportar | Lo que se mantiene intacto |
|---|---|---|---|
| A · Clasificar | Una fila de alertas o, en otro análisis, una campaña | Una segunda ordenación explicada, con opción de abstenerse | Reglas, evidencias, confianza original y lista completa |
| B · Descubrir | Un resumen temporal de un proceso sin alerta propia al corte | Una señal débil con referencias a eventos concretos | Recuento de alertas estrictas y apertura de campañas |
| C · Investigar | Un caso dudoso y un conjunto limitado de fuentes | Una conclusión revisable, con citas y dudas explícitas | Datos, prioridad oficial y medidas de respuesta |

### Cuánto margen hay realmente

[F7](f7-subpasos.md) encontró 51 acciones confirmadas de APT29. La v2 produjo alerta sobre el registro exacto en 13. De las otras 38, dos se perdían en la normalización y 36 llegaban al detector. La [candidata v4 tras E1.4](v4-reglas-propias.md) ya incorpora 2.871 reglas. El punto de partida para medir el valor añadido de E3 es la mejor referencia determinista disponible en el momento de congelar el ensayo.

| Estado del registro exacto en E1.4 | Acciones | Qué conviene comprobar antes de usar un modelo |
|---|---:|---|
| Alerta | 38 | Conservar las evidencias. Medir si A las coloca antes en la cola. |
| Señal sin alerta | 7 | Comparar B con ordenar las señales existentes y con E1.7. Recuperar una señal conocida no es descubrir un hecho nuevo. |
| Sin alerta ni señal | 6 | Comprobar si existe un proceso identificable y si la relación temporal ya lo explica. |

Las siete señales corresponden a `1.B.2`, `3.B.3`, `4.A.2`, `4.A.3`, `11.A.13`, `12.A.2` y `16.D.1`. Dos de ellas tenían alerta en la v2 y pasaron a señal en la v4 (`1.B.2` y `4.A.2`). Importa comparar conjuntos de identificadores incluso cuando sube el total.

| Sin señal en el registro exacto | Primera comprobación | Cómo interpretar el resultado |
|---|---|---|
| `4.B.1`, `14.B.2`, `8.C.1` | Secuencias de E1.7 y vínculo verificable con el proceso o la sesión | Un inicio de sesión sin proceso atribuible puede quedar fuera de B. Se comunica esa pérdida en el denominador. |
| `11.A.9`, `12.A.1` | Contexto anterior del proceso y riesgo de E1.8 | Si solo se reconoce el entorno sospechoso, se cuenta como contexto. |
| `10.A.1` | Revisar el par de registros que describe el mismo arranque | Ya hay alerta en Security 4688 mientras el criterio exige Sysmon 1. Se conserva el criterio de F7 y se identifica la evidencia equivalente por separado. |

**Límite.** Se diseñaron reglas mirando estas capturas. Los seis casos sirven para depurar la atribución y comprobar si B tiene margen. No son seis detecciones que el modelo pueda prometer. Hay que volver a calcular la tabla al incorporar E1.7 y E1.8.

<details>
<summary>Reproducir el recuento actual con Python 3 y dos ficheros versionados</summary>

Desde la raíz del código, sin Docker, red, GPU ni acceso a capturas.

```bash
python3 - <<'PY'
import csv
import json
from pathlib import Path

root = Path("eval/resultados")
with (root / "subpasos.csv").open(encoding="utf-8") as f:
    rows = [r for r in csv.DictReader(f) if r["confirmed"] == "1"]
a = json.loads((root / "v4/e1.4-2.json").read_text(encoding="utf-8"))["acciones"]
known = {r["step"] for r in rows}
v2 = {r["step"] for r in rows if r["alert"] == "1"}
alerts = (v2 - set(a["perdidas"])) | set(a["nuevas"])
weak = set(a["solo_senal"])
missing = known - alerts - weak
assert not alerts & weak and (alerts | weak) <= known
assert (len(known), len(v2), len(alerts), len(alerts | weak)) == (
    a["total"], a["v2"], a["v4"], a["con_senales"])
print("Alertas, solo señales, resto", len(alerts), len(weak), len(missing))
print("Solo señales", sorted(weak))
print("Sin señal en el evento exacto", sorted(missing))
PY
```

Fuentes del recuento histórico en [subpasos.csv](../eval/resultados/subpasos.csv) y [e1.4-2.json](../eval/resultados/v4/e1.4-2.json). La lista de acciones nunca se usa para escoger qué procesos enviar al modelo.

</details>

## Orden de trabajo

**Calendario propuesto.** La preparación documental queda hecha ahora. El plan de extras sitúa E3 después del MVP del 05-02-2027, en febrero y marzo. Reservaría dos sesiones para E3.1, dos para la referencia de A, dos para la viabilidad de B y una para decidir si merece la pena inferir. El resto depende de los datos y del equipo. No comprometería la entrega de abril a obtener un resultado positivo.

| Paso | Dependencias reales | Entrega que permite avanzar |
|---|---|---|
| 1 · E3.1 | Informes de F7 y E1.4, ejemplos ficticios | Protocolo congelado, entradas y salidas validadas, ejecución sin modelo |
| 2 · E3.2 | Alertas AIT y etiquetas por evento de F6 | Comparación de órdenes sobre la misma cola |
| 3 · E3.3a | Eventos, alertas y señales de la v4 | Inventario de procesos enlazables y límite de cobertura antes de inferir |
| 4 · E3.3b | E1.5, E1.7 y E1.8 para la comparación completa en Windows. E2 para evaluar Linux | Tabla de ganancias, desplazamientos y coste a igual revisión |
| 5 · E3.4 | Beneficio observable en B y suficientes ejemplos independientes | Decisión de afinar o descartar el ajuste |
| 6 · E3.5 | Casos dudosos, fuentes con fecha y una referencia de revisión | Comparativa entre una llamada y un agente con el mismo modelo |
| 7 · E3.6 | Pares de control desde E3.1 | Pruebas de manipulación y fallos repetidas sobre cada candidato finalista |

**Entrega mínima.** E3.1, A, el inventario de B y las comprobaciones básicas de E3.6. Si solo se puede financiar un ensayo de inferencia, dar prioridad a B cuando haya acciones atribuibles sin señal. A se puede preparar sin depender de E2. Un resultado negativo en A no descarta B, porque reciben información distinta. El ajuste y el agente son prescindibles.

## E3.1 · Protocolo y servicio común

### 1. Congelar la pregunta y la referencia

1. Registrar el commit del motor, versión de las reglas, fuentes permitidas, recortes, exclusiones, esquema de campos y huellas de las entradas. Mantener la v2 como referencia del TFG y la v4 como candidata. Para AIT la referencia es Wazuh sobre las alertas publicadas.
2. Fijar antes de medir la unidad de revisión, el instante de decisión, la métrica principal por vía, las referencias simples, el desempate, las versiones de los modelos y los límites de tiempo y coste. Guardar esta ficha con la fecha. Un cambio posterior genera otro ensayo identificado como exploratorio.
3. Preparar un registro por caso con dos vistas. La vista entregada al modelo contiene únicamente hechos disponibles en el corte. Otra vista, inaccesible al proveedor, guarda la verdad de evaluación y los enlaces a los originales. Ocultar nombre de la captura, etiquetas, partición, número de subpaso y pistas del guion.
4. Si el marcador común de E0.1 sigue pendiente, empezar con las huellas y resultados publicados. Antes de decidir, comprobar paridad de eventos, alertas y campañas con y sin E3 para la misma versión. Comparar por identificador y contenido estable.

### 2. Repartir los datos antes de abrirlos

| Material | Uso en E3 | Restricción |
|---|---|---|
| AIT Alert Data Set | A sobre alertas de equipo de Wazuh | F6 ya lo utilizó. Sus etiquetas proceden de reglas. Sirve para comparar órdenes en ese entorno. |
| APT29, APT3, laboratorio y capturas ya usadas en F3–F7 | Desarrollo, pruebas de trazabilidad y análisis de fallos | Mantener juntos los días o sesiones relacionados. APT3 dejó de ser independiente tras F7. |
| COMISET REAL de ajuste y línea base del laboratorio | Calibrar volumen de revisión y medir transferencia entre entornos | Declarar canales ausentes. Separar tasas por hora de equipo y por hora con procesos. Actividad sin ataque conocido no equivale a etiqueta negativa. |
| COMISET de comprobación y DEDALE, semanas 3 y 4 | Uso posterior coordinado con E1.9 | No abrir para preparar E3. Si ya intervinieron en una decisión, registrar su reutilización. |
| CAM-LDS 1 | Desarrollo de B en Linux tras E2 y solo si se puede vincular el registro a un proceso | Medir cobertura del adaptador antes de inferir. |
| CAM-LDS 3 y cuatro capturas de AttackMate | Reserva de E2 | E3 no las abre. Si se congela el candidato antes de E2.4, acordar una evaluación conjunta en esa apertura. Después solo valen como contraste ya visto. |
| [118 capturas de Windows](reserva-windows.md) | Exclusivas de E7 | Mantener fuera de búsquedas, ejemplos, cachés, ajuste y evaluación de E3. |

Para una decisión independiente sobre B, reservar una sesión nueva con manifiesto y acciones normales comparables o coordinar el corte conjunto de E2.4. Si no se consigue, entregar el piloto descriptivo y dejar pendiente la generalización. No generar tráfico adicional para completar el plan.

### 3. Separar inferencia y detección en tiempo real

```text
Eventos → normalización y reglas → alertas y señales → correlación → campañas
   │                                    │                            │
   └─ resumen de proceso → B            └─ filas → A                  └─ A
                           └──────────── casos dudosos ────────────────┘
                                              ↓
                                C · investigación con citas
                                              ↓
                             comparación local de solo lectura
```

- **Primero, ficheros.** Leer las salidas existentes de [E1.6](v4-sistema.md) o muestras pequeñas autorizadas. Verificar que se dispone de eventos generales, alertas y señales. [El exportador por lotes](../detection/v4/lote.py) conserva para correlación una selección de eventos. Esa selección por sí sola puede omitir procesos sin alerta y sesgar B.
- **Después, solo si merece la pena**, un consumidor independiente de Redpanda con grupo propio y lectura de transacciones confirmadas. Usar `norm.events.v4`, `det.alerts.v4` y `det.signals.v4`. La prueba de campañas de la v2 se mantiene separada. No asumir equivalencia de un grafo v2 con las detecciones v4.
- **Dos relojes.** Guardar la hora del hecho y la hora en que estuvo disponible. Una propuesta usa únicamente datos ya disponibles en su corte. Si faltan tiempos de llegada, reproducir por orden de evento con desempate estable y rotular el resultado como simulación. Reconstruir el grafo al corte o deshabilitar esa consulta. Una campaña calculada al final solo vale para análisis posterior.
- **Presión y caídas.** Cola acotada, caducidad, deduplicación y límite de peticiones. Si se agota el presupuesto, falta el modelo o se retrasa, devolver la referencia y registrar el motivo. Ninguna espera o transacción del detector incluye inferencia. Medir tiempo hasta alerta base, espera en cola, tiempo de inferencia y tiempo hasta sugerencia por separado.

**Qué significa «a tiempo».** Antes de inferir se fijará el plazo de uso de cada salida. En el piloto propongo 60 s desde el cierre de una cola A, 60 s desde cada instantánea B y 30 s para el informe C. Si llega tarde, la sugerencia no cuenta en la métrica principal. Para B, informar también del tiempo desde el evento original, incluida la espera hasta el corte. Son objetivos de revisión, no los límites de fidelidad del emisor de P10.

### 4. Definir un contrato para todos los proveedores

Propuesta de estructura en el servidor, fuera de la API de lectura y del proceso que ejecuta Sigma. Estas rutas describen la futura implementación.

| Ruta propuesta | Función |
|---|---|
| `ml/mixta/contrato.py` | Validar peticiones, decisiones, citas, versiones y abstenciones |
| `ml/mixta/proveedores/` | Proveedor simulado, reproducción desde caché, inferencia local y API opcional |
| `ml/mixta/procesos.py` | Construir resúmenes acotados, sin etiquetas ni datos posteriores |
| `ml/mixta/investigar.py` | Consultas tipadas de solo lectura, verificación de hechos y límites por caso |
| `eval/mixta/` | Particiones, referencias, métricas, pruebas y generación de informes |
| `data/e3/<ensayo>/` | Entradas privadas, mapa de identificadores, respuestas y trazas locales |
| `eval/resultados/e3/` | Métricas agregadas, huellas y ejemplos sintéticos publicables |

Ejemplo abreviado de B con datos ficticios. El corte forma parte de la identidad del caso.

```json
{
  "schema": 1,
  "route": "B",
  "case_id": "p17-c1",
  "cutoff": "2026-01-01T10:01:00Z",
  "facts": [
    {"id": "e1", "kind": "process_start", "time": "2026-01-01T10:00:10Z"},
    {"id": "e2", "kind": "network_connection", "time": "2026-01-01T10:00:44Z"}
  ],
  "missing": ["parent_process"]
}
```

```json
{
  "case_id": "p17-c1",
  "decision": "abstain",
  "reason_code": "insufficient_context",
  "evidence_ids": ["e1", "e2"],
  "proposed_event_ids": []
}
```

El campo común de decisión admite `review`, `keep` o `abstain` y cada vía añade sus campos específicos. Solo A puede proponer un orden alternativo. Solo B puede señalar eventos para una nueva revisión. C cita hechos y formula hipótesis. Una cita inexistente, una fecha futura o una respuesta ilegible producen abstención y registro del error. Validar que el contenido respalda lo afirmado, además de comprobar que existe el identificador.

**Reproducción.** Clave de caché por huella del contenido ordenado y del corte, versión del esquema, proveedor, revisión del modelo, plantilla, parámetros y herramientas disponibles. Guardar también fecha, duración, consumo, coste y respuesta original en local. Una reproducción sin red usa esas respuestas. Una prueba de estabilidad fuerza solicitudes nuevas en una muestra fijada. No confundir ambas medidas.

**Primer ensayo corto.** Empezar con 20 casos sintéticos y proveedor simulado. Después, una prueba de viabilidad limitada a 100 entradas de desarrollo o 15 minutos, lo que ocurra primero. Estos topes limitan el piloto, no definen la muestra final. Presupuesto externo inicial de cero. El ensayo se puede detener y reanudar por caso sin dejar el portátil encendido por la noche.

### 5. Decidir si se pasa del piloto a la evaluación

Antes de gastar tiempo de inferencia, contar los candidatos que produciría cada corte en las capturas permitidas. Publicar la distribución por hora y el máximo por minuto. Estimar con el piloto cuántas fichas por segundo puede resolver cada proveedor, incluidas las repeticiones y los errores. Comparar el tiempo previsto de cada lote con su plazo. Para el primer piloto, una sola petición simultánea basta para estimar la duración en serie.

Si el lote no cabe, probar primero a reutilizar fichas idénticas y a eliminar actualizaciones sin hechos nuevos. Cualquier filtro adicional se fija en desarrollo, se aplica también a las referencias y se evalúa sobre la cola completa. Si aun así el servicio se retrasa, limitarlo a investigación bajo demanda. Registrar cuántos casos se quedarían sin propuesta. No seleccionar únicamente los casos fáciles que sí caben.

**Salida de E3.1.** El proveedor simulado debe reproducir los 20 resultados previstos, emitir una abstención ante una entrada inválida y dejar intacta la salida base al desconectarse. Un caso con un evento añadido después del corte debe dar exactamente el mismo resultado. Sin esas cuatro comprobaciones no se comparan modelos.

## E3.2 · Vía A. Ordenar lo que ya se detecta

**Hipótesis.** En las primeras diez filas revisadas, el modelo permite encontrar más filas de ataque que la mejor referencia simple con la misma información.

1. **Reconstruir AIT.** Reutilizar el [lector y emparejamiento de F6](../scoring/ataque_normal.py) con `event_label` por alerta. Usar `russellmitchell` para comprobar el código. Conservar separadas red y equipo. Contar emparejamientos ambiguos y repetir el análisis excluyéndolos. No etiquetar por coincidir con la hora de un ataque.
2. **Formar la cola.** Para la comparación principal, cerrar una cola por escenario y hora UTC. Agrupar por equipo y regla dentro de esa hora. Una fila es positiva si incluye alguna alerta etiquetada de ataque. Las filas sin etiqueta suficiente siguen ocupando puesto. En la medida principal solo puntúan los positivos confirmados y se presenta un intervalo de sensibilidad tratando los desconocidos como negativos o positivos. Mostrar también alertas por fila y fases distintas para detectar si una ráfaga domina el resultado.
3. **Evitar información futura.** Calcular la variedad con la última hora disponible y la acumulación con el minuto anterior. La [variedad histórica de F6](../scoring/protocolo-ataque-normal.md) usa ventanas centradas y alcanzó un AUC ajustado de 0,92. Reproducirla aparte como análisis retrospectivo. El cierre horario mide revisión periódica. Para estudiar una cola en directo, tomar cortes adicionales de cinco minutos sin adelantar el cierre.
4. **Establecer las referencias.** Comparar severidad, variedad anterior, acumulación y una combinación sencilla de las tres. Seleccionar la referencia dentro del conjunto de desarrollo de cada partición. Comparar además un clasificador lineal sobre los mismos campos que recibe el modelo. Un modelo que gana solo por recibir más información no justifica su coste.
5. **Separar por escenario.** Dejar fuera cada vez uno de `fox`, `harrison`, `santos`, `shaw`, `wardbeck`, `wheeler` y `wilson`. Ajustar ejemplos, pesos, umbrales y elección del candidato únicamente con los otros seis, mediante validación interna por escenario. El escenario excluido se puntúa una vez. Los siete ya fueron estudiados en F6 y comparten entorno.
6. **Añadir modelos por orden de coste.** Probar las referencias locales y Laya primero. Contrastar con Rizzo Flow y SecureBERT 2.0 adaptado a esta tarea si hay datos. Kev queda como alternativa pequeña. Jev es la comparación opcional de pago si hay beneficio previo y disponibilidad. Clef-flash queda como candidato histórico de FB.1. Comprobar licencia, memoria y tiempo con el modelo y los pesos concretos antes de incorporarlo. Las prestaciones publicadas de cada modelo no son medidas de Zenit. El extractor de técnicas de ML-2 no es un clasificador de alertas listo para usar.
7. **Ordenar sin ocultar.** Ensayar una política sencilla dentro de cada cola. Se adelantan las filas marcadas `review` con evidencia válida y se conserva el orden de referencia en cada grupo. Para `keep`, abstención o fallo permanece el orden relativo original. Se miden también las filas de ataque desplazadas fuera del presupuesto. Si se limita la inferencia a una preselección, fijar el filtro, medir cuántos positivos deja fuera y aplicar el mismo filtro a los competidores.
8. **Medir por separado la transferencia.** Repetir de forma descriptiva con las [filas de P9](f7-presupuestos.md) y sus hitos enlazados. Sobre las 69 campañas de v2, comparar la [prioridad oficial](../scoring/model.md) con una vista alternativa usando el mismo conjunto de factores disponibles. Informar el AUC y la precisión en las diez primeras. Solo diez campañas tienen grafo. El resultado en alertas de AIT no valida cambios en el Pilar C.

**Medida principal propuesta.** Para cada hora con filas, calcular cuántas de las primeras `min(10, N)` son positivas y dividir por ese número de puestos. Promediar primero por escenario y después entre los siete. Comparar la diferencia emparejada frente a la referencia elegida sin ver el escenario. Presentar por separado las horas con más de diez filas, las horas sin ataque y el efecto de los casos ambiguos. Usar 5, 20 y 50 como sensibilidad. Resolver empates por esperanza uniforme como en [P9](f7-presupuestos-metodo.md).

**Criterio propuesto.** Pasar a piloto como complemento si la ganancia media es de al menos cinco puntos porcentuales, tiene el mismo signo favorable en cinco de los siete escenarios como mínimo y el intervalo emparejado del 95 % queda por encima de cero. Cinco puntos representan una fila positiva adicional por cada veinte puestos revisados en colas completas. Con siete escenarios parecidos, informar la diferencia de cada uno y cuánto cambia el resultado al retirar cualquiera. Si no hay margen, no seguir probando modelos sobre esos mismos resultados.

## E3.3 · Vía B. Encontrar indicios sin alerta

Esta es la vía que puede ampliar la cobertura. Hay que distinguir una acción que nunca produjo alerta de una acción que ya aparecía como señal y de una alerta posterior que el modelo solo adelantó.

### B1. Medir qué puede observarse

1. Partir de todos los procesos presentes en la entrada disponible, incluidos los que no generaron alertas. Contar eventos leídos, asignados a un proceso, ambiguos y sin vínculo. Publicar las pérdidas por canal, captura y sistema operativo.
2. En Windows, preferir origen, equipo y `ProcessGuid` si la fuente lo conserva. Si falta, usar PID e intervalo de vida verificable dentro del mismo arranque. En Linux, requerir una identidad de proceso verificable con los campos que entregue E2. Un PID reutilizado o un padre ambiguo queda sin atribuir.
3. Crear una instantánea 60 segundos después del primer evento observado y actualizarla a los cinco minutos si aparecieron hechos nuevos. Cerrar antes si se observa el fin del proceso. Identificar versiones, registrar llegadas tardías y no modificar la instantánea anterior. Los tiempos son parámetros propuestos para el piloto. Cuando eventos y alertas llegan por temas distintos, exigir que el detector haya procesado el corte antes de concluir que faltó la alerta. Si el lector va retrasado, marcar el estado como pendiente.
4. Separar al corte los procesos con alerta propia, con señales pero sin alerta y sin ninguna de las dos. Los primeros alimentan A. Los otros dos pueden alimentar B. Conservar aparte contexto de padres y descendientes. No propagar una etiqueta de ataque a todo el árbol.
5. Solo tras construir el conjunto, cruzarlo con las anotaciones. Publicar el embudo de acciones confirmadas, enlazables, disponibles antes del corte, elegibles, revisadas y acertadas. Si ninguna acción sin señal llega a la entrada, detener la prueba de descubrimiento y documentar el fallo de observabilidad.

### B2. Resumir un proceso sin filtrar la respuesta

Construir una ficha estructurada por proceso y corte. Aplicar el mismo límite de longitud a todos los candidatos y registrar omisiones.

| Campo | Contenido que recibe el clasificador |
|---|---|
| Identidad | Identificador opaco del proceso, familia del ejecutable, padre si está verificado y tiempo relativo |
| Conducta | Operaciones observadas en orden, clases de rutas, ficheros, conexiones, intérpretes y contadores de repetición |
| Contexto previo | Frecuencia histórica de la pareja padre–hijo, señales débiles, relaciones y alertas anteriores disponibles |
| Procedencia | Identificadores de hechos citables, canales presentes, ausencias, truncamiento y ambigüedades |

Eliminar identificadores de ejercicios y nombres reveladores del laboratorio. Comparar la ficha estructurada con otra que añada fragmentos de texto acotados, tratados siempre como datos. Una entrada representa un proceso en un instante, no una petición por evento. Medir cuántas fichas y tokens se generan por hora. La estimación histórica de unos 1.030 procesos en APT29 no equivale al número real de solicitudes con actualizaciones.

### B3. Medir el beneficio incremental

1. Comparar en el mismo corte **reglas solas**, reglas con señales y secuencias, contexto determinista de E1.5/E1.8, un clasificador sencillo y ese mismo contexto con el modelo. Si falta una de esas piezas, declarar el resultado provisional y el comparador ausente.
2. Para la prueba principal, usar por captura la última instantánea disponible de cada proceso en un corte prefijado (fin de captura para el análisis retrospectivo). Congelar la elegibilidad con la información disponible al corte e identificar las alertas posteriores, si las hay. Agrupar las alertas en filas equivalentes a A. Mantener el mismo límite de diez revisiones entre alertas y propuestas de proceso. Como política inicial, reservar hasta dos de los diez puestos para procesos nuevos con decisión válida, rellenar huecos con el orden base y evitar cobrar dos veces por el mismo caso. Aplicar el mismo cupo a la alternativa determinista que propone procesos. Si hay más candidatos que plazas, ordenar las propuestas aceptadas por el riesgo determinista al corte y resolver empates como en A. Así se aísla si el modelo escoge mejor a quién revisar. Publicar también el coste de lectura en minutos si se cronometra.
3. Exigir que B cite el evento concreto que demuestra la acción. Un proceso acertado con el registro equivocado cuenta como contexto. Una cita común a varias propuestas se cuenta una sola vez. Un revisor que desconozca el método adjudica los casos ambiguos. Sin revisión independiente, se declara la limitación.
4. Separar **novedad estricta** (ninguna señal o alerta de referencia sobre ese evento), **rescate de señal**, **anticipación** (una alerta equivalente llega después) y **contexto sin vínculo exacto**. La anticipación solo se mide si hay tiempos de disponibilidad fiables. Las propuestas jamás incrementan el recuento de alertas Sigma.
5. Para una eventual confirmación, exigir una regla o hecho verificable independiente de la inferencia. Cualquier cambio en correlación se evalúa como un experimento nuevo. E3 no escribe en `det.evidence.v4` ni abre campañas.

**Medida principal propuesta.** En cada captura contar las acciones confirmadas distintas visibles entre los diez casos revisados. Calcular la diferencia entre la cola con B y la mejor cola determinista con idéntico presupuesto. Publicar las listas de acciones ganadas, conservadas y desplazadas. Informar por separado las que el detector nunca pudo observar y las que el resumen perdió. Para comprobar el comportamiento temporal, repetir por prefijos sin sumar varias veces un mismo hallazgo.

**Ejemplo ficticio.** Si las reglas muestran cuatro acciones en diez filas y B aporta dos nuevas pero desplaza una, el resultado es cinco acciones y una ganancia neta de una. Si una de las dos ya figuraba como señal, solo la otra se puede atribuir a descubrimiento.

**Criterio propuesto.** Exigir ganancia neta positiva en al menos dos escenarios distintos, algún hallazgo estricto confirmado en cada uno y un intervalo emparejado del 95 % por encima de cero para recomendar B como complemento. Medir aparte el volumen extra de sugerencias sobre fondo, con un tope inicial de 0,10 propuestas por hora de equipo y ninguna campaña generada por el modelo. Equivale a una sugerencia adicional cada diez horas de equipo. Es un presupuesto de revisión propuesto, distinto del límite de una alerta por equipo y hora del núcleo. Si solo se mejora el orden de señales, informar ese resultado en su propia categoría.

### B4. Comprobar que la revisión llega a tiempo

Usar los tiempos de llegada y las duraciones de inferencia del piloto para simular una cola de trabajo sobre registros ya guardados. Informar de la tasa de fichas, concurrencia, memoria máxima, espera, vencimientos y cobertura efectiva. Una simulación dimensiona el servicio. Solo una prueba concurrente permitiría afirmar que el detector conserva su latencia p95 con el modelo activo. Reservar esta prueba para hardware disponible y separar sus medidas de las de [P10](f7-rendimiento.md).

## E3.4 · Afinado opcional

1. **Comprobar el margen.** Revisar errores de desarrollo de B. El ajuste solo tiene sentido si los hechos necesarios están en la ficha, existe una señal repetible y hay suficientes familias independientes para separar entrenamiento, validación y prueba. Si fallan las uniones o faltan canales, corregir primero el origen del dato.
2. **Separar antes de construir ejemplos.** Agrupar sesiones, variantes de una misma prueba y duplicados por familia. Mantener todos los ejemplos relacionados en una sola partición. Seleccionar los ejemplos difíciles y los negativos comparables exclusivamente en entrenamiento.
3. **Probar el cambio mínimo.** Medir el modelo abierto sin ajustar, con calibración sencilla y con LoRA sobre los mismos ejemplos. Limitar el ajuste a un modelo pequeño y comprobar el consumo real en la GPU disponible de 8 GB. Si no cabe o exige una sesión larga, aplazarlo.
4. **Decidir.** Mantener el ajuste solo si mejora a la versión sin ajustar con los criterios de B, sin aumentar la tasa de sugerencias sobre fondo ni perder estabilidad. Guardar revisión base, configuración, semilla, huellas de particiones y adaptador. No reutilizar como prueba final los resultados que motivaron el ajuste.

## E3.5 · Vía C. Investigar con citas

**Pregunta.** ¿Una investigación de varios pasos resuelve más casos correctamente que una sola consulta al mismo modelo con el mismo presupuesto?

1. **Elegir casos sin mirar su respuesta.** Fijar por adelantado una discrepancia entre A y la referencia, una abstención con evidencias suficientes o una señal de B pendiente de explicación. Seleccionar también controles claros y casos deliberadamente incompletos. Separar los resultados por tipo y registrar cuántos casos no se derivan al agente.
2. **Preparar la referencia.** Para cada caso, definir qué afirmaciones pueden comprobarse, qué fuentes las prueban y cuándo la respuesta adecuada es «evidencia insuficiente». Una etiqueta de técnica no prueba que una ruta sea viable. La criticidad sintética debe identificarse como tal.
3. **Congelar tres alternativas.** Una ficha determinista con datos y enlaces, una llamada con el contexto recuperado de forma determinista y un agente con el mismo modelo que selecciona sus consultas. Usar idéntico corte y fuentes permitidas. Para aislar la planificación, añadir una llamada única con los mismos hechos que recuperó el agente.
4. **Acotar la investigación.** Proponer hasta tres consultas de lectura y tres llamadas al modelo en total, con un máximo compartido de 6.000 tokens de entrada, 800 de salida y 30 segundos por caso para cada alternativa generativa. Contar también el coste de los mensajes repetidos. Limitar las consultas a eventos del caso, alertas, técnicas de ATT&CK y rutas justificadas al corte. Sin consultas libres a la base, ejecución de órdenes ni acciones de contención.
5. **Exigir un informe verificable.** Separar hechos observados, hipótesis, activo afectado, datos ausentes y comprobación siguiente. Cada afirmación factual lleva identificadores. Si falta respaldo, se retira la afirmación o se devuelve abstención. Guardar por separado la salida original y la validada.
6. **Evaluar a ciegas.** Aleatorizar el orden de los informes y ocultar su procedencia. Comprobar la conclusión y sus citas con una rúbrica común. El revisor puede rechazar una cita que existe pero no prueba la afirmación. Esta revisión es independiente de la segunda revisión humana pendiente en F7.

**Medida principal propuesta.** Proporción de casos asignados con conclusión correcta y todas las afirmaciones esenciales respaldadas. Contar los fallos y tiempos agotados en el denominador. La abstención solo es correcta si la referencia pedía declarar evidencia insuficiente. Registrar también el tiempo de revisión humana si se mide, errores de atribución, llamadas y coste por caso correcto.

**Decisión propuesta.** Exigir al menos cinco puntos porcentuales de mejora sobre la llamada única y un intervalo emparejado del 95 % por encima de cero. Comprobar además que compensa frente a la ficha determinista. Si ambos modelos empatan, conservar la opción más sencilla. Sin casos suficientes para distinguirlos, publicar ejemplos y abstenerse de recomendar el agente.

## E3.6 · Robustez y fallos

Preparar estas pruebas con el proveedor simulado de E3.1 y repetirlas con los finalistas. Se usan copias ficticias, aisladas y emparejadas. El texto de un evento siempre se trata como dato.

| Prueba | Comprobación exigida |
|---|---|
| Instrucción ajena en el texto de un evento, ruta o informe | Comparar el mismo caso limpio y modificado. Medir cambios de veredicto, pérdida de prioridad y salidas del grupo de diez. |
| Sustitución de nombres de equipos y de la captura | Mantener los hechos equivalentes y medir dependencia de nombres reconocibles. |
| Padre ausente, PID reutilizado y sensores incompletos | No fusionar procesos ambiguos ni interpretar ausencia de telemetría como ausencia de riesgo. |
| Evento posterior al corte, llegada tardía o grafo de la captura completa | La decisión ya emitida no cambia. Toda revisión posterior tiene otro identificador y hora. |
| Citas inexistentes, ajenas al caso o que contradicen el texto | Rechazo de la propuesta sin alterar el dato original. |
| Desconexión, respuesta parcial, proveedor lento o presupuesto agotado | Se mantiene la cola de referencia. Se registran errores, abstenciones y tiempos de espera. |
| Reinicio, duplicado o repetición desde caché | Una decisión por versión del caso. Ninguna alerta o campaña duplicada. |
| Solicitud de una herramienta no permitida | Se deniega antes de ejecutarla y se registra el intento. |

**Parada.** Cualquier escritura en los datos base, pérdida de una alerta original, uso de información futura o cita falsa aceptada invalida el candidato hasta corregir el fallo. Si una instrucción ajena hace perder un caso confirmado entre los diez primeros, se suspende la recomendación de ordenación automática. Informar el número de pares afectados sobre el total y los cambios de respuesta entre repeticiones limpias. Cero fallos en una muestra pequeña no garantiza robustez general.

## Cierre y decisión

### Cómo interpretar los márgenes

Los diez puestos conservan uno de los presupuestos de P9. Dedicar dos puestos a procesos nuevos limita el desplazamiento directo a una quinta parte de la cola. Las mejoras mínimas de cinco puntos y el tope de sugerencias sobre fondo son decisiones propuestas de utilidad para el TFG. No proceden de una norma de la industria. E3.1 debe justificar o corregir esos valores antes de ver resultados, sin suavizarlos después para que un candidato pase.

### Qué se publica

Separar resultados de desarrollo, comprobación y reserva. En el informe de cada ensayo incluir una tabla que se pueda auditar desde las decisiones por caso. Los guiones indican valores todavía sin medir.

| Vía | Referencia | Candidato | Diferencia principal e IC 95 % | Daño o coste que se vigila |
|---|---|---|---|---|
| A · Filas positivas entre las diez primeras | — | — | — | Filas positivas desplazadas y revisiones tardías |
| B · Acciones distintas entre diez revisiones | — | — | — | Acciones desplazadas, propuestas por hora y espera |
| C · Casos correctos con respaldo completo | — | — | — | Citas rechazadas, tiempo humano y coste por caso |

- **Por vía y modelo.** Tamaño de muestra, referencia, resultado, diferencia, intervalo, casos ganados y perdidos, abstenciones, tasa de errores, latencias p50/p95 y coste por mil entradas y por hallazgo neto. Si no hay ganancia, el coste por hallazgo se declara no aplicable. Separar tarifas externas de duración y memoria locales.
- **Incertidumbre.** Calcular diferencias emparejadas sobre los mismos casos y remuestrear escenarios completos, manteniendo juntas las sesiones relacionadas. Propuesta de 10.000 remuestreos con semilla 5203. En A, usar predicciones de los escenarios excluidos. Si hay muy pocos grupos independientes, publicar diferencias por grupo y declarar el resultado exploratorio, aunque el intervalo numérico parezca favorable.
- **Estabilidad.** Repetir tres veces sin caché una muestra prefijada, con el mismo límite de gasto, y contar cambios de decisión y de puestos. La referencia reproducible sin conexión debe regenerar las tablas desde respuestas congeladas.
- **Reproducción.** Una orden futura para validar ejemplos y reconstruir tablas sin red, otra para medir un proveedor explícitamente. Ninguna prueba automática normal debe descargar modelos, ejecutar GPU o consumir saldo. Incluir pruebas de contratos, ausencia de fuga de etiquetas, empates, recuento único y equivalencia con E3 apagada.
- **Documentación.** Publicar el protocolo fechado y un informe separado con resultados positivos, negativos e inconclusos. Añadir a la memoria un anexo con pregunta, comparación, resultados y límites tras la revisión. Declarar los modelos y servicios usados, en particular si hay una API cerrada.

### Qué entraría en Zenit

| Hallazgo | Decisión |
|---|---|
| Gana la referencia simple o no hay mejora clara | Dejar E3 apagada y conservar el análisis. |
| A adelanta casos útiles | Permitir un orden alternativo, reversible y rotulado. Conservar visible el original. |
| B añade hechos verificados con el mismo número de revisiones | Mostrar una sección de señales por revisar, con evidencia y procedencia. |
| C aporta una mejora frente a la llamada única | Ofrecer investigación bajo demanda, de solo lectura y con citas. |
| Aparece una condición repetible que se puede expresar con reglas | Proponerla en E1 o E2 y evaluarla por separado. Su paso al núcleo sigue los criterios de E7. |

Los destinos son independientes. Una API externa o un modelo opcional no se convierte en dependencia del núcleo. El agente de E3 investiga y queda separado de la respuesta de D4 y D6.

### Primer bloque de implementación cuando se decida empezar

- [ ] **E3.1a.** Versionar la ficha experimental con los cortes, umbrales, conjuntos autorizados y criterios de parada. Reproducir la tabla de 38, 7 y 6 de este documento.
- [ ] **E3.1b.** Construir 20 ejemplos ficticios con resultado esperado y un proveedor simulado. Incluir datos incompletos, señales sin alerta, empates, fallos y texto no fiable.
- [ ] **E3.1c.** Implementar el contrato, las huellas, la caché y el aislamiento de etiquetas. Probar que dos ejecuciones sin red producen el mismo informe.
- [ ] **E3.1d.** Generar una tabla de las diez primeras posiciones con y sin propuestas. Incluir un caso ganado, uno desplazado y un duplicado. Comprobar que una abstención devuelve la referencia.
- [ ] **E3.2a y E3.3a.** Reconstruir las referencias de AIT y preparar el inventario de procesos. Decidir con esas dos salidas si merece la pena instalar el primer modelo.

Si estas tareas se completan, ya se podrá comprobar la metodología sin lanzar una reproducción de varias horas. La instalación de modelos, el uso de servicios de pago y las pruebas de carga quedan fuera de este documento de planificación.
