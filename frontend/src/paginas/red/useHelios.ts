/**
 * La simulación de Helios, la misma en la red y en el mundo. El segundo de la URL (`?t=62`) es una orden, no un estado:
 * se cumple y se quita. Si se quedara, al volver a la página la simulación daría un salto atrás.
 */
import { useEffect, useState } from 'react'

import { useParametros } from '@/estado/useCaso'
import { HELIOS } from '@/paginas/conciencia/organizaciones/helios'
import { useSimulaciones } from '@/paginas/conciencia/useSimulaciones'

function leerSegundo(valor: string | null): number | undefined {
  const t = Number(valor)
  return valor !== null && Number.isFinite(t) && t > 0 ? t : undefined
}

export function useHelios() {
  const [params, cambiar] = useParametros()
  const pedido = params.get('t')
  const [inicial] = useState(() => {
    const tiempo = leerSegundo(pedido)
    return tiempo === undefined ? undefined : { org: HELIOS.id, tiempo }
  })
  const mando = useSimulaciones(inicial)
  const { fijarTiempo } = mando
  useEffect(() => {
    if (pedido === null) return
    const t = leerSegundo(pedido)
    if (t !== undefined) fijarTiempo(HELIOS.id, t)
    cambiar({ t: undefined })
  }, [pedido, fijarTiempo, cambiar])
  return mando
}
