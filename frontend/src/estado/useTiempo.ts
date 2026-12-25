/**
 * El momento que se mira, con el arrastre incluido.
 *
 * Mientras se arrastra, el valor vive aquí y no se toca la URL (los navegadores limitan cuántas veces se puede cambiar
 * por segundo). `momento` va un paso por detrás de `elegido` si el cálculo no llega a tiempo: el control sigue siempre
 * al dedo.
 */
import { useCallback, useDeferredValue, useState } from 'react'

import type { Escenario } from '@/dominio/escenario'

import { escribirMomento, leerMomento } from './momento'
import { useParametros } from './useCaso'

export function useMomento(e: Escenario) {
  const [params, cambiar] = useParametros()
  const fijar = useCallback((t: number) => cambiar({ t: escribirMomento(t, e) }), [cambiar, e])
  return { momento: leerMomento(params.get('t'), e), fijar }
}

export function useTiempo(e: Escenario) {
  const { momento: guardado, fijar } = useMomento(e)
  // Deja de valer en cuanto cambia el de la URL, venga de donde venga.
  const [arrastre, setArrastre] = useState<{ t: number; sobre: number }>()
  const elegido = arrastre?.sobre === guardado ? arrastre.t : guardado
  const alMover = useCallback((t: number) => setArrastre({ t, sobre: guardado }), [guardado])
  const alFijar = useCallback(
    (t: number) => {
      setArrastre({ t, sobre: guardado })
      fijar(t)
    },
    [guardado, fijar],
  )
  return { elegido, momento: useDeferredValue(elegido), alMover, alFijar }
}
