import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'

/**
 * Si al moverse una escena va a menos de 20 fotogramas por segundo, avisa para quitarle sombras y reflejos, que es lo que
 * más cuesta. Solo mide con el lienzo pintando seguido: en reposo los fotogramas son sueltos y su separación no dice nada.
 */
export function Vigia({ activo, alLento }: { activo: boolean; alLento: () => void }) {
  const muestras = useRef<number[]>([])
  useFrame((_, delta) => {
    if (!activo) return
    muestras.current.push(delta)
    if (muestras.current.length < 24) return
    const mediana = muestras.current.toSorted((a, b) => a - b)[12]
    muestras.current = []
    if (mediana > 0.05) alLento()
  })
  return null
}
