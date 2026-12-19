# Cómo mejorar el Pilar C

Fecha: 19-12-2026. **Propuesta sin decidir.** No se ha cambiado la puntuación. Las cifras propias salen de
`python -m scoring.exploracion`, que es una **exploración**: las etiquetas ya se habían visto, así que sirven para elegir
qué probar y no para publicarlas.

## Por qué los resultados son flojos

**1. La pregunta no es la buena.** Se midió si las campañas reales quedan por encima de las «falsas», pero 10 de las 15
falsas son **ataques reales leídos con el patrón equivocado** y solo 5 son ruido. Un analista tiene que mirar las 10.
Distinguirlas es tarea de los patrones, no de la prioridad.

**2. No hay actividad normal con la que comparar.** Los patrones no abren ninguna campaña en las 50,6 horas normales
de COMISET. Entre campañas, por tanto, no hay «benignas» que dejar abajo.

**3. Hay pocas falsas.** Con 15, una mejora real de 0,10 en el AUC solo se detectaría alrededor de una de cada cinco
veces (simulación). Ningún cambio en la fórmula lo arregla.

**4. El error viene de antes.** Cinco reglas de Sigma están en la evidencia de las 15 falsas:

| Regla | Falsas | Reales |
|---|---:|---:|
| Uncommon Process Access Rights For Target Image | 5 | 2 |
| Suspicious SYSTEM User Process Creation | 4 | 6 |
| HackTool - Generic Process Access | 3 | 3 |
| Dumping of Sensitive Hives Via Reg.EXE | 2 | 8 |
| Remote LSASS Process Access Through Windows Remote Management | 1 | 3 |

## Qué dice la literatura

- **[Uetz et al., 2026](https://arxiv.org/abs/2609.02465)** (prepublicación, enviada a USENIX Security): evalúan la
  priorización por riesgo sobre ocho conjuntos de alertas.
  - Ordenar por severidad da un AUC medio de 0,72. Combinar cinco señales da **0,92**, validando siempre en un conjunto
    no usado para ajustar.
  - La mejor señal es la **variedad**: cuántas reglas distintas saltan en el mismo equipo en una hora. Después, la
    acumulación en un minuto y la severidad.
  - Publican los pesos medios: variedad 0,44; acumulación 0,24; severidad 0,12; rareza 0,10; aperiodicidad 0,10.
  - Su pregunta es **ataque frente a actividad normal**, alerta a alerta.
  - En los tres conjuntos de Windows con Sigma, la variedad supera a la severidad: 0,92 frente a 0,53, 0,96 frente a 0,67
    y 0,87 frente a 0,74.
- **[HOLMES, 2019](https://arxiv.org/abs/1810.01594)**: puntúa una campaña con el producto ponderado de la gravedad de cada
  etapa, y compara con la puntuación más alta de la actividad normal.
- **[Gelman et al., 2023](https://arxiv.org/abs/2302.06648)**: aprenden de 34.279 incidentes etiquetados por analistas. Con 69,
  aprender los pesos no tiene sentido.

## Qué se ha probado ya

**Ataque frente a actividad normal, en la máquina virtual propia.** Es el mismo equipo, con 333 alertas en la ventana de
ataque y 553 en la línea base. La etiqueta es la sesión completa, no cada alerta:

| Orden | AUC |
|---|---:|
| Severidad de la regla | 0,61 |
| Acumulación en 1 min | 0,84 |
| **Variedad en 1 h** | **0,95** |
| Las tres, con los pesos publicados | 0,91 |

Es prometedor y los parámetros no se han ajustado. Pero es una sola sesión, con las pruebas muy seguidas, y 512 de las 553
alertas normales son de dos reglas. Además, etiquetar por sesión favorece a una señal que mide lo que pasa alrededor en el
tiempo.

**Lo que no funciona:**

- **Fiabilidad de cada regla según su historial.** Parecía lo mejor (AUC 0,83 sin la propia captura), pero baja a 0,68 al
  apartar la familia de herramienta y a 0,51 al apartar el mes de la captura. Reconocía capturas hermanas.
- **Las señales publicadas, aplicadas a campañas reales y falsas:** 0,53. Confirma que son dos preguntas distintas.
- **Cambiar la media por un producto o una media geométrica:** 0,65 frente a 0,68.

## Opciones

| | Qué | A favor | En contra |
|---|---|---|---|
| **A** | **Evaluar ataque frente a actividad normal**, con protocolo previo. Datos: los siete escenarios de AIT Alert Data Set que no usó el artículo (ya descargado). La máquina virtual no decide: ya se ha mirado | Es la pregunta del analista, con datos independientes y una referencia publicada | AIT es Linux con Wazuh: valida las señales, no los patrones. En el escenario publicado la severidad ya llega a 0,99: puede no quedar margen |
| **B** | **Añadir variedad y acumulación** como factores, con los parámetros publicados | Tienen fuente, se explican en una frase y existen para las 69 campañas | Cambia la fórmula (v2) y obliga a repetir carga, API y memoria |
| **C** | **Arreglar las cinco reglas** en los patrones (v3) | Ataca la causa y sube la precisión de F3 | Se ajusta con datos ya vistos: hacen falta capturas nuevas, como [Splunk Attack Data](https://github.com/splunk/attack_data) (Apache-2.0) |
| **D** | **Gravedad de referencia:** dos personas ordenan los incidentes reales sin ver la puntuación | Mide la otra mitad de priorizar y los factores de contexto | Solo hay 10 con todos los factores. Necesita a otra persona |

**Recomendación: A y después B.** C, si sobra tiempo antes de los exámenes. D, si la tutora u otra persona puede ordenar.

Descartado: aprender los pesos (ML-4) y la fiabilidad por regla.

## Pasos, uno a uno

Cada paso termina con un resultado que revisa Javier. No se empieza el siguiente sin su visto bueno.

1. **Protocolo de A:** escrito el 19-12-2026 en `scoring/protocolo-ataque-normal.md`, pendiente de revisión.
2. **Comprobar las etiquetas y el código** en el escenario que usó el artículo, reproduciendo sus cifras, y ver si la
   severidad deja margen. Si no lo deja, se para.
3. **Medir** severidad, variedad, acumulación y combinación en los siete escenarios no vistos.
4. **Decidir** si se adoptan como factores.
5. **Puntuación v2**, carga y API, solo si el paso 4 dice que sí.
6. **Memoria**, con lo que haya salido.

## Pendiente de decidir aparte: NASHUA

La campaña de robo de credenciales en NASHUA (APT29, día 1, `585dd855…`) se apoya en un `Get-Process` remoto por WinRM,
que abre LSASS al listar los procesos. El plan de emulación no tiene robo de credenciales en ese equipo. F3 marcó como
falsa la misma evidencia en otra captura (`c3787879…`). Si se aplica el mismo criterio:

- la precisión de F3 pasa de 0,67 a 0,65 (36 de 55);
- el AUC de la puntuación actual pasa de 0,68 a 0,65 (el de la severidad se queda en 0,58);
- cae el argumento de la transición bidireccional de P1, que se justificó por recuperar NASHUA;
- cambia una de las campañas con grafo del día 1.

No se ha cambiado nada.
