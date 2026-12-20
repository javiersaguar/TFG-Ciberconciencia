/**
 * La lista de alertas agrupadas: una fila son las alertas de la misma regla en el mismo equipo, sin huecos de más de
 * una hora (`scoring/model.md`, «Lista de alertas»).
 *
 *   const fuente = useCapturas()                      // { origen, capturas, motivo }
 *   const lista = useAlertas(fuente.data?.origen, criterios, pagina)
 *
 * Sale de la API (`GET /api/alerts`). Si no está, de una copia de esas mismas filas (`npm run sincronizar-datos`), para
 * poder enseñar la lista sin servicios. `useCapturas` decide la fuente y la página dice cuál se está viendo.
 *
 * Los textos (reglas, equipos) son ENTRADA HOSTIL: se pintan siempre como texto.
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { hostCorto, parsearJsonl } from './exportaciones'
import { ApiNoDisponible, desdeApi } from './fuente'
import type { NivelRegla } from './tipos'

export type OrigenAlertas = 'api' | 'copia'
export type OrdenAlertas = 'variedad' | 'severidad'

export interface FilaAlertas {
  id: string
  captura: string
  equipo: string
  regla: string
  nivel: NivelRegla
  severidad: number
  /** Reglas distintas a menos de 30 minutos en el mismo equipo, contando más las más cercanas. Como mínimo, 1. */
  variedad: number
  /** Momento de mayor variedad (ISO, UTC). */
  pico: string
  /** Las reglas más cercanas al pico, de más a menos cercana: explican la variedad. */
  cercanas: string[]
  cercanasTotal: number
  alertas: number
  desde: string
  hasta: string
  tecnicas: string[]
  incidentes: string[]
}

export interface CapturaAlertas {
  id: string
  titulo: string
  filas: number
  alertas: number
  equipos: number
}

export interface CriteriosAlertas {
  orden: OrdenAlertas
  /** `undefined`: todas las capturas. */
  captura?: string
  nivel?: NivelRegla
}

export interface PaginaFilas {
  total: number
  filas: FilaAlertas[]
}

export const FILAS_POR_PAGINA = 50
export const NIVELES: readonly NivelRegla[] = ['critical', 'high', 'medium', 'low', 'informational']

const ORDEN_API: Record<OrdenAlertas, string> = { variedad: 'variety', severidad: 'severity' }

/* --- Validación: lo que no tiene la forma del contrato es un error, no una fila a medias ----------------------- */

type Objeto = Record<string, unknown>

const objeto = (v: unknown): Objeto => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new Error('La lista de alertas no tiene el formato esperado')
  return v as Objeto
}
function campo<T>(o: Objeto, nombre: string, valido: (v: unknown) => v is T): T {
  const v = o[nombre]
  if (!valido(v)) throw new Error(`La lista de alertas no tiene el formato esperado (${nombre})`)
  return v
}
const esTexto = (v: unknown): v is string => typeof v === 'string'
const esNumero = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const esLista = (v: unknown): v is unknown[] => Array.isArray(v)
const sonTextos = (v: unknown): v is string[] => Array.isArray(v) && v.every(esTexto)
const esFecha = (v: unknown): v is string => esTexto(v) && !Number.isNaN(Date.parse(v))
export const esNivel = (v: unknown): v is NivelRegla => NIVELES.includes(v as NivelRegla)

export function normalizarFila(v: unknown): FilaAlertas {
  const f = objeto(v)
  return {
    id: campo(f, 'row_id', esTexto),
    captura: campo(f, 'dataset_id', esTexto),
    equipo: hostCorto(campo(f, 'device_hostname', esTexto)),
    regla: campo(f, 'rule_title', esTexto),
    nivel: campo(f, 'rule_level', esNivel),
    severidad: campo(f, 'severity_id', esNumero),
    variedad: campo(f, 'variety', esNumero),
    pico: campo(f, 'peak_at', esFecha),
    cercanas: campo(f, 'nearby_rules', sonTextos),
    cercanasTotal: campo(f, 'nearby_total', esNumero),
    alertas: campo(f, 'alert_count', esNumero),
    desde: campo(f, 'first_seen', esFecha),
    hasta: campo(f, 'last_seen', esFecha),
    tecnicas: campo(f, 'technique_ids', sonTextos),
    incidentes: campo(f, 'incident_ids', sonTextos),
  }
}

function normalizarCapturas(v: unknown): CapturaAlertas[] {
  return campo({ capturas: v }, 'capturas', esLista).map((x) => {
    const c = objeto(x)
    return {
      id: campo(c, 'dataset_id', esTexto),
      titulo: campo(c, 'title', esTexto),
      filas: campo(c, 'rows', esNumero),
      alertas: campo(c, 'alerts', esNumero),
      equipos: campo(c, 'devices', esNumero),
    }
  })
}

/* --- La copia local responde lo mismo que la API ------------------------------------------------------------------ */

/** Los dos órdenes de la API (`api/datos.py`): cada uno desempata con el otro; después, lo más reciente. */
export function ordenarFilas(filas: readonly FilaAlertas[], orden: OrdenAlertas): FilaAlertas[] {
  return [...filas].sort((a, b) => {
    const variedad = b.variedad - a.variedad
    const severidad = b.severidad - a.severidad
    const principal = orden === 'variedad' ? variedad || severidad : severidad || variedad
    return principal || Date.parse(b.hasta) - Date.parse(a.hasta) || (a.id < b.id ? -1 : 1)
  })
}

export function consultarCopia(filas: readonly FilaAlertas[], { orden, captura, nivel }: CriteriosAlertas, pagina: number): PaginaFilas {
  const elegidas = filas.filter((f) => (!captura || f.captura === captura) && (!nivel || f.nivel === nivel))
  const desde = pagina * FILAS_POR_PAGINA
  return { total: elegidas.length, filas: ordenarFilas(elegidas, orden).slice(desde, desde + FILAS_POR_PAGINA) }
}

let copia: Promise<FilaAlertas[]> | undefined
/** Se lee una sola vez; un fallo no se queda guardado. */
function cargarCopia(): Promise<FilaAlertas[]> {
  copia ??= import('./datos/filas-alertas.jsonl?raw')
    .then(({ default: crudo }) => parsearJsonl(crudo, 'filas-alertas.jsonl').map(normalizarFila))
    .catch((error) => {
      copia = undefined
      throw error
    })
  return copia
}

/* --- Hooks -------------------------------------------------------------------------------------------------------- */

export interface Capturas {
  origen: OrigenAlertas
  capturas: CapturaAlertas[]
  /** Por qué se usa la copia, si se usa. */
  motivo?: string
  /** Día de la copia (`2026-12-20`), si se usa. */
  fechaCopia?: string
}

async function elegirFuente(): Promise<Capturas> {
  try {
    return { origen: 'api', capturas: normalizarCapturas(await desdeApi('/api/alerts/datasets')) }
  } catch (error) {
    if (!(error instanceof ApiNoDisponible)) throw error
    const [{ default: capturas }, { default: procedencia }] = await Promise.all([import('./datos/capturas-alertas.json'), import('./datos/procedencia.json')])
    const fichero = procedencia.ficheros.find((f) => f.copia === 'filas-alertas.jsonl')
    return { origen: 'copia', capturas: normalizarCapturas(capturas), motivo: error.message, fechaCopia: fichero?.modificado.slice(0, 10) }
  }
}

/** Las capturas con alertas y la fuente que se está usando. Volver a consultarla vuelve a probar la API. */
export function useCapturas() {
  return useQuery({ queryKey: ['alertas', 'capturas'], queryFn: elegirFuente })
}

async function pedirFilas(origen: OrigenAlertas, criterios: CriteriosAlertas, pagina: number): Promise<PaginaFilas> {
  if (origen === 'copia') return consultarCopia(await cargarCopia(), criterios, pagina)
  const r = objeto(
    await desdeApi('/api/alerts', {
      order: ORDEN_API[criterios.orden],
      dataset: criterios.captura,
      level: criterios.nivel,
      limit: FILAS_POR_PAGINA,
      offset: pagina * FILAS_POR_PAGINA,
    }),
  )
  return { total: campo(r, 'total', esNumero), filas: campo(r, 'items', esLista).map(normalizarFila) }
}

/** Una página de filas. Espera a que se sepa la fuente y deja la página anterior a la vista mientras llega la nueva. */
export function useAlertas(origen: OrigenAlertas | undefined, criterios: CriteriosAlertas, pagina: number) {
  return useQuery({
    queryKey: ['alertas', 'filas', origen, criterios, pagina],
    queryFn: () => pedirFilas(origen!, criterios, pagina),
    enabled: origen !== undefined,
    placeholderData: keepPreviousData,
  })
}
