/**
 * Los incidentes con su prioridad (`scoring/model.md`) y sus pruebas.
 *
 *   const lista = useIncidentes()          // { origen, incidentes, motivo }, en el orden de la API
 *   const detalle = useDetalle(id)         // con los factores de su prioridad
 *   const pruebas = useEvidencia(id)       // qué pasó en los equipos y con qué reglas se detectó
 *   const varias = useEvidencias(ids)      // { evidencias } de todos a la vez, cuando han llegado todas
 *
 * La prioridad la calcula la API y aquí nunca se recalcula ni se reordena: solo se compara entre incidentes con la
 * misma cobertura de datos.
 *
 * Los textos (equipos, usuarios, líneas de comandos, títulos de reglas) son ENTRADA HOSTIL: se pintan siempre como texto.
 */
import { useQueries, useQuery, type UseQueryResult } from '@tanstack/react-query'

import { ACCIONES, NIVELES, type DetalleIncidente, type Evidencia, type Hecho, type Incidente, type Regla } from '@/dominio/incidente'
import { PATRONES } from '@/dominio/patrones'

import { campo, esLista, esNumero, esTexto, esTextoONulo, esUnoDe, hostCorto, instante, lista, objeto, sonTextos } from './contrato'
import { apiOCopia, parsearJsonl, unaVez } from './copia'
import { desdeApi } from './fuente'

export function normalizarIncidente(v: unknown): Incidente {
  const i = objeto(v)
  return {
    id: campo(i, 'incident_id', esTexto),
    patron: campo(i, 'pattern_id', esUnoDe(PATRONES)),
    captura: campo(i, 'dataset_id', esTexto),
    equipos: campo(i, 'devices', sonTextos).map(hostCorto),
    puntuacion: campo(i, 'score', esNumero),
    severidad: campo(i, 'severity_id', esNumero),
    ataque: campo(i, 'attack_group', esTextoONulo),
    cobertura: campo(i, 'coverage', esNumero),
    puesto: campo(i, 'rank', esNumero),
    desde: instante(i, 'first_seen'),
    hasta: instante(i, 'last_seen'),
    tecnicas: campo(i, 'technique_ids', sonTextos),
    etapas: campo(i, 'stages', sonTextos),
    pruebas: campo(i, 'evidence_count', esNumero),
  }
}

export function normalizarDetalle(v: unknown): DetalleIncidente {
  const i = objeto(v)
  const motivos = objeto(i.missing_reasons)
  return {
    ...normalizarIncidente(i),
    factores: lista(i, 'factors', (f) => ({
      nombre: campo(f, 'name', esTexto),
      valor: campo(f, 'value', esNumero),
      peso: campo(f, 'weight', esNumero),
      aporta: campo(f, 'contribution', esNumero),
      origen: campo(f, 'origin', esUnoDe(['observado', 'derivado', 'sintetico'])),
      evidencia: campo(f, 'evidence', esTexto),
    })),
    sinDato: campo(i, 'missing', sonTextos).map((nombre) => ({ nombre, motivo: campo(motivos, nombre, esTexto) })),
    resumen: campo(i, 'narrative', esTexto),
  }
}

function normalizarHecho(h: Record<string, unknown>): Hecho {
  return {
    id: campo(h, 'evidence_id', esTexto),
    tipo: campo(h, 'kind', esUnoDe(['alert', 'event'])) === 'alert' ? 'alerta' : 'evento',
    hora: instante(h, 'at'),
    equipo: hostCorto(campo(h, 'device', esTexto)),
    accion: ACCIONES[campo(h, 'action', esUnoDe(Object.keys(ACCIONES) as (keyof typeof ACCIONES)[]))],
    usuario: campo(h, 'user', esTextoONulo),
    proceso: campo(h, 'process', esTextoONulo),
    nombreOriginal: campo(h, 'original_name', esTextoONulo),
    padre: campo(h, 'parent', esTextoONulo),
    orden: campo(h, 'command', esTextoONulo),
    sobre: campo(h, 'target', esTextoONulo),
    detalle: campo(h, 'detail', esTextoONulo),
    fuente: `${campo(h, 'channel', esTexto)}, evento ${campo(h, 'event_id', esNumero)}`,
    reglas: campo(h, 'rule_ids', sonTextos),
  }
}

function normalizarRegla(r: Record<string, unknown>): Regla {
  return {
    id: campo(r, 'rule_id', esTexto),
    titulo: campo(r, 'title', esTexto),
    nivel: campo(r, 'level', esUnoDe(NIVELES)),
    descripcion: campo(r, 'description', esTexto),
    falsosPositivos: campo(r, 'false_positives', sonTextos),
    autor: campo(r, 'author', esTexto),
    tecnicas: campo(r, 'technique_ids', sonTextos),
    alertas: campo(r, 'alerts', esNumero),
    capturas: campo(r, 'datasets', esNumero),
  }
}

export function normalizarEvidencia(v: unknown): Evidencia {
  const e = objeto(v)
  return {
    incidente: campo(e, 'incident_id', esTexto),
    hechos: lista(e, 'items', normalizarHecho),
    reglas: lista(e, 'rules', normalizarRegla),
    sinDetalle: campo(e, 'unresolved', esNumero),
  }
}

/** La copia lleva el desglose entero de cada incidente, en el orden de la API. */
const cargarIncidentes = unaVez(async () => {
  const { default: crudo } = await import('./datos/incidentes.jsonl?raw')
  return parsearJsonl(crudo, 'incidentes.jsonl').map(normalizarDetalle)
})

const cargarEvidencias = unaVez(async () => {
  const { default: crudo } = await import('./datos/evidencias.jsonl?raw')
  return new Map(parsearJsonl(crudo, 'evidencias.jsonl').map((x) => [x.incident_id, x]))
})

async function pedirIncidentes(): Promise<{ incidentes: Incidente[] }> {
  const incidentes: Incidente[] = []
  for (;;) {
    const r = objeto(await desdeApi('/api/incidents', { limit: 500, offset: incidentes.length }))
    const pagina = campo(r, 'items', esLista).map(normalizarIncidente)
    incidentes.push(...pagina)
    if (pagina.length === 0 || incidentes.length >= campo(r, 'total', esNumero)) return { incidentes }
  }
}

/** Todos los incidentes, en el orden de la API. */
export function useIncidentes() {
  return useQuery({
    queryKey: ['incidentes'],
    queryFn: () => apiOCopia<{ incidentes: Incidente[] }>(pedirIncidentes, async () => ({ incidentes: await cargarIncidentes() }), 'incidentes.jsonl'),
  })
}

const buscar = <T>(encontrado: T | undefined): T => {
  if (!encontrado) throw new Error('No existe el incidente')
  return encontrado
}

export function useDetalle(id: string | undefined) {
  return useQuery({
    queryKey: ['incidente', id],
    enabled: id !== undefined,
    queryFn: () =>
      apiOCopia(
        async () => normalizarDetalle(await desdeApi(`/api/incidents/${encodeURIComponent(id!)}`)),
        async () => buscar((await cargarIncidentes()).find((i) => i.id === id)),
        'incidentes.jsonl',
      ),
  })
}

const consultaEvidencia = (id: string | undefined) => ({
  queryKey: ['evidencia', id],
  enabled: id !== undefined,
  queryFn: () =>
    apiOCopia(
      async () => normalizarEvidencia(await desdeApi(`/api/incidents/${encodeURIComponent(id!)}/evidence`)),
      async () => normalizarEvidencia(buscar((await cargarEvidencias()).get(id!))),
      'evidencias.jsonl',
    ),
})

export const useEvidencia = (id: string | undefined) => useQuery(consultaEvidencia(id))

const reunir = (partes: UseQueryResult<Evidencia>[]) => {
  const llegadas = partes.flatMap((p) => p.data ?? [])
  return {
    evidencias: partes.length > 0 && llegadas.length === partes.length ? new Map(llegadas.map((x) => [x.incidente, x])) : undefined,
    error: partes.find((p) => p.error)?.error ?? null,
    refetch: () => Promise.all(partes.map((p) => p.refetch())),
  }
}

/** Las pruebas de varios incidentes a la vez. `evidencias` llega cuando están todas. */
export const useEvidencias = (ids: readonly string[]) => useQueries({ queries: ids.map(consultaEvidencia), combine: reunir })
