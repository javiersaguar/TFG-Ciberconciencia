/**
 * Ampliar un lienzo a toda la pantalla.
 *
 *   const { ampliada, alternar } = usePantallaCompleta()
 *
 * Se amplía la página entera y se quitan el menú y la barra superior (`html[data-ampliada]`, en `globales.css`): el
 * lienzo sigue siendo el mismo elemento, así que no se vuelve a montar, y los menús y las pistas se siguen viendo.
 */
import { useCallback, useEffect, useState } from 'react'

import { useEscape } from './useEscape'

export function usePantallaCompleta() {
  const [ampliada, setAmpliada] = useState(false)

  useEffect(() => {
    if (!ampliada) return
    const raiz = document.documentElement
    raiz.dataset.ampliada = ''
    // Donde no se puede (iPhone), basta con quitar el marco.
    void raiz.requestFullscreen?.().catch(() => undefined)
    const alCambiar = () => {
      if (!document.fullscreenElement) setAmpliada(false)
    }
    document.addEventListener('fullscreenchange', alCambiar)
    return () => {
      document.removeEventListener('fullscreenchange', alCambiar)
      delete raiz.dataset.ampliada
      if (document.fullscreenElement) void document.exitFullscreen?.()
    }
  }, [ampliada])

  // El navegador ya sale con Esc de su pantalla completa; esto es para donde no la hay y solo se ha quitado el marco.
  useEscape(ampliada, () => setAmpliada(false))

  return { ampliada, alternar: useCallback(() => setAmpliada((a) => !a), []) }
}
