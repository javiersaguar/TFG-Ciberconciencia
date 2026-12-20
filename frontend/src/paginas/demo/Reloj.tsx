/**
 * La hora original del hito. Al llegar uno nuevo, las cifras recorren el tiempo que pasó entre los dos: la demo va
 * acelerada, y así se ve cuánto tardó el atacante de verdad.
 *
 * Las cifras se escriben directamente en el nodo, sin pasar por React en cada fotograma; React pinta siempre la final.
 */
import { useLayoutEffect, useRef } from 'react'

import { suavizar } from '@/componentes/datos/useNumeroAnimado'

import { aHora, aSegundos } from './hora'

const RECORRIDO_MS = 900

export function Reloj({ hora, anima }: { hora: string; anima: boolean }) {
  const cifras = useRef<HTMLElement>(null)
  const anterior = useRef(hora)

  useLayoutEffect(() => {
    const desde = aSegundos(anterior.current)
    const hasta = aSegundos(hora)
    anterior.current = hora
    const nodo = cifras.current
    if (!nodo) return
    if (!anima || desde === null || hasta === null || hasta <= desde) {
      nodo.textContent = hora // un recorrido anterior pudo quedarse a medias
      return
    }
    nodo.textContent = aHora(desde)
    const inicio = performance.now()
    let peticion = 0
    const paso = (ahora: number) => {
      const avance = Math.min(1, (ahora - inicio) / RECORRIDO_MS)
      nodo.textContent = aHora(desde + (hasta - desde) * suavizar(avance))
      if (avance < 1) peticion = requestAnimationFrame(paso)
    }
    peticion = requestAnimationFrame(paso)
    return () => cancelAnimationFrame(peticion)
  }, [hora, anima])

  return (
    <div className="demo-dato demo-reloj" data-vacio={!hora}>
      <strong ref={cifras}>{hora}</strong>
      <small>Hora original, UTC</small>
    </div>
  )
}
