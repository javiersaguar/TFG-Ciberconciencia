/**
 * Cambia un bloque por otro con un fundido: el que sale se queda un instante detrás del que entra, así que nunca hay
 * un hueco en blanco ni un salto. Las transiciones están en `portal.css` (`.demo-relevo`); aquí solo se decide cuánto
 * tiempo conviven.
 *
 * `children` recibe el dato en vez de leerlo del componente que lo usa: es lo que permite seguir pintando el anterior.
 */
import { useEffect, useState, type ReactNode } from 'react'

const SALIDA_MS = 180

interface Props<T> {
  /** Cambia cuando el contenido es otro. Si solo cambian sus datos, se actualiza sin fundido. */
  clave: string
  dato: T
  className?: string
  children: (dato: T) => ReactNode
}

export function Relevo<T>({ clave, dato, className, children }: Props<T>) {
  const [visto, setVisto] = useState({ clave, dato })
  const [saliente, setSaliente] = useState<{ clave: string; dato: T } | null>(null)
  if (visto.clave !== clave || visto.dato !== dato) {
    if (visto.clave !== clave) setSaliente(visto)
    setVisto({ clave, dato })
  }

  useEffect(() => {
    if (!saliente) return
    const reloj = window.setTimeout(() => setSaliente(null), SALIDA_MS)
    return () => window.clearTimeout(reloj)
  }, [saliente])

  const bloques = saliente && saliente.clave !== clave ? [saliente, { clave, dato }] : [{ clave, dato }]
  return (
    <div className={className ? `demo-relevo ${className}` : 'demo-relevo'}>
      {bloques.map((b) => (
        <div key={b.clave} data-sale={b.clave !== clave} inert={b.clave !== clave}>
          {children(b.dato)}
        </div>
      ))}
    </div>
  )
}
