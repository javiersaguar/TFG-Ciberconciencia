/**
 * La API o su copia local. Las copias se exportan con el código de la API (`python -m api.exportar_portal`) y se traen
 * con `npm run sincronizar-datos`: sirven para enseñar el portal sin servicios. El portal dice siempre cuál se ve.
 */
import { ApiNoDisponible } from './fuente'

export type OrigenDatos = 'api' | 'copia'

export interface Procedente {
  origen: OrigenDatos
  /** Por qué se usa la copia, si se usa. */
  motivo?: string
  /** Día de la copia (`2026-12-20`), si se usa. */
  fechaCopia?: string
}

/** Pide los datos a la API y, solo si no está, los lee de la copia. Un error de la petición no se tapa. */
export async function apiOCopia<T extends object>(api: () => Promise<T>, copia: () => Promise<T>, fichero: string): Promise<T & Procedente> {
  try {
    return { ...(await api()), origen: 'api' }
  } catch (error) {
    if (!(error instanceof ApiNoDisponible)) throw error
    const [datos, { default: procedencia }] = await Promise.all([copia(), import('./datos/procedencia.json')])
    const fechaCopia = procedencia.ficheros.find((f) => f.copia === fichero)?.modificado.slice(0, 10)
    return { ...datos, origen: 'copia', motivo: error.message, fechaCopia }
  }
}

/** Lee una copia una sola vez; un fallo no se queda guardado. */
export function unaVez<T>(cargar: () => Promise<T>): () => Promise<T> {
  let promesa: Promise<T> | undefined
  return () => {
    promesa ??= cargar().catch((error) => {
      promesa = undefined
      throw error
    })
    return promesa
  }
}

/** Parte un `.jsonl` en objetos; una línea inválida es un error con su número (nunca se descarta en silencio). */
export function parsearJsonl(texto: string, nombre: string): Record<string, unknown>[] {
  return texto.split('\n').flatMap((linea, i) => {
    if (linea.trim() === '') return []
    let fila: unknown
    try {
      fila = JSON.parse(linea)
    } catch {
      throw new Error(`${nombre}: la línea ${i + 1} no es JSON válido`)
    }
    if (fila === null || typeof fila !== 'object' || Array.isArray(fila)) throw new Error(`${nombre}: la línea ${i + 1} no es un objeto`)
    return [fila as Record<string, unknown>]
  })
}
