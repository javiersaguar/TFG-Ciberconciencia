import { useEffect, useEffectEvent } from 'react'

/**
 * Escape cierra lo que esté abierto en la página (una ficha), si no hay encima un menú o un diálogo. Al atenderlo se da
 * por hecho: no cierra también el Copiloto.
 */
export function useEscape(abierto: boolean, alCerrar: () => void) {
  const cerrar = useEffectEvent(alCerrar)
  useEffect(() => {
    if (!abierto) return
    const alPulsar = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape' || ev.defaultPrevented || document.querySelector('[role="dialog"], [role="menu"]')) return
      ev.preventDefault()
      cerrar()
    }
    document.addEventListener('keydown', alPulsar)
    return () => document.removeEventListener('keydown', alPulsar)
  }, [abierto])
}
