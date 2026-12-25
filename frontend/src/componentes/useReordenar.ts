import { useLayoutEffect, useRef, type RefObject } from 'react'

/**
 * Cuando una lista cambia de orden, cada fila se desliza desde donde estaba, también si le pilla a mitad de otro cambio.
 * Cada hijo lleva `data-fila` con su identificador; `orden` es lo que hace que se vuelva a mirar.
 */
export function useReordenar(lista: RefObject<HTMLElement | null>, orden: string) {
  const antes = useRef<ReadonlyMap<string, number>>(new Map())
  useLayoutEffect(() => {
    const nodo = lista.current
    if (!nodo) return
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const ahora = new Map<string, number>()
    for (const fila of nodo.children) {
      if (!(fila instanceof HTMLElement) || !fila.dataset.fila) continue
      const [id, y] = [fila.dataset.fila, fila.offsetTop]
      ahora.set(id, y)
      if (quieto || !fila.animate || antes.current.size === 0) continue
      const estaba = antes.current.get(id)
      if (estaba === undefined) {
        fila.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' })
        continue
      }
      const enCamino = fila.getAnimations()
      const deMas = enCamino.length ? new DOMMatrix(getComputedStyle(fila).transform).m42 : 0
      const salto = estaba + deMas - y
      if (Math.abs(salto) < 1) continue
      for (const a of enCamino) a.cancel()
      fila.animate([{ transform: `translateY(${salto}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' })
    }
    antes.current = ahora
  }, [lista, orden])
}
