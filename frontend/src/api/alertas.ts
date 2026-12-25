/**
 * Las alertas agrupadas de una captura, enteras: son pocas y así se busca, se filtra y se ordena sin esperar.
 *
 *   const alertas = useAlertas('SDWIN-200502035409')   // { origen, filas, motivo }; sin captura, las de todas
 *   const capturas = useCapturas()                     // { origen, capturas, motivo }
 *
 * Salen de `GET /api/alerts` y, si la API no está, de una copia de esas mismas filas.
 */
import { useQuery } from '@tanstack/react-query'
import { useCallback } from 'react'

import type { FilaAlertas } from '@/dominio/alerta'
import { nombreCaptura, type Captura } from '@/dominio/captura'
import { NIVELES } from '@/dominio/incidente'

import { campo, esLista, esNumero, esTexto, esUnoDe, hostCorto, instante, lista, objeto, sonTextos } from './contrato'
import { apiOCopia, parsearJsonl, unaVez } from './copia'
import { desdeApi } from './fuente'

export function normalizarFila(v: unknown): FilaAlertas {
  const f = objeto(v)
  return {
    id: campo(f, 'row_id', esTexto),
    captura: campo(f, 'dataset_id', esTexto),
    equipo: hostCorto(campo(f, 'device_hostname', esTexto)),
    regla: campo(f, 'rule_title', esTexto),
    nivel: campo(f, 'rule_level', esUnoDe(NIVELES)),
    severidad: campo(f, 'severity_id', esNumero),
    variedad: campo(f, 'variety', esNumero),
    pico: instante(f, 'peak_at'),
    cercanas: campo(f, 'nearby_rules', sonTextos),
    cercanasTotal: campo(f, 'nearby_total', esNumero),
    alertas: campo(f, 'alert_count', esNumero),
    desde: instante(f, 'first_seen'),
    hasta: instante(f, 'last_seen'),
    tecnicas: campo(f, 'technique_ids', sonTextos),
    incidentes: campo(f, 'incident_ids', sonTextos),
  }
}

async function pedir(captura?: string): Promise<{ filas: FilaAlertas[] }> {
  const filas: FilaAlertas[] = []
  for (;;) {
    const r = objeto(await desdeApi('/api/alerts', { dataset: captura, limit: 500, offset: filas.length }))
    const pagina = campo(r, 'items', esLista).map(normalizarFila)
    filas.push(...pagina)
    if (pagina.length === 0 || filas.length >= campo(r, 'total', esNumero)) return { filas }
  }
}

const cargarCopia = unaVez(async () => {
  const { default: crudo } = await import('./datos/filas-alertas.jsonl?raw')
  return parsearJsonl(crudo, 'filas-alertas.jsonl').map(normalizarFila)
})

export function useAlertas(captura?: string) {
  return useQuery({
    queryKey: ['alertas', captura],
    queryFn: () => apiOCopia(() => pedir(captura), async () => ({ filas: (await cargarCopia()).filter((f) => !captura || f.captura === captura) }), 'filas-alertas.jsonl'),
  })
}

export function normalizarCapturas(v: unknown): Captura[] {
  return lista({ capturas: v }, 'capturas', (c) => {
    const titulo = campo(c, 'title', esTexto)
    return {
      id: campo(c, 'dataset_id', esTexto),
      titulo,
      nombre: nombreCaptura(titulo),
      filas: campo(c, 'rows', esNumero),
      alertas: campo(c, 'alerts', esNumero),
      equipos: campo(c, 'devices', esNumero),
    }
  })
}

/** Las capturas con alertas, primero las de más filas. */
export function useCapturas() {
  return useQuery({
    queryKey: ['capturas'],
    queryFn: () =>
      apiOCopia(
        async () => ({ capturas: normalizarCapturas(await desdeApi('/api/alerts/datasets')) }),
        async () => ({ capturas: normalizarCapturas((await import('./datos/capturas-alertas.json')).default) }),
        'capturas-alertas.json',
      ),
  })
}

/** El nombre legible de una captura; mientras no se conoce, su identificador. */
export function useNombreCaptura(): (id: string) => string {
  const { data } = useCapturas()
  return useCallback((id) => data?.capturas.find((c) => c.id === id)?.nombre ?? id, [data])
}
