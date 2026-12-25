/**
 * Las alertas de un ataque, una a una, y las conexiones entre sus equipos.
 *
 *   const { data } = useActividad('apt29-day2')   // { origen, alertas, conexiones, motivo }
 *
 * Salen de `GET /api/scenarios/{id}/activity` y, si la API no está, de una copia por ataque que solo se descarga si hace
 * falta.
 */
import { useQuery } from '@tanstack/react-query'

import { PRIMER_EVENTO_APROXIMADO, type Actividad } from '@/dominio/actividad'
import { NIVELES } from '@/dominio/incidente'

import { campo, esNumero, esTexto, esTextoONulo, esUnoDe, hostCorto, instante, lista, objeto, sonTextos } from './contrato'
import { apiOCopia } from './copia'
import { desdeApi } from './fuente'

export function normalizarActividad(v: unknown): Actividad {
  const a = objeto(v)
  const reglas = lista(a, 'rules', (r) => ({
    regla: campo(r, 'title', esTexto),
    nivel: campo(r, 'level', esUnoDe(NIVELES)),
    tecnicas: campo(r, 'technique_ids', sonTextos),
    tacticas: campo(r, 'tactic_names', sonTextos),
  }))
  return {
    escenario: campo(a, 'scenario_id', esTexto),
    captura: campo(a, 'dataset_id', esTexto),
    minutos: lista(a, 'minutes', (m) => ({ en: instante(m, 'at'), eventos: campo(m, 'events', esNumero) })),
    registros: lista(a, 'channels', (c) => ({ nombre: campo(c, 'name', esTexto), eventos: campo(c, 'events', esNumero) })),
    alertas: lista(a, 'alerts', (x) => {
      const regla = reglas[campo(x, 'rule', esNumero)]
      if (!regla) throw new Error('La respuesta de la API cita una regla que no trae')
      const evento = campo(x, 'event_id', esNumero)
      return {
        ...regla,
        id: campo(x, 'id', esTexto),
        en: instante(x, 'at'),
        equipo: hostCorto(campo(x, 'device', esTexto)),
        usuario: campo(x, 'user', esTextoONulo),
        proceso: campo(x, 'process', esTextoONulo),
        evento,
        aproximada: evento >= PRIMER_EVENTO_APROXIMADO,
        incidentes: campo(x, 'incident_ids', sonTextos),
      }
    }),
    conexiones: lista(a, 'connections', (c) => ({
      en: instante(c, 'at'),
      origen: hostCorto(campo(c, 'source', esTexto)),
      destino: hostCorto(campo(c, 'target', esTexto)),
      puerto: campo(c, 'port', esNumero),
      servicio: campo(c, 'service', esTexto),
      usuario: campo(c, 'user', esTextoONulo),
      proceso: campo(c, 'process', esTextoONulo),
    })),
  }
}

const COPIAS: Record<string, () => Promise<{ default: unknown }>> = {
  'apt29-day1': () => import('./datos/actividad-apt29-day1.json'),
  'apt29-day2': () => import('./datos/actividad-apt29-day2.json'),
}

async function deLaCopia(escenario: string): Promise<Actividad> {
  const cargar = COPIAS[escenario]
  if (!cargar) throw new Error('La copia local no tiene este ataque')
  return normalizarActividad((await cargar()).default)
}

export function useActividad(escenario: string | undefined) {
  return useQuery({
    queryKey: ['actividad', escenario],
    enabled: escenario !== undefined,
    queryFn: () =>
      apiOCopia(
        async () => normalizarActividad(await desdeApi(`/api/scenarios/${encodeURIComponent(escenario!)}/activity`)),
        () => deLaCopia(escenario!),
        `actividad-${escenario}.json`,
      ),
  })
}
