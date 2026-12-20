/**
 * Los hitos de una sesión sobre la organización que tienen detrás.
 *
 * El guion de `/conciencia` tiene su propia cronología; aquí solo se dibuja lo que el mando ya ha entregado. Los casos
 * de laboratorio y los que se enseñan a ciegas no tienen mapa: se devuelve `null`.
 */
import type { Sesion } from '@/api/demo'

import type { Organizacion, PasoAtaque } from '../conciencia/modelo'
import { organizacion } from '../conciencia/organizaciones'
import { enRiesgo, rutaProbable } from '../conciencia/razonamiento'
import type { EstadoActivo, Evaluacion } from '../conciencia/simulacion'

const TACTICA: Record<string, string> = {
  P1: 'credential-access',
  P2: 'lateral-movement',
  P3: 'privilege-escalation',
}

export type Proyeccion = NonNullable<ReturnType<typeof proyectar>>

export function proyectar(s: Sesion) {
  const caso = s.caseId
  if (!caso || !/^[CHRF]/.test(caso)) return null
  const base = organizacion(caso.startsWith('F') ? 'helios' : 'dmevals')
  const pasos: PasoAtaque[] = []
  const comprometidos = new Set<string>()
  for (const [i, h] of s.steps.entries()) {
    if (!Object.hasOwn(TACTICA, h.tag) || h.finding?.exclude_from_automatic_response) continue
    const extremos = h.hosts.split(' → ').map((x) => x.toLowerCase())
    if (!extremos.every((id) => base.activos.some((a) => a.id === id))) continue
    const desde = extremos[0]
    const hasta = extremos.at(-1)!
    pasos.push({
      id: h.finding?.id ?? caso + i,
      t: i + 1,
      hora: h.time,
      desde,
      hasta,
      titulo: h.title,
      detalle: h.detail,
      tactica: TACTICA[h.tag],
      patron: h.tag,
      tecnica: h.tag,
      procedencia: 'documentada',
      fuente: s.source,
    })
    comprometidos.add(desde)
    comprometidos.add(hasta)
  }
  const org: Organizacion = { ...base, pasos }
  const estado = new Map<string, EstadoActivo>()
  for (const a of org.activos) estado.set(a.id, comprometidos.has(a.id) ? 'comprometido' : 'normal')
  const ev: Evaluacion = {
    tiempo: s.steps.length,
    pasos: pasos.map((paso) => ({ paso, ocurrido: true })),
    ocurridos: pasos,
    bloqueados: [],
    comprometidos,
    estado,
    impactos: [],
    tacticas: [...new Set(pasos.map((p) => p.tactica))],
    empezado: pasos.length > 0,
    terminado: s.status === 'finished',
    duracion: s.total,
  }
  const ruta = rutaProbable(org, ev)
  const riesgo = enRiesgo(org, ev)
  const nombres = (ids: Iterable<string>) => Array.from(ids, (id) => org.activos.find((a) => a.id === id)?.nombre ?? id)
  return { org, ev, riesgo, ruta, camino: nombres(ruta?.camino ?? []), expuestos: nombres(riesgo) }
}
