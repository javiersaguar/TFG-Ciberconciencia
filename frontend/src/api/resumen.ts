/**
 * El resumen de la detección actual: cuánto se ha recogido, cuánto ha saltado y en cuántos incidentes queda.
 *
 *   const resumen = useResumen()   // { origen, incidentes, alertas, eventos, … }
 *
 * Sale de `GET /api/stats/overview` y, si la API no está, de una copia.
 */
import { useQuery } from '@tanstack/react-query'

import { PATRONES, type Patron } from '@/dominio/patrones'

import { campo, esNumero, objeto } from './contrato'
import { apiOCopia } from './copia'
import { desdeApi } from './fuente'

export interface Resumen {
  /** Los guardados. Los de las capturas atómicas no se guardaron: no se pueden dividir entre las alertas. */
  eventos: number
  alertas: number
  /** Alertas distintas que son evidencia de algún incidente. */
  alertasEnIncidentes: number
  incidentes: number
  /** Los que tienen grafo: son los únicos con dato en los cinco factores de la prioridad. */
  incidentesConGrafo: number
  /** Ataques completos a los que pertenecen los incidentes con grafo. */
  ataques: number
  /** Capturas con algún incidente. */
  capturas: number
  porPatron: Record<Patron, number>
  /** Por `severity_id` de OCSF: 4 es alta y 5, crítica. */
  altos: number
  criticos: number
}

export function normalizarResumen(v: unknown): Resumen {
  const r = objeto(v)
  const patrones = objeto(r.by_pattern)
  const severidades = objeto(r.by_severity)
  // La API solo da las claves que tienen incidentes: la que falta es un cero.
  const cuenta = (o: Record<string, unknown>, clave: string) => (clave in o ? campo(o, clave, esNumero) : 0)
  return {
    eventos: campo(r, 'events', esNumero),
    alertas: campo(r, 'alerts', esNumero),
    alertasEnIncidentes: campo(r, 'alerts_in_incidents', esNumero),
    incidentes: campo(r, 'incidents', esNumero),
    incidentesConGrafo: campo(r, 'incidents_with_graph', esNumero),
    ataques: campo(r, 'attack_groups', esNumero),
    capturas: campo(r, 'datasets', esNumero),
    porPatron: Object.fromEntries(PATRONES.map((p) => [p, cuenta(patrones, p)])) as Record<Patron, number>,
    altos: cuenta(severidades, '4'),
    criticos: cuenta(severidades, '5'),
  }
}

export function useResumen() {
  return useQuery({
    queryKey: ['resumen'],
    queryFn: () =>
      apiOCopia(
        async () => normalizarResumen(await desdeApi('/api/stats/overview')),
        async () => normalizarResumen((await import('./datos/resumen.json')).default),
        'resumen.json',
      ),
  })
}
