/**
 * La pastilla que se desliza hasta la opción elegida de un selector.
 *
 * Es una capa del tamaño de la pista, recortada con `clip-path` a la opción elegida: al cambiar solo se anima el
 * recorte, que no obliga a recolocar nada, y el ancho cambia sin deformar las esquinas. La opción elegida se marca con
 * `data-elegido="true"`.
 */
import { useLayoutEffect, useRef } from 'react'

import { desplazarDentro } from '@/lib/desplazar'

export function useIndicador<Pista extends HTMLElement>(elegido: string | undefined) {
  const pista = useRef<Pista>(null)
  const pastilla = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const p = pista.current
    const m = pastilla.current
    if (!p || !m) return
    const primera = !m.style.clipPath
    const recorte = () => {
      const activo = p.querySelector<HTMLElement>('[data-elegido="true"]')
      if (!activo) return 'inset(0 100% 0 0)'
      return `inset(0 ${p.offsetWidth - activo.offsetLeft - activo.offsetWidth}px 0 ${activo.offsetLeft}px round 6px)`
    }
    const colocar = (animar: boolean) => {
      const nuevo = recorte()
      if (m.dataset.recorte === nuevo) return
      m.dataset.recorte = nuevo
      m.style.transitionDuration = animar ? '' : '0ms'
      m.style.clipPath = nuevo
    }
    colocar(!primera)
    // En un móvil la pista se desplaza: lo elegido, siempre a la vista.
    const activo = p.querySelector<HTMLElement>('[data-elegido="true"]')
    if (activo && p.parentElement) desplazarDentro(p.parentElement, activo, 3)
    // Al cambiar el tamaño (la letra que llega tarde, un contador nuevo) se recoloca sin animación. Se mira cada opción: la
    // pista puede medir lo mismo aunque lo de dentro se haya movido.
    const vigia = new ResizeObserver(() => colocar(false))
    for (const e of [p, ...p.children]) vigia.observe(e)
    return () => vigia.disconnect()
  }, [elegido])

  return { pista, pastilla }
}
