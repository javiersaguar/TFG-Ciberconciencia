/**
 * Un incidente y las pruebas en las que se apoya. Las horas son milisegundos (UTC de los eventos).
 *
 * Los textos (equipos, usuarios, líneas de comandos, títulos de reglas) son ENTRADA HOSTIL: se pintan siempre como texto.
 */
import type { Patron } from './patrones'

/** Niveles de una regla Sigma, de más a menos grave. */
export const NIVELES = ['critical', 'high', 'medium', 'low', 'informational'] as const
export type NivelRegla = (typeof NIVELES)[number]

export const NOMBRE_NIVEL: Record<NivelRegla, string> = {
  critical: 'Crítica',
  high: 'Alta',
  medium: 'Media',
  low: 'Baja',
  informational: 'Informativa',
}

export interface Incidente {
  id: string
  patron: Patron
  captura: string
  /** Nombres cortos; en el movimiento lateral, origen y destino. */
  equipos: string[]
  /** De 0 a 1, calculada por la API. Solo se compara entre incidentes con la misma cobertura. */
  puntuacion: number
  /** De 1 a 5, como la define OCSF: 4 es alta y 5, crítica. */
  severidad: number
  /** El ataque completo al que pertenece; `null` si su captura no tiene grafo. */
  ataque: string | null
  /** Parte de la puntuación que tiene dato (0–1). */
  cobertura: number
  /** Puesto entre los de la misma cobertura; los empates lo comparten. */
  puesto: number
  desde: number
  hasta: number
  tecnicas: string[]
  /** Fases que ha reconocido la correlación (`acceso_lsass`, `ejecucion_remota`…). */
  etapas: string[]
  /** Alertas y eventos en los que se apoya. */
  pruebas: number
}

/** Las fases que reconoce la correlación, con palabras. */
export const NOMBRE_ETAPA: Record<string, string> = {
  ejecucion_herramienta: 'herramienta de robo de contraseñas',
  acceso_lsass: 'lectura de la memoria de contraseñas',
  volcado_a_disco: 'copia de contraseñas a disco',
  limpieza: 'borrado de rastros',
  credenciales: 'uso de credenciales',
  conexion_lateral: 'conexión entre equipos',
  ejecucion_remota: 'ejecución remota',
  servicio: 'servicio remoto',
  descubrimiento: 'exploración',
  escalada: 'más permisos',
  persistencia: 'permanencia',
}

/** Lo que mide cada factor de la prioridad. */
export const NOMBRE_FACTOR: Record<string, string> = {
  confidence: 'Confianza de la detección',
  tactic_progress: 'Avance del ataque',
  asset_criticality: 'Importancia del equipo',
  path_proximity: 'Cercanía a lo más crítico',
  exploitability: 'Vulnerabilidades a su alcance',
  cti_match: 'Coincidencia con amenazas conocidas',
  anomaly: 'Comportamiento anómalo',
}

export interface Factor {
  nombre: string
  valor: number
  /** Peso ya repartido entre los factores con dato. */
  peso: number
  aporta: number
  origen: 'observado' | 'derivado' | 'sintetico'
  evidencia: string
}

export interface DetalleIncidente extends Incidente {
  factores: Factor[]
  /** Los factores sin dato no cuentan, y nunca valen cero. */
  sinDato: { nombre: string; motivo: string }[]
  /** Lo ocurrido en un párrafo, escrito con plantillas a partir de la evidencia. */
  resumen: string
}

/** El nivel de una severidad de OCSF, para enseñarla con los mismos colores que las reglas. */
export const nivelDeSeveridad = (severidad: number): NivelRegla => NIVELES[Math.min(4, Math.max(0, 5 - severidad))]

/** Qué registra cada hecho, con el nombre que da la API y el que usa el portal. */
export const ACCIONES = {
  process_started: 'proceso',
  process_opened: 'acceso',
  module_loaded: 'biblioteca',
  registry_changed: 'registro',
  file_written: 'fichero',
  script_run: 'script',
  connection: 'conexion',
  other: 'otro',
} as const
export type Accion = (typeof ACCIONES)[keyof typeof ACCIONES]

/** Algo que ocurrió en un equipo y que el incidente usa como prueba. */
export interface Hecho {
  id: string
  /** `evento`: lo usa la correlación sin que haya saltado ninguna regla. */
  tipo: 'alerta' | 'evento'
  hora: number
  equipo: string
  accion: Accion
  usuario: string | null
  /** El programa que actúa; si se ha iniciado un proceso, ese proceso. */
  proceso: string | null
  /** Nombre con el que se compiló el programa, si no coincide con el del fichero. */
  nombreOriginal: string | null
  padre: string | null
  /** Línea de comandos o texto del script. */
  orden: string | null
  /** Sobre qué se actúa: proceso, fichero, clave del registro o biblioteca. */
  sobre: string | null
  detalle: string | null
  /** De qué registro de Windows sale: canal y número de evento. */
  fuente: string
  /** Reglas que saltaron, de más a menos graves. */
  reglas: string[]
}

export interface Regla {
  id: string
  titulo: string
  nivel: NivelRegla
  descripcion: string
  /** Los que declara su autor; vacío si no declara ninguno. */
  falsosPositivos: string[]
  autor: string
  tecnicas: string[]
  /** Veces que ha saltado en todas las capturas. */
  alertas: number
  /** Capturas distintas en las que ha saltado. */
  capturas: number
}

export interface Evidencia {
  incidente: string
  hechos: Hecho[]
  reglas: Regla[]
  /** Pruebas que la correlación cita y de las que no se guardó el detalle. */
  sinDetalle: number
}
