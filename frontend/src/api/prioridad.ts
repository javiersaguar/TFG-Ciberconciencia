/**
 * Los incidentes con su prioridad (Pilar C, `scoring/model.md`): una campaña detectada es un incidente.
 *
 *   const lista = useIncidentesPriorizados()          // { origen, incidentes, motivo }, en el orden de la API
 *   const uno = useDesglose(lista.data?.origen, id)   // factores, datos que faltan y resumen
 *
 * La puntuación solo se compara entre incidentes con la misma cobertura. Sale de la API (`GET /api/incidents`) y, si no
 * está, de una copia. `useIncidentes` (`incidentes.ts`) es otra cosa: las 12 campañas de la detección de octubre, con
 * detalles que la API no da, y las siguen usando las demás pantallas.
 *
 * Los textos (equipos, evidencias) son ENTRADA HOSTIL: se pintan siempre como texto.
 */
import { useQuery } from '@tanstack/react-query'

import { campo, esFecha, esLista, esNumero, esTexto, esTextoONulo, esUnoDe, objeto, sonTextos } from './contrato'
import { apiOCopia, unaVez, type OrigenDatos } from './copia'
import { hostCorto, parsearJsonl } from './exportaciones'
import { desdeApi } from './fuente'

export const PATRONES = ['P1', 'P2', 'P3'] as const
export type Patron = (typeof PATRONES)[number]
export type OrigenFactor = 'observado' | 'derivado' | 'sintetico'

export interface IncidentePriorizado {
  id: string
  patron: Patron
  captura: string
  /** Nombres cortos; en P2, origen y destino. */
  equipos: string[]
  puntuacion: number
  /** Parte del peso total que tiene dato (0–1). */
  cobertura: number
  /** Puesto entre los de la misma cobertura; los empates lo comparten. */
  puesto: number
  /** Incidentes del mismo ataque; `null` si la captura no tiene grafo. */
  ataque: string | null
  desde: string
  hasta: string
  severidad: number
  tecnicas: string[]
  evidencias: number
}

export interface FactorPrioridad {
  nombre: string
  valor: number
  /** Peso ya repartido entre los factores con dato. */
  peso: number
  aporta: number
  origen: OrigenFactor
  evidencia: string
}

export interface Desglose extends IncidentePriorizado {
  factores: FactorPrioridad[]
  sinDato: { nombre: string; motivo: string }[]
  resumen: string
}

export function normalizarIncidente(v: unknown): IncidentePriorizado {
  const i = objeto(v)
  return {
    id: campo(i, 'incident_id', esTexto),
    patron: campo(i, 'pattern_id', esUnoDe(PATRONES)),
    captura: campo(i, 'dataset_id', esTexto),
    equipos: campo(i, 'devices', sonTextos).map(hostCorto),
    puntuacion: campo(i, 'score', esNumero),
    cobertura: campo(i, 'coverage', esNumero),
    puesto: campo(i, 'rank', esNumero),
    ataque: campo(i, 'attack_group', esTextoONulo),
    desde: campo(i, 'first_seen', esFecha),
    hasta: campo(i, 'last_seen', esFecha),
    severidad: campo(i, 'severity_id', esNumero),
    tecnicas: campo(i, 'technique_ids', sonTextos),
    evidencias: campo(i, 'evidence_count', esNumero),
  }
}

export function normalizarDesglose(v: unknown): Desglose {
  const i = objeto(v)
  const motivos = objeto(i.missing_reasons)
  return {
    ...normalizarIncidente(i),
    factores: campo(i, 'factors', esLista).map((x) => {
      const f = objeto(x)
      return {
        nombre: campo(f, 'name', esTexto),
        valor: campo(f, 'value', esNumero),
        peso: campo(f, 'weight', esNumero),
        aporta: campo(f, 'contribution', esNumero),
        origen: campo(f, 'origin', esUnoDe(['observado', 'derivado', 'sintetico'])),
        evidencia: campo(f, 'evidence', esTexto),
      }
    }),
    sinDato: campo(i, 'missing', sonTextos).map((nombre) => ({ nombre, motivo: campo(motivos, nombre, esTexto) })),
    resumen: campo(i, 'narrative', esTexto),
  }
}

/** La copia lleva el desglose entero de cada incidente, en el orden de la API. */
const cargarCopia = unaVez(async () => {
  const { default: crudo } = await import('./datos/incidentes.jsonl?raw')
  return parsearJsonl(crudo, 'incidentes.jsonl').map(normalizarDesglose)
})

async function pedirTodos(): Promise<{ incidentes: IncidentePriorizado[] }> {
  const incidentes: IncidentePriorizado[] = []
  for (;;) {
    const r = objeto(await desdeApi('/api/incidents', { limit: 500, offset: incidentes.length }))
    const pagina = campo(r, 'items', esLista).map(normalizarIncidente)
    incidentes.push(...pagina)
    if (pagina.length === 0 || incidentes.length >= campo(r, 'total', esNumero)) return { incidentes }
  }
}

/** Todos los incidentes y la fuente que se está usando. Volver a consultarla vuelve a probar la API. */
export function useIncidentesPriorizados() {
  return useQuery({
    queryKey: ['prioridad', 'lista'],
    queryFn: () => apiOCopia(pedirTodos, async () => ({ incidentes: await cargarCopia() }), 'incidentes.jsonl'),
  })
}

async function pedirDesglose(origen: OrigenDatos, id: string): Promise<Desglose> {
  if (origen === 'api') return normalizarDesglose(await desdeApi(`/api/incidents/${encodeURIComponent(id)}`))
  const incidente = (await cargarCopia()).find((i) => i.id === id)
  if (!incidente) throw new Error('No existe el incidente')
  return incidente
}

/** El desglose de un incidente, de la misma fuente que la lista. */
export function useDesglose(origen: OrigenDatos | undefined, id: string | undefined) {
  return useQuery({
    queryKey: ['prioridad', 'desglose', origen, id],
    queryFn: () => pedirDesglose(origen!, id!),
    enabled: origen !== undefined && id !== undefined,
  })
}
