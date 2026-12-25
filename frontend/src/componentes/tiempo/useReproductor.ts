/**
 * Recorre un ataque solo, a un ritmo constante, con una parada en cada momento que importa.
 *
 *   const reproductor = useReproductor({ ...escenario, momento, alMover, alFijar, paradas })
 *
 * El reloj solo mueve el momento: lo que se ve en cada uno lo calcula la página, igual que si se arrastrara a mano.
 */
import { useCallback, useEffect, useRef, useState } from 'react'

import { avanzar, type Marcha } from './marcas'

export type Velocidad = 1 | 2 | 4
const VELOCIDADES: readonly Velocidad[] = [1, 2, 4]
/** Cada cuánto se mueve. Entre un paso y otro, el control se desliza. */
export const PASO_MS = 80

interface Opciones {
  inicio: number
  fin: number
  momento: number
  alMover: (t: number) => void
  alFijar: (t: number) => void
  paradas: readonly number[]
  /** Lo que tarda en recorrerlo entero, sin contar las paradas. */
  segundos?: number
  /** Lo que dura cada parada. */
  espera?: number
}

export interface Reproductor {
  enMarcha: boolean
  velocidad: Velocidad
  alternar: () => void
  /** Al mover el tiempo a mano: manda quien mira. */
  parar: () => void
  cambiarVelocidad: () => void
}

export function useReproductor({ inicio, fin, momento, alMover, alFijar, paradas, segundos = 26, espera = 1300 }: Opciones): Reproductor {
  const [enMarcha, setEnMarcha] = useState(false)
  const [velocidad, setVelocidad] = useState<Velocidad>(1)
  const ultimo = useRef({ momento, alMover, alFijar, paradas })
  useEffect(() => {
    ultimo.current = { momento, alMover, alFijar, paradas }
  })

  useEffect(() => {
    if (!enMarcha) return
    let antes = Date.now()
    let marcha: Marcha = { momento: ultimo.current.momento, quieto: 0 }
    const reloj = window.setInterval(() => {
      const ahora = Date.now()
      const { paradas: en, alMover: mover, alFijar: fijar } = ultimo.current
      marcha = avanzar(marcha, (ahora - antes) * velocidad, { fin, ritmo: (fin - inicio) / (segundos * 1000), paradas: en, espera })
      antes = ahora
      if (marcha.momento >= fin && !marcha.quieto) {
        setEnMarcha(false)
        fijar(fin)
      } else mover(marcha.momento)
    }, PASO_MS)
    return () => window.clearInterval(reloj)
  }, [enMarcha, velocidad, inicio, fin, segundos, espera])

  const parar = useCallback(() => setEnMarcha(false), [])
  const alternar = () => {
    if (enMarcha) alFijar(momento)
    else if (momento >= fin) alMover(inicio)
    setEnMarcha(!enMarcha)
  }
  return { enMarcha, velocidad, alternar, parar, cambiarVelocidad: () => setVelocidad(VELOCIDADES[(VELOCIDADES.indexOf(velocidad) + 1) % VELOCIDADES.length]) }
}
