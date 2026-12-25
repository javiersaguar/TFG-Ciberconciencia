/**
 * Las rutas de ataque de un incidente (Pilar B): por dónde puede llegar el adversario a cada activo y qué pasos ha
 * confirmado una detección. Son del ataque entero, así que los incidentes del mismo ataque comparten rutas.
 *
 *   const rutas = useRutas(incidente)   // { origen, rutas }; solo si el incidente tiene grafo
 *
 * Salen de `GET /api/incidents/{id}/path`. El grafo es otro servicio: puede faltar aunque el resto de la API responda,
 * y entonces se lee la copia. Los textos (equipos, usuarios) son ENTRADA HOSTIL: se pintan siempre como texto.
 */
import { useQuery } from '@tanstack/react-query'

import type { Base } from '@/dominio/escenario'
import type { Incidente } from '@/dominio/incidente'

import { campo, esLista, esLogico, esNumero, esTexto, esUnoDe, objeto, sonTextos } from './contrato'
import { apiOCopia, parsearJsonl, unaVez } from './copia'
import { desdeApi } from './fuente'

export interface PasoRuta {
  regla: string
  /** Estado que se alcanza: `exec:<equipo>:<privilegio>`, `creds:<usuario>` o `dominio`. */
  concluye: string
  detalle: string
  /** En qué se apoya. `observado` no quiere decir que haya ocurrido: eso lo dice `confirmado`. */
  base: Base
  confirmado: boolean
  /** Incidentes que lo confirman o, en el primer contacto, la dirección del adversario. */
  confirmadoPor: string[]
}

export interface RutaAtaque {
  id: string
  activo: string
  /** `evidencia`: la que tiene más pasos confirmados. `corta`: la de menos pasos. Puede ser las dos. */
  criterios: ('evidencia' | 'corta')[]
  confirmados: number
  usaSintetico: boolean
  /** Este incidente confirma algún paso. */
  confirmaEste: boolean
  pasos: PasoRuta[]
}

function normalizarRuta(v: unknown): RutaAtaque {
  const r = objeto(v)
  return {
    id: campo(r, 'path_id', esTexto),
    activo: campo(r, 'asset', esTexto),
    criterios: campo(r, 'criteria', sonTextos).filter(esUnoDe(['evidencia', 'corta'])),
    confirmados: campo(r, 'steps_confirmed', esNumero),
    usaSintetico: campo(r, 'uses_synthetic', esLogico),
    confirmaEste: campo(r, 'confirmed_by_incident', esLogico),
    pasos: campo(r, 'steps', esLista).map((x) => {
      const p = objeto(x)
      return {
        regla: campo(p, 'rule', esTexto),
        concluye: campo(p, 'conclusion', esTexto),
        detalle: campo(p, 'detail', esTexto),
        base: campo(p, 'basis', esUnoDe(['observado', 'inferido', 'sintetico'])),
        confirmado: campo(p, 'confirmed', esLogico),
        confirmadoPor: campo(p, 'confirmed_by', sonTextos),
      }
    }),
  }
}

export function normalizarRutas(v: unknown): { id: string; rutas: RutaAtaque[] } {
  const r = objeto(v)
  return { id: campo(r, 'incident_id', esTexto), rutas: campo(r, 'paths', esLista).map(normalizarRuta) }
}

const cargarCopia = unaVez(async () => {
  const { default: crudo } = await import('./datos/rutas-incidentes.jsonl?raw')
  return parsearJsonl(crudo, 'rutas-incidentes.jsonl').map(normalizarRutas)
})

async function deLaCopia(id: string): Promise<{ id: string; rutas: RutaAtaque[] }> {
  const suyas = (await cargarCopia()).find((r) => r.id === id)
  if (!suyas) throw new Error('La copia local no tiene las rutas de este incidente')
  return suyas
}

/** Las rutas de un incidente con grafo, en el orden de la API: del activo más crítico al menos. */
export function useRutas(incidente: Pick<Incidente, 'id' | 'ataque'> | undefined) {
  const id = incidente?.id
  return useQuery({
    queryKey: ['rutas', id],
    enabled: incidente !== undefined && incidente.ataque !== null,
    queryFn: () =>
      apiOCopia(async () => normalizarRutas(await desdeApi(`/api/incidents/${encodeURIComponent(id!)}/path`)), () => deLaCopia(id!), 'rutas-incidentes.jsonl'),
  })
}
