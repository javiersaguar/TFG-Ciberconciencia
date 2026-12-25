/**
 * Lo que decide quien revisa: qué incidentes ha confirmado y cuáles ha descartado.
 *
 * Se guarda solo en este navegador (`localStorage`): la API es de lectura. Un incidente descartado deja de contar para
 * saber qué tiene el atacante, así que la situación y el plan se recalculan.
 */
import { useMemo } from 'react'

import type { EstadoTriaje, Triaje } from '@/dominio/triaje'

import { crearAlmacen } from './almacen'

export const CLAVE_TRIAJE = 'tfg-triaje'
type Decisiones = Readonly<Record<string, Triaje>>

function esTriaje(v: unknown): v is Triaje {
  if (typeof v !== 'object' || v === null) return false
  const t = v as Record<string, unknown>
  return (t.estado === 'confirmado' || t.estado === 'descartado') && typeof t.cuando === 'number' && (t.nota === undefined || typeof t.nota === 'string')
}

/** Lo guardado, sin lo que no se entienda. */
export function leerDecisiones(texto: string | null): Decisiones {
  try {
    const v: unknown = JSON.parse(texto ?? '{}')
    return typeof v === 'object' && v !== null ? Object.fromEntries(Object.entries(v).filter((par): par is [string, Triaje] => esTriaje(par[1]))) : {}
  } catch {
    return {}
  }
}

const almacen = crearAlmacen(CLAVE_TRIAJE, leerDecisiones)
const { actual: actuales, guardar } = almacen

/** Sin `estado`, el incidente vuelve a estar sin revisar. */
export function decidir(id: string, estado: EstadoTriaje | undefined): void {
  const { [id]: previa, ...resto } = actuales()
  guardar(estado ? { ...resto, [id]: { ...(previa?.nota ? { nota: previa.nota } : {}), estado, cuando: Date.now() } } : resto)
}

export function anotar(id: string, nota: string): void {
  const previa = actuales()[id]
  if (previa) guardar({ ...actuales(), [id]: { estado: previa.estado, cuando: previa.cuando, ...(nota.trim() ? { nota } : {}) } })
}

export const useDecisiones = almacen.useValor

/** Los incidentes que no deben contar. */
export function useDescartados(): ReadonlySet<string> {
  const todas = useDecisiones()
  return useMemo(() => new Set(Object.entries(todas).flatMap(([id, t]) => (t.estado === 'descartado' ? [id] : []))), [todas])
}

/** Para las pruebas: olvida lo leído. */
export const { olvidar } = almacen
