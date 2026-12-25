/**
 * Movimientos de la maqueta. El lienzo solo pinta cuando hace falta: cada uno pide otro fotograma mientras le quede
 * camino y calla al llegar.
 */
import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'

/** Con pocos fotogramas por segundo, o tras un rato quieto, el salto entre uno y otro no debe comerse la animación. */
export const paso = (delta: number) => Math.min(delta, 1 / 24)

/** Empieza deprisa y llega despacio. */
export const salida = (t: number) => 1 - (1 - t) ** 4

/** Lleva un valor de 0 a 1 una vez, al aparecer, tras esperar `retraso` segundos. Con `quieto`, ya está en su sitio. */
export function useAparicion(segundos: number, quieto: boolean, pintar: (avance: number) => void, retraso = 0) {
  const t = useRef(quieto ? 1 : -retraso / segundos)
  const hecho = useRef(false)
  useFrame(({ invalidate }, delta) => {
    if (hecho.current) return
    t.current = Math.min(1, t.current + paso(delta) / segundos)
    pintar(salida(Math.max(0, t.current)))
    if (t.current >= 1) hecho.current = true
    else invalidate()
  })
}

/** Persigue unos valores que pueden cambiar en cualquier momento, sin saltos aunque cambien a mitad de camino. */
export function usePersecucion(metas: readonly number[], quieto: boolean, pintar: (valores: readonly number[]) => void, ritmo = 9) {
  const valores = useRef<number[] | null>(null)
  useFrame(({ invalidate }, delta) => {
    const antes = valores.current
    if (antes && antes.length === metas.length && antes.every((v, i) => v === metas[i])) return
    const k = quieto || !antes ? 1 : 1 - Math.exp(-ritmo * paso(delta))
    valores.current = metas.map((meta, i) => {
      const v = (antes?.[i] ?? meta) + (meta - (antes?.[i] ?? meta)) * k
      return Math.abs(meta - v) < 0.002 ? meta : v
    })
    pintar(valores.current)
    if (valores.current.some((v, i) => v !== metas[i])) invalidate()
  })
}
