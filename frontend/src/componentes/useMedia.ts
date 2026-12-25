import { useCallback, useSyncExternalStore } from 'react'

/**
 * Si se cumple una consulta de medios, para cambiar qué se pinta y no solo cómo. Si basta con el aspecto, mejor las
 * variantes de CSS.
 */
export function useMedia(consulta: string): boolean {
  return useSyncExternalStore(
    useCallback(
      (avisar) => {
        const lista = window.matchMedia?.(consulta)
        lista?.addEventListener?.('change', avisar)
        return () => lista?.removeEventListener?.('change', avisar)
      },
      [consulta],
    ),
    () => window.matchMedia?.(consulta)?.matches ?? false,
    () => false,
  )
}
