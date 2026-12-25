import type { CSSProperties } from 'react'

interface Props {
  etiqueta: string
  /** Lo que oye un lector de pantalla en cada posición. */
  texto: string
  valor: number
  maximo: number
  alMover: (valor: number) => void
  /** Al salir el ratón, para volver a la posición de reposo. */
  alSalir: () => void
  style?: CSSProperties
}

/** Lo que sobresale por cada lado: la mitad del tirador, para que los extremos caigan en los extremos del gráfico. */
export const SALIENTE = 8

/**
 * El control que mueve la línea de un gráfico, invisible y encima de él. Sigue al ratón sin pulsar, se arrastra con el
 * dedo y responde a las flechas.
 */
export function Deslizador({ etiqueta, texto, valor, maximo, alMover, alSalir, style }: Props) {
  return (
    <input
      type="range"
      min={0}
      max={maximo}
      value={valor}
      onChange={(e) => alMover(Number(e.target.value))}
      onPointerMove={(e) => {
        const { left, width } = e.currentTarget.getBoundingClientRect()
        if (e.pointerType === 'mouse') alMover(Math.min(maximo, Math.max(0, Math.round(((e.clientX - left - SALIENTE) / (width - SALIENTE * 2)) * maximo))))
      }}
      onPointerLeave={(e) => e.pointerType === 'mouse' && alSalir()}
      aria-label={etiqueta}
      aria-valuetext={texto}
      className="absolute top-0 cursor-ew-resize touch-pan-y opacity-0"
      style={style}
    />
  )
}
