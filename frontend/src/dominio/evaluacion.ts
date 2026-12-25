/**
 * Lo que se ha medido de Zenit. Las cifras salen de los ficheros de resultados del repositorio
 * (`api/exportar_evaluacion.py`): aquí solo se nombran, se cuentan y se ordenan.
 */
import type { NivelRegla } from './incidente'
import type { Patron } from './patrones'

/** Una cifra y su intervalo del 95 %. Sin intervalo cuando la muestra no varía lo bastante para estimarlo. */
export interface Medida {
  valor: number
  ic: readonly [number, number] | null
}

/* --- Las acciones del ejercicio, una a una ------------------------------------------------------------------- */

/** Hasta dónde llega la prueba de una acción del ejercicio, de menos a más. */
export const ETAPAS = ['omitida', 'sin_sensor', 'sin_rastro', 'indicio', 'sin_normalizar', 'registro', 'alerta', 'incidente'] as const
export type Etapa = (typeof ETAPAS)[number]

export const NOMBRE_ETAPA_ACCION: Record<Etapa, string> = {
  omitida: 'No se ejecutó',
  sin_sensor: 'Ningún registro puede verla',
  sin_rastro: 'Sin rastro en los registros',
  indicio: 'Solo indicios',
  sin_normalizar: 'Se pierde al normalizar',
  registro: 'En los registros, sin alerta',
  alerta: 'Con alerta',
  incidente: 'En un incidente',
}

export interface Accion {
  /** `4.B.1`: paso, bloque y acción del ejercicio de MITRE. */
  id: string
  dia: 1 | 2
  /** El código con el que se publicó el ejercicio, y la técnica de hoy a la que equivale. */
  tecnica: string
  familia: string | null
  equipo: string | null
  /** `02:58:20`, UTC. */
  desde: string | null
  hasta: string | null
  etapa: Etapa
  conAlerta: boolean
  mismaTecnica: boolean
  /** Los identificadores de evento de Windows o Sysmon que la demuestran. */
  eventos: readonly string[]
  criterio: readonly { campo: string; op: 'es' | 'contiene'; valor: string }[]
  /** Por qué no basta lo que hay en los registros. */
  motivo: string | null
  patron: Patron | null
  /** En qué puesto de la lista de alertas sale, por variedad. */
  puesto: number | null
}

/** El título de cada paso en el plan de emulación de APT29 de MITRE. */
const PASOS_APT29 = [
  'Entrada', 'Recogida y salida rápidas', 'Herramientas discretas', 'Evasión y exploración', 'Permanencia',
  'Robo de credenciales', 'Recogida y salida de datos', 'Movimiento lateral', 'Recogida de datos', 'La permanencia se activa',
  'Entrada', 'Refuerzo del acceso', 'Exploración del equipo', 'Más permisos', 'Permanencia',
  'Movimiento lateral', 'Recogida de datos', 'Salida de datos', 'Limpieza', 'Uso de la permanencia',
] as const

export interface PasoEjercicio {
  numero: number
  titulo: string
  dia: 1 | 2
  /** Los bloques A, B, C… del paso, con sus acciones en orden. */
  bloques: Accion[][]
}

export function porPasos(acciones: readonly Accion[]): PasoEjercicio[] {
  const pasos = new Map<number, Map<string, Accion[]>>()
  for (const a of acciones) {
    const [paso, bloque] = a.id.split('.')
    const bloques = pasos.get(Number(paso)) ?? new Map<string, Accion[]>()
    bloques.set(bloque, [...(bloques.get(bloque) ?? []), a])
    pasos.set(Number(paso), bloques)
  }
  return [...pasos].map(([numero, bloques]) => ({
    numero,
    titulo: PASOS_APT29[numero - 1],
    dia: [...bloques.values()][0][0].dia,
    bloques: [...bloques.values()],
  }))
}

/** Cuántas acciones hay en cada etapa. */
export function contarEtapas(acciones: readonly Accion[]): Record<Etapa, number> {
  const cuenta = Object.fromEntries(ETAPAS.map((e) => [e, 0])) as Record<Etapa, number>
  for (const a of acciones) cuenta[a.etapa] += 1
  return cuenta
}

export interface Eslabon {
  clave: 'ejercicio' | 'prueba' | 'guardada' | 'alerta' | 'incidente'
  titulo: string
  cuantas: number
  /** Qué ha pasado entre el eslabón anterior y este. */
  explica: string
  llega: (a: Accion) => boolean
}

const alMenos = (etapa: Etapa) => (a: Accion) => ETAPAS.indexOf(a.etapa) >= ETAPAS.indexOf(etapa)

/** De la acción al incidente: cuántas llegan a cada punto y qué pasa con las demás. */
export function cadena(acciones: readonly Accion[]): Eslabon[] {
  const c = contarEtapas(acciones)
  const eslabon = (clave: Eslabon['clave'], titulo: string, llega: Eslabon['llega'], explica: string): Eslabon => ({ clave, titulo, llega, cuantas: acciones.filter(llega).length, explica })
  const guardadas = acciones.filter(alMenos('registro')).length
  const conAlerta = acciones.filter((a) => a.conAlerta).length
  const porRegistro = acciones.filter((a) => a.etapa === 'incidente' && !a.conAlerta).length
  return [
    eslabon('ejercicio', 'Del ejercicio', alMenos('sin_sensor'), `MITRE dejó fuera otras ${c.omitida} porque no se ejecutaron siempre igual.`),
    eslabon('prueba', 'Dejan prueba', alMenos('sin_normalizar'), `De las demás, ${c.indicio} dejan solo indicios, ${c.sin_rastro} no dejan rastro y ${c.sin_sensor} no las ve ningún registro.`),
    eslabon('guardada', 'Se guardan', alMenos('registro'), `Se pierden ${c.sin_normalizar}: su tipo de registro todavía no se traduce al formato común.`),
    eslabon('alerta', 'Dan alerta', (a) => a.conAlerta, `Hay ${guardadas - conAlerta} que están guardadas, pero ninguna regla salta con ellas.`),
    eslabon('incidente', 'Forman incidente', alMenos('incidente'), `Las otras ${c.alerta} alertas quedan sueltas. ${porRegistro === 1 ? 'Una entra' : `${porRegistro} entran`} por su registro, sin alerta propia.`),
  ]
}

const EVENTO: Record<string, string> = {
  1: 'Se crea un proceso',
  2: 'Cambia la fecha de un fichero',
  3: 'Se abre una conexión',
  8: 'Un proceso crea un hilo en otro',
  10: 'Un proceso abre la memoria de otro',
  11: 'Se crea un fichero',
  12: 'Se crea o se borra una clave del registro',
  13: 'Se escribe un valor en el registro',
  19: 'Se crea un filtro de WMI',
  20: 'Se crea un consumidor de WMI',
  21: 'Se enlazan un filtro y un consumidor de WMI',
  23: 'Se borra un fichero',
  4103: 'Se ejecuta una orden de PowerShell',
  4104: 'Se carga un script de PowerShell',
  4624: 'Se inicia sesión',
  4663: 'Se accede a un fichero',
  7045: 'Se instala un servicio',
}

/** `1` → `Se crea un proceso (evento 1)`. */
export const nombreEvento = (id: string) => `${EVENTO[id] ?? 'Registro'} (evento ${id})`

/** El carácter que da la vuelta al texto (U+202E) no se ve, y en la captura viene además mal codificado. */
export const legible = (valor: string) => valor.replace(/â€®|\u202e/g, '[U+202E]')

/* --- Los incidentes ------------------------------------------------------------------------------------------ */

export interface Campanas {
  campanas: number
  correctas: number
  otroPatron: number
  ruido: number
  precision: Medida
  maliciosas: Medida
  /** Pares de captura y patrón en los que tenía que salir uno, y en cuántos ha salido bien. */
  esperados: number
  cubiertos: number
  cobertura: Medida
  alertas: number
  enCampanas: number
  reduccion: Medida
}

/* --- El resto ------------------------------------------------------------------------------------------------- */

export type OrdenIncidentes = 'severidad' | 'confianza' | 'avance' | 'zenit'
export type MetodoEnlaces = 'popularidad' | 'knn_tecnicas' | 'knn_entidades' | 'fastrp' | 'combinado'

/** Ventanas de cinco minutos: las cuatro con ataque del laboratorio, las normales y las confirmadas de cada día de APT29. */
export interface Ventanas {
  prueba: number
  referencia: number
  dia1: number
  dia2: number
}
/** Con qué se acompañan las reglas: con nada, con el detector de actividad rara o con solo contar eventos. */
export type ConReglas = 'nada' | 'anomalias' | 'volumen'

export interface ResultadoAnomalias {
  /** Letra de la estrategia (A–G) en `resultados.json`. */
  clave: string
  aucRoc: number
  aucPr: number
  positivos: number
  muestras: number
  entrenamiento: number
  variables: number
}

/** La mitad de las veces tarda menos que `p50`; 95 de cada 100, menos que `p95`; 99 de cada 100, menos que `p99`. */
export interface Percentiles {
  p50: number
  p95: number
  p99: number
}

/** Un día del ejercicio de APT29, enviado al sistema a su velocidad real. */
export interface Reproduccion {
  dia: number
  repeticiones: number
  /** La hora del primer evento (ms UTC). */
  desde: number
  /** Eventos por segundo, de media y en el minuto con más. */
  porSegundo: number
  minutoPico: number
  /** Milisegundos desde que se envía el evento hasta que su alerta se puede consultar. */
  visible: Percentiles
  /** De la repetición con más cola: segundo desde el principio y eventos sin mirar. */
  cola: readonly (readonly [number, number])[]
  /** De la misma repetición, una pareja por alerta: segundo de su evento y segundos que tardó en verse. */
  esperas: readonly (readonly [number, number])[]
}

export interface Evaluacion {
  /** El día de los resultados. */
  fecha: string
  fuentes: readonly string[]
  acciones: { pasos: readonly Accion[]; sinReglasPropias: number; alertas: number }
  tecnicas: { capturas: number; esperadas: number; vistas: number; cobertura: Medida; porTactica: readonly { tactica: string; esperadas: number; vistas: number }[]; lsass: { vistas: number; total: number } }
  campanas: {
    total: Campanas
    patrones: Record<Patron, Campanas>
    comparacion: { capturas: number; antes: Campanas; ahora: Campanas; diferencia: { precision: Medida; cobertura: Medida; reduccion: Medida } }
    contraste: { compatibles: number; otroPatron: number; dudosos: number }
    normal: { equipos: number; horas: number; alertas: number; campanas: number; porHora: Medida }
  }
  prioridad: {
    incidentes: readonly { orden: OrdenIncidentes; auc: Medida; entre10: number; valores: number }[]
    diferencia: Medida
    alertas: { severidad: number; variedad: number; p: number; escenarios: readonly { nombre: string; severidad: number; variedad: number }[] }
    /** Cuántos pasos del ejercicio de APT29 quedan a la vista en las primeras filas de alertas, con cada orden. */
    primeras: readonly { dia: number; filas: number; pasos: number; cortes: readonly { filas: number; severidad: number; variedad: number }[] }[]
  }
  /** Incidentes con ruta de ataque: con las reglas tal como se diseñaron (`antes`) y tras ajustarlas (`ahora`). */
  razonador: readonly { escenario: string; total: number; antes: number; ahora: number; conPatronEquivocado: number }[]
  /** En cuántos casos el paso siguiente del atacante estaba entre los que el razonador daba por posibles. */
  siguiente: { aciertos: number; total: number }
  modelos: {
    anomalias: { minutos: number; resultados: readonly ResultadoAnomalias[] }
    informes: Record<'diccionario' | 'zenit', { frase: number; informe: number }>
    /** Qué ventanas de tiempo marcan las reglas solas y acompañadas, sin pasar del mismo número de avisos en los datos de ajuste. */
    coste: { ventanas: Ventanas; opciones: readonly ({ nivel: NivelRegla; con: ConReglas } & Ventanas)[] }
    /** Tiempos en milisegundos, salvo `entrenar`, en segundos. */
    gasto: { anomalias: number; informe: number; frases: number; memoriaMib: number; entrenar: number; enlaces: number }
    enlaces: readonly { metodo: MetodoEnlaces; mrr: number; entre10: number; auc: number }[]
  }
  ritmo: {
    dias: readonly Reproduccion[]
    /** Lo que admite cada etapa cuando solo trabaja ella, en eventos por segundo. */
    capacidad: { normalizar: number; unDetector: number; seisDetectores: number; guardarEventos: number }
    /** Lo que tarda la API en contestar, en milisegundos. */
    consultas: readonly ({ consulta: string } & Percentiles)[]
  }
}

/** Las siete pruebas del detector de anomalías: qué cambia en cada una y para qué está. */
export const PRUEBA_ANOMALIAS: Record<string, { texto: string; papel: 'principal' | 'control' | 'ablacion' | 'contaminado' }> = {
  A: { texto: 'Todas las variables', papel: 'principal' },
  B: { texto: 'Todas las variables', papel: 'contaminado' },
  C: { texto: 'Sin las variables que definen una ventana limpia', papel: 'principal' },
  D: { texto: 'Sin las variables que definen una ventana limpia', papel: 'contaminado' },
  E: { texto: 'Solo el número de eventos', papel: 'control' },
  F: { texto: 'Solo proporciones, sin el volumen', papel: 'ablacion' },
  G: { texto: 'Solo proporciones, sin el volumen', papel: 'contaminado' },
}
export const NOMBRE_PAPEL = { principal: 'Detector', control: 'Control', ablacion: 'Detector recortado', contaminado: 'Aprende también con ataques' } as const

/** `0,65`. */
export const decimal = (v: number, cifras = 2) => v.toLocaleString('es-ES', { minimumFractionDigits: cifras, maximumFractionDigits: cifras })
/** `+0,07` o `−0,04`. */
export const conSigno = (v: number, cifras = 2) => `${v < 0 ? '−' : '+'}${decimal(Math.abs(v), cifras)}`
