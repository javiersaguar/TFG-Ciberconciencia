/**
 * El caso y los demás ajustes de una página, leídos de la URL (`caso.ts`).
 *
 *   const caso = useCaso(['dia2', 'dia1'])
 *   const enlace = useEnlace()            // enlace('/incidentes') conserva el caso
 *   const [params, cambiar] = useParametros()
 */
import { useCallback } from 'react'
import { useSearchParams } from 'react-router'

import { enlaceA, leerCaso, type Extra } from './caso'

export function useCaso<T extends string>(admitidos: readonly T[]): T {
  const [params] = useSearchParams()
  return leerCaso(params, admitidos)
}

/** Cambia la URL sin añadir una entrada al historial: mover un filtro no debe llenar el botón de atrás. */
export function useParametros() {
  const [params, setParams] = useSearchParams()
  const cambiar = useCallback(
    (cambios: Extra) =>
      setParams(
        (previos) => {
          const p = new URLSearchParams(previos)
          for (const [clave, valor] of Object.entries(cambios)) {
            if (valor) p.set(clave, valor)
            else p.delete(clave)
          }
          return p
        },
        { replace: true, preventScrollReset: true },
      ),
    [setParams],
  )
  return [params, cambiar] as const
}

export function useEnlace() {
  const [params] = useSearchParams()
  return useCallback((ruta: string, extra?: Extra) => enlaceA(ruta, params, extra), [params])
}
