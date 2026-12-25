/**
 * El ataque contado de principio a fin: los momentos importantes de todos sus incidentes, en orden y sin repetir.
 *
 *   const hitos = relato(escenario, evidencias)
 *   hitoEn(hitos, momento)   // lo último que había pasado
 */
import type { Escenario } from './escenario'
import { contar, PESO_IMPORTANTE, type Momento } from './historia'
import type { Evidencia } from './incidente'

export interface Hito extends Momento {
  /** Los incidentes que lo cuentan, por orden de aparición. */
  incidentes: string[]
  /** En un salto entre equipos, desde cuál se da. */
  origen?: string
}

/** Lo mismo contado por dos incidentes con esta diferencia de tiempo es lo mismo. */
const JUNTOS_MS = 60_000

export function relato(e: Pick<Escenario, 'incidentes'>, evidencias: ReadonlyMap<string, Evidencia>): Hito[] {
  const hitos: Hito[] = []
  const todos = e.incidentes
    .flatMap((i) => contar(evidencias.get(i.id)?.hechos ?? []).map((m) => ({ i, m })))
    .filter(({ m }) => m.peso >= PESO_IMPORTANTE)
    .sort((a, b) => a.m.desde - b.m.desde)
  for (const { i, m } of todos) {
    const igual = hitos.find((h) => h.equipo === m.equipo && h.frase === m.frase && m.desde - h.hasta <= JUNTOS_MS)
    if (igual) {
      igual.hasta = Math.max(igual.hasta, m.hasta)
      if (!igual.incidentes.includes(i.id)) igual.incidentes.push(i.id)
      continue
    }
    const [desde, hasta] = i.equipos
    hitos.push({ ...m, incidentes: [i.id], origen: i.patron === 'P2' && m.tema === 'lateral' && hasta?.nombre === m.equipo ? desde.nombre : undefined })
  }
  return hitos
}

/** El último que ya ha pasado. */
export const hitoEn = (hitos: readonly Hito[], momento: number): Hito | undefined => hitos.findLast((h) => h.desde <= momento)
