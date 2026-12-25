/**
 * De dónde están saliendo los datos de la página: de la API o de la copia que viaja con el portal.
 *
 * Se mira en la caché de consultas, así que ninguna página tiene que declararlo. El estado es un texto para que React
 * pueda comparar dos lecturas y no repinte si no ha cambiado.
 */
import { notifyManager, useQueryClient, type QueryCache } from '@tanstack/react-query'
import { useCallback, useSyncExternalStore } from 'react'

export type EstadoDatos = { origen: 'api' } | { origen: 'copia'; motivo: string; fecha?: string } | { origen: 'nada' }

function resumir(cache: QueryCache): string {
  let copia: string | undefined
  let api = false
  for (const consulta of cache.getAll()) {
    if (!consulta.isActive()) continue
    const datos = consulta.state.data as { origen?: string; motivo?: string; fechaCopia?: string } | undefined
    if (datos?.origen === 'api') api = true
    // Basta con que una consulta use la copia para decirlo.
    else if (datos?.origen === 'copia') copia ??= `copia|${datos.motivo ?? ''}|${datos.fechaCopia ?? ''}`
  }
  return copia ?? (api ? 'api' : 'nada')
}

export function useEstadoDatos() {
  const cliente = useQueryClient()
  const cache = cliente.getQueryCache()
  const texto = useSyncExternalStore(
    // Agrupado: una consulta que nace mientras se pinta otra página no debe repintar esta a mitad.
    useCallback((avisar) => cache.subscribe(notifyManager.batchCalls(avisar)), [cache]),
    () => resumir(cache),
    () => 'nada',
  )
  const [origen, motivo, fecha] = texto.split('|')
  const estado: EstadoDatos = origen === 'copia' ? { origen, motivo, fecha: fecha || undefined } : origen === 'api' ? { origen } : { origen: 'nada' }
  const reintentar = useCallback(() => cliente.refetchQueries({ type: 'active' }), [cliente])
  return { estado, reintentar }
}
