import { useLayoutEffect, useRef, useState, type RefObject } from 'react'

/**
 * Lo que mide un elemento, para lo que no se puede decidir con CSS (un lienzo, qué se monta). El menú y el Copiloto
 * también cambian el ancho: por eso no basta con el de la ventana.
 */
export function useAncho<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const ref = useRef<T>(null)
  const [ancho, setAncho] = useState(0)
  useLayoutEffect(() => {
    const nodo = ref.current
    if (!nodo) return
    const medir = () => setAncho(nodo.clientWidth)
    medir()
    const vigia = new ResizeObserver(medir)
    vigia.observe(nodo)
    return () => vigia.disconnect()
  }, [])
  return [ref, ancho]
}
