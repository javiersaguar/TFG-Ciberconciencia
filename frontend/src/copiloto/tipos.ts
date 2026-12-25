/**
 * De qué está hecha una respuesta del Copiloto y qué sabe cuando contesta.
 *
 * Cada respuesta se ordena en cuatro bloques: lo que se ha visto (con su hora y su cita), lo que se deduce, lo que
 * conviene vigilar y lo que se puede hacer. Una afirmación sin cita no llega a la pantalla (`nucleo.ts`).
 */
import type { Amenazas } from '@/dominio/amenazas'
import type { Contexto } from '@/dominio/preguntas'
import type { Incidente } from '@/dominio/incidente'
import type { IdCaso } from '@/estado/caso'
import type { Plan } from '@/paginas/respuesta/planes'

export interface Cita {
  /**
   * El registro citado (`alerta:…`, `hecho:…`, `conexion:3`, `incidente:…`, `paso:…`) o, si lo que se afirma es una
   * cuenta, la búsqueda que la repite (`filtro:<caso>:…`).
   */
  id: string
  etiqueta: string
  enlace?: string
}

export type Bloque = 'hechos' | 'inferencias' | 'senales' | 'recomendaciones'
export const BLOQUES: readonly Bloque[] = ['hechos', 'inferencias', 'senales', 'recomendaciones']
export const TITULO_BLOQUE: Record<Bloque, string> = {
  hechos: 'Se ha visto',
  inferencias: 'Se deduce',
  senales: 'Conviene vigilar',
  recomendaciones: 'Qué puedes hacer',
}

export type Fragmento =
  /** Una afirmación con su base. */
  | {
      tipo: 'texto'
      bloque: Bloque
      texto: string
      /** La hora del hecho, si lo es. */
      cuando?: string
      equipo?: string
      /** Más frases sobre lo mismo, con las mismas citas. */
      detalle?: string[]
      /** Un recorrido, en orden. */
      pasos?: string[]
      citas: Cita[]
    }
  /** Adónde seguir. Solo lleva a otra página del portal: el Copiloto no ejecuta nada. */
  | { tipo: 'remision'; a: string; etiqueta: string }
  | { tipo: 'aviso'; texto: string }

export type FragmentoTexto = Extract<Fragmento, { tipo: 'texto' }>

/** Un registro que se puede citar. */
export interface Evidencia {
  id: string
  tipo: 'alerta' | 'conexion' | 'hecho' | 'incidente' | 'paso'
  /** Milisegundos de la hora del evento; en la simulación, desde que empieza. */
  en: number
  hasta: number
  /** La hora, como se enseña. */
  cuando: string
  equipos: string[]
  tecnicas: string[]
  tacticas: string[]
  titulo: string
  enlace: string
  /** De 0 a 100, para contar primero lo importante. Solo la tienen los hechos y los pasos. */
  peso?: number
  /** Los incidentes de los que forma parte. */
  incidentes: string[]
}

/** Lo que estaba elegido en la página desde la que se pregunta. */
export interface SeleccionContexto {
  tipo: 'incidente' | 'nodo' | 'evento'
  id: string
  etiqueta: string
}

/** Algo que ningún patrón ha confirmado y conviene mirar (`senales.ts`). Avisa, no alerta. */
export interface Senal {
  id: string
  detector: 'impacto-previo' | 'sin-tecnica' | 'a-medias' | 'sin-registros' | 'pasos-sin-patron'
  atencion: 'alta' | 'media'
  equipo: string
  titulo: string
  porque: string
  citas: Cita[]
  vigilar: { texto: string; a: string }
  /** El umbral que la dispara, en palabras. */
  umbral: string
  /** Cuándo es razonable descartarla. */
  descartar: string
}

export interface ContextoCopiloto {
  caso: IdCaso
  nombre: string
  /** Lo que se sabe hasta el momento que se mira. */
  evidencias: readonly Evidencia[]
  /** Todo lo que existe en este caso, aunque sea posterior: una respuesta anterior sigue siendo válida. */
  ids: ReadonlySet<string>
  equipos: readonly string[]
  /** Los de todas las capturas, en el orden de la API. */
  incidentes: readonly Incidente[]
  /** Lo que se ha leído de incidentes de otras capturas, para poder explicarlos. */
  ajenas: readonly Evidencia[]
  /** Con qué razona. La simulación no tiene inventario ni incidentes: usa su propio plan. */
  razonador: Contexto
  simulacion?: { instante: number; plan: Plan }
  /** Los grupos de ATT&CK, cuando se han leído. */
  amenazas?: Amenazas
  /** El momento, como va en la URL. Sin él, el final. */
  t?: string
  /** El mismo momento, como se lee. */
  hora?: string
  senales: readonly Senal[]
  seleccion?: SeleccionContexto
}
