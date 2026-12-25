# F7 · Reserva APT3 · Criterios previos

25 de diciembre de 2026. Ampliación del [protocolo](evaluation-protocol.md#apt3-antes-de-mirar-resultados).
Se fijan el inventario, las anotaciones, el adaptador y las huellas antes de ejecutar el detector.
Zenit se evalúa tal como está en `5e3dd18`. No se ajustan reglas, pesos, patrones ni umbrales.
La prueba consiste en leer archivos históricos. No se ejecutan procedimientos ni contenido del corpus.

## Separación

- El [inventario de formato](f7-consolidacion.md#apt3-como-posible-reserva) y la mención temprana en
  `f656cbd` son antecedentes conocidos. Se inspeccionaron los registros originales para anotar la
  evidencia sin consultar resultados de Sigma. La anotación es manual, con un único criterio técnico,
  sin doble revisión ciega. La independencia se refiere al ajuste de Zenit y a la separación temporal.
- Corte OTRF `d9d40ef`. Comprobar los SHA-256, CRC, tamaño y fin del TAR con `eval/check_apt3.py`.
  La fecha de todos los eventos normalizados debe ser anterior al primer evento del corpus de desarrollo.
  Comprobar la ausencia de APT3 en las fichas y en los listados de entrada al entrenamiento de ML-1.
  Ningún modelo de aprendizaje se ajusta ni interviene en la prueba de Sigma y CEP.
- Fijar la revisión de Sigma y revisar las referencias textuales de los YAML de Windows a APT3,
  Round 1 y los nombres de plan o captura. Si hay coincidencias detener la medición para revisar
  las reglas específicas y definir el contraste sin ellas. Enumerar los identificadores compilados.
  La ausencia de citas no demuestra que los autores de reglas públicas desconocieran el ejercicio.
- Mantener las dos capturas separadas y publicar los resultados fuera de APT29. No estimar precisión
  ni falsos positivos con los registros restantes. Los dos escenarios usan máquinas del mismo laboratorio.

## Unidad y evidencia

El [flujo de MITRE](https://github.com/mitre-attack/joystick/blob/1829d7b7284caefda0516c6d57271fa64798e284/data/procedures/APT3_Opflow.json)
contiene 136 pares distintos de subpaso y técnica, correspondientes a **104 identificadores** tras
quitar espacios externos. La unidad de cobertura es un identificador dentro de su escenario.
Se conserva el orden original y los números de fila con origen uno. Una acción con varias técnicas cuenta una vez.

- **CALDERA.** Los pasos 1–10 se contrastan con los comentarios de la
  [referencia completa anterior a la captura](https://github.com/mitre-attack/evals_caldera/blob/fd21a7aa4fdba7dfde9cf62aca0a32da471fb57e/data/adversaries/ef93dd1b-809b-4a0b-b686-fef549cabbe4.yml).
  El último commit anterior no acredita qué versión usó OTRF. Se distinguen mención directa,
  rango inclusivo según el orden de MITRE y ausencia de mención. Informar además el subconjunto
  de mención directa. Nunca se presupone que se ejecutara un intervalo completo.
- **Empire.** Los pasos 11–20 se contrastan con las columnas A, D, G e I de la primera hoja del
  [libro de OTRF](https://github.com/OTRF/Security-Datasets/blob/d9d40ef123d2c87d5d3df28c96bcab4f0faccc87/datasets/compound/windows/apt3/scope/apt3_mordor_playbook.xlsx).
  Se conserva 14.B.1 como exclusivo de la hoja. En la fila 66 se completa 19.A. como 19.A.1 por
  su posición y técnica T1105. Para concordancia solo cuentan las técnicas comunes a ambas fuentes.
- Los [registros de referencia](../eval/reserve/anchors.csv) fijan antes del cruce el escenario,
  línea, equipo, segundo UTC del exportador, canal según el tipo, imagen, padre y términos o señal
  de sistema. Se validan contra el original. En las creaciones se añade, si es único, el registro
  de Security 4688 de igual equipo, imagen y PID a ±2 s del Sysmon 1. Se rechazan ambigüedades.
  Cada línea se atribuye a un único paso. Las fechas completas se derivan de la captura.
- **Acción documentada** significa que hay evidencia directa de la operación o su intento,
  sin afirmar que tuvo éxito. Se exige validar todas las anclas de la fila. Las acciones no
  anotadas quedan como ejecución desconocida. Hay selección hacia acciones que dejan rastros
  inequívocos, especialmente procesos. Los pasos con solo acceso genérico a un proceso, carga
  de un módulo o intención dudosa quedan fuera. En 17.B.2 el nombre de destino observado difiere
  del del plan. En 16.A.1 la repetición de conexiones no basta para atribuir pruebas de claves.
  Se separan las exclusiones de plan, las ambigüedades y la falta de evidencia anotada.
- **Medida principal.** Identificadores con al menos una alerta sobre una línea anotada divididos
  por los identificadores con acción documentada. Indicar también cuántas anclas o registros se
  normalizaron y el contraste restringido a casos con evidencia normalizada. La conservación parcial
  queda marcada. Las evidencias de un mismo paso son alternativas para detectar la actividad.
- **Medidas secundarias.** Concordancia con al menos una técnica padre vigente según el resolutor
  ATT&CK del proyecto, primera posición entre filas de F6 por variedad, campañas que contienen el
  identificador de alerta o la clave de evento PowerShell. Mostrar la familia del patrón aparte.
  La pertenencia de una evidencia a una campaña no valida la interpretación de toda la campaña.
  Sin etiquetas independientes de campaña se deja su corrección sin adjudicar.

## Ejecución congelada

El adaptador aplana el contenido de Winlogbeat y conserva equipo, fecha, canal, número de registro y
tipo, sin completar valores ausentes. Se usa el reloj del normalizador de Zenit. No se filtran horas,
equipos o canales. Se contabiliza cada rechazo por motivo. Se usan el normalizador, las reglas
compiladas, el evaluador y los tres patrones Flink SQL v2 originales. Las entradas y las salidas
se procesan localmente en recursos aislados. Dos ejecuciones completas han de producir los mismos
identificadores de alerta, vínculos y resultados. Las marcas de ejecución del banco quedan fuera
del resumen determinista. La referencia se cierra con un commit independiente antes de medir.
