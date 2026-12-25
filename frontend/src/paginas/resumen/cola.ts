/** El hecho que mejor explica cada incidente de la cola. */
import { contar, masGrave, type Momento, type Tema } from '@/dominio/historia'
import type { Evidencia, Incidente } from '@/dominio/incidente'
import type { Patron } from '@/dominio/patrones'

const TEMA: Record<Patron, Tema> = { P1: 'credenciales', P2: 'lateral', P3: 'permisos' }

/**
 * El más grave de los que van con el tipo de incidente. Dos incidentes pueden compartir pruebas: el que ya se ha contado
 * más arriba no se repite.
 */
export function hechosClave(incidentes: readonly Incidente[], evidencias: ReadonlyMap<string, Evidencia>): Map<string, Momento> {
  const dichos = new Set<string>()
  const lista = new Map<string, Momento>()
  for (const i of incidentes) {
    const suyos = contar(evidencias.get(i.id)?.hechos ?? [])
    const nuevos = suyos.filter((m) => !dichos.has(`${m.frase} ${m.desde}`))
    const elegido = masGrave(nuevos.filter((m) => m.tema === TEMA[i.patron])) ?? masGrave(nuevos) ?? masGrave(suyos)
    if (!elegido) continue
    dichos.add(`${elegido.frase} ${elegido.desde}`)
    lista.set(i.id, elegido)
  }
  return lista
}
