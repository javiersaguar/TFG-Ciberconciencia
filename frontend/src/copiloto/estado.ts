/**
 * Lo que el marco del portal sabe del Copiloto: si el panel está abierto, su ancho, de qué caso se habla, la pregunta
 * que otra página deja escrita y cuántas señales hay por mirar. Es ligero a propósito, porque lo carga la portada: el
 * panel y su lógica se descargan al abrirlo.
 *
 * El caso es el de la página. Si se elige otro en el panel, vale hasta que la página cambie el suyo.
 */
import { createContext, useContext, type RefObject } from 'react'

import type { IdCaso } from '@/estado/caso'

import type { SeleccionContexto } from './tipos'

export const CASOS_COPILOTO = ['dia2', 'dia1', 'helios'] as const satisfies readonly IdCaso[]

/** Ancho del panel: mínimo en píxeles y máximo como fracción de la ventana. */
export const ANCHO_PANEL = { minimo: 360, inicial: 400, fraccionMaxima: 0.45 } as const
/**
 * El panel EMPUJA el contenido solo si le deja al menos este ancho; si no, se superpone. Las tablas y los paneles de
 * detalle están pensados para él: por debajo se cortarían.
 */
export const CONTENIDO_MINIMO_EMPUJE = 1000

/** ¿Empuja el panel el contenido? Ancho de la ventana, del menú y del propio panel, en px. */
export const empujaContenido = (anchoVentana: number, anchoBarraLateral: number, anchoPanel: number) =>
  anchoVentana - anchoBarraLateral - anchoPanel >= CONTENIDO_MINIMO_EMPUJE

export const CLAVE_ABIERTO = 'tfg-copiloto-abierto'
export const CLAVE_ANCHO = 'tfg-copiloto-ancho'

export interface PeticionCopiloto {
  /** Para distinguir dos peticiones iguales seguidas. */
  id: number
  pregunta: string
  /** Si hay que enviarla al llegar o solo dejarla escrita. */
  enviar: boolean
  seleccion?: SeleccionContexto
}

export interface ValorCopiloto {
  abierto: boolean
  ancho: number
  caso: IdCaso
  fijarCaso: (caso: IdCaso) => void
  peticion: PeticionCopiloto | null
  /** Señales sin descartar del caso. */
  avisos: number
  /** Señales descartadas, por caso. Se recuerdan hasta que se cierra la pestaña. */
  descartadas: Readonly<Partial<Record<IdCaso, readonly string[]>>>
  descartar: (caso: IdCaso, id: string) => void
  /** El botón de la barra superior: el foco vuelve a él al cerrar. */
  refBoton: RefObject<HTMLButtonElement | null>
  /** Con una pregunta, la envía al abrirse; con `enviar: false` solo la deja escrita. */
  abrir: (opciones?: { pregunta?: string; seleccion?: SeleccionContexto; caso?: IdCaso; enviar?: boolean }) => void
  cerrar: () => void
  alternar: () => void
  fijarAncho: (px: number) => void
  /** Su pregunta ya está en la conversación: no hay que volver a mandarla. Lo elegido se conserva. */
  atenderPeticion: (id: number) => void
  limpiarPeticion: () => void
  fijarAvisos: (caso: IdCaso, n: number) => void
}

export const ContextoEstadoCopiloto = createContext<ValorCopiloto | null>(null)

export const claveDescartadas = (caso: IdCaso) => `tfg:copiloto:descartadas:${caso}`

export const leerDescartadas = (caso: IdCaso): string[] => {
  try {
    const v: unknown = JSON.parse(globalThis.sessionStorage?.getItem(claveDescartadas(caso)) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 100) : []
  } catch {
    return []
  }
}

export const leer = (clave: string): string | null => {
  try {
    return globalThis.localStorage?.getItem(clave) ?? null
  } catch {
    return null
  }
}
export const guardar = (clave: string, valor: string) => {
  try {
    globalThis.localStorage?.setItem(clave, valor)
  } catch {
    // Sin almacenamiento, el estado sigue en memoria.
  }
}

export const acotarAncho = (px: number, anchoVentana = globalThis.innerWidth || 1440) =>
  Math.round(Math.min(Math.max(ANCHO_PANEL.minimo, px), Math.max(ANCHO_PANEL.minimo, anchoVentana * ANCHO_PANEL.fraccionMaxima)))

export function useCopiloto(): ValorCopiloto {
  const valor = useContext(ContextoEstadoCopiloto)
  if (!valor) throw new Error('useCopiloto necesita <ProveedorEstadoCopiloto> (está en el marco del portal).')
  return valor
}
