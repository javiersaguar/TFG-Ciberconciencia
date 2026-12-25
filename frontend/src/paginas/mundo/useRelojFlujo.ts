import { useEffect, useRef, useState } from 'react'

import { INICIO_MS, ultimoCambio } from './flujo'

export const VELOCIDADES = [1, 2, 4] as const

/**
 * El reloj del flujo. `reloj` avanza en cada fotograma, para lo que se mueve; `tiempo` solo cambia cuando sale o llega
 * una alerta, y es lo único que vuelve a pintar la página. Se para si `activo` es falso o si se esconde la pestaña.
 */
export function useRelojFlujo(cada: number, activo: boolean) {
  const [tiempo, setTiempo] = useState(() => ultimoCambio(cada, INICIO_MS))
  const [enMarcha, setEnMarcha] = useState(true)
  const [velocidad, setVelocidad] = useState<(typeof VELOCIDADES)[number]>(1)
  /** Qué hora era de verdad cuando el reloj valía cero. */
  const [origen, setOrigen] = useState(() => Date.now() - INICIO_MS)
  const reloj = useRef(INICIO_MS)
  const corre = enMarcha && activo

  useEffect(() => {
    if (!corre) return
    let cuadro = 0
    let antes: number | undefined
    const avanzar = (ahora: number) => {
      // Tras un rato sin fotogramas no se da un salto: se sigue donde estaba.
      if (antes !== undefined) reloj.current += Math.min(ahora - antes, 250) * velocidad
      antes = ahora
      setTiempo(ultimoCambio(cada, reloj.current))
      cuadro = requestAnimationFrame(avanzar)
    }
    cuadro = requestAnimationFrame(avanzar)
    return () => cancelAnimationFrame(cuadro)
  }, [corre, velocidad, cada])

  return {
    tiempo,
    reloj,
    origen,
    enMarcha: corre,
    velocidad,
    alternar: () => setEnMarcha(!enMarcha),
    cambiarVelocidad: () => setVelocidad(VELOCIDADES[(VELOCIDADES.indexOf(velocidad) + 1) % VELOCIDADES.length]),
    reiniciar: () => {
      reloj.current = 0
      setOrigen(Date.now())
      setTiempo(0)
    },
  }
}
export type RelojFlujo = ReturnType<typeof useRelojFlujo>
