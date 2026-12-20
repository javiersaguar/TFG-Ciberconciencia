/** Sesiones de prueba con la misma forma que sirve el mando (`demo/remote/catalog.py`). */
import { respaldo, type Hito, type Sesion } from '@/api/demo'

const hito = (tag: string, title: string, detail: string, hosts = '', time = '', resto: Partial<Hito> = {}): Hito => ({
  tag,
  title,
  detail,
  hosts,
  time,
  ...resto,
})

const sesion = (caseId: string | undefined, title: string, source: string, steps: Hito[], total = steps.length): Sesion => ({
  caseId,
  title,
  source,
  steps,
  total,
  run: 'A1B2C3',
  revision: 1,
  status: steps.length === total ? 'finished' : steps.length ? 'paused' : 'ready',
})

/** C01, el caso principal: los siete hitos que lleva el portal dentro. */
export const c01 = (n: number): Sesion => respaldo(n)

export const c02 = (n = 2): Sesion =>
  sesion(
    'C02',
    'Dos saltos desde UTICA',
    'APT29 día 2 · Inventario histórico v2',
    [
      hito('P2', 'Movimiento lateral', 'Confianza 70/100 · conexion lateral → ejecucion remota → credenciales', 'UTICA → NEWYORK', '07:53:42'),
      hito('P3', 'Escalada de privilegios', 'Confianza 65/100 · descubrimiento → escalada', 'UTICA', '07:56:55'),
    ].slice(0, n),
    6,
  )

export const h01 = (): Sesion =>
  sesion('H01', 'Escalada de privilegios', 'DMEVALS · D1 verificado · 75ea7901', [
    hito('Contexto', 'Pregunta del analista', '¿Qué refuerza la elevación de privilegios?'),
    c01(2).steps[1],
    hito('Etapas', 'Evidencia agrupada', 'escalada → descubrimiento → persistencia', 'SCRANTON'),
  ])

export const h05 = (): Sesion =>
  sesion('H05', 'Rutas hacia activos críticos', 'DMEVALS · D1 verificado · 75ea7901', [
    hito('Grafo', 'Lectura del grafo', 'Prioridades y rutas del motor antes de la revisión humana.'),
    hito('Ruta · evidencia', 'Documentos de usuario en NASHUA', '4 de 4 pasos respaldados por el motor antes de la revisión.'),
    hito('Ruta · corta', 'Documentos de usuario en NASHUA', '0 de 1 pasos respaldados por el motor antes de la revisión.'),
  ])

export const b01 = (n = 3, campanas = 0): Sesion =>
  sesion(
    'B01',
    'Jornada sin ataque',
    'VM propia · Histórico CEP',
    [
      hito('Contexto', 'Actividad de Windows', '7461 eventos normalizados en el equipo de prueba.', 'TFGCIBER'),
      hito('Alertas', 'Reglas Sigma', '553 alertas. ¿Cuántas llegan a formar campaña?'),
      hito('Revisión', 'Resultado de la correlación', `${campanas} campañas. Una alerta aislada no demuestra un ataque.`),
    ].slice(0, n),
    3,
  )

export const v01 = (): Sesion =>
  sesion('V01', 'LSASS · LogonPasswords', 'OTRF · Histórico SQL P1', [
    hito('Captura', 'Inicio de la ventana', 'Examinar la actividad del puesto en su laboratorio original.', 'MKT01', '09:54:13'),
    hito('P1', 'Contexto y evidencia', '134 alertas en la ventana. 2 evidencias de P1.', '', '10:00:06'),
    hito('Revisión', 'Revisión manual', 'Falso positivo. El detector agrupó actividad ajena al robo.'),
  ])

const OPCIONES = ['Aplicar la medida por su puntuación', 'Excluir el caso y registrar el motivo']
const COMENTARIOS = ['La puntuación previa no incorpora la revisión.', 'La exclusión preserva el servicio y deja trazabilidad.']

export const r02 = (n: number, elegida = 1): Sesion =>
  sesion(
    'R02',
    'Una regla ante un falso positivo',
    'DMEVALS · Ficción sin telemetría',
    [
      hito('Supuesto', 'Situación inicial', 'El detector señala acceso a credenciales. La revisión manual lo ha descartado.'),
      hito('Decisión', '¿Qué decisión tomarías?', 'Elige en el mando. Ninguna opción aplica cambios.', '', '', { options: OPCIONES }),
      hito('Debate', 'Análisis de la decisión', `${OPCIONES[elegida]}. ${COMENTARIOS[elegida]}`),
    ].slice(0, n),
    3,
  )

export const f01 = (n = 1): Sesion =>
  sesion(
    'F01',
    'Pérdida de fórmulas',
    'Helios · Ficción sin telemetría',
    [
      hito('Supuesto', 'Aviso de negocio', 'Accesos atípicos a la biblioteca de fórmulas.', 'I+D'),
      hito('Debate', 'Decisión del equipo', '¿Qué permisos revisarías sin detener al equipo investigador?', 'I+D'),
      hito('Debate', 'Cierre del ejercicio', 'Anota evidencia, coste y condición de reversión.', 'I+D'),
    ].slice(0, n),
    3,
  )

export const ciegas = (): Sesion =>
  sesion(
    undefined,
    'Caso a ciegas',
    'Resultado precalculado',
    [
      hito('Observación', 'Pista del caso', 'Ventas registra pedidos.', 'SCRANTON · NASHUA'),
      hito('Observación', 'Pista del caso', 'Revisa los equipos y la secuencia. La conclusión aparecerá al final.', 'SCRANTON → NASHUA', '03:09:23'),
    ],
    7,
  )
