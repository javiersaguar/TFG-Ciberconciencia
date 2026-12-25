import type { ReactNode } from 'react'

interface Props {
  titulo: string
  /** Cambia solo cada poco: un lector de pantalla no debe leerlo cada vez. */
  callado?: boolean
  children?: ReactNode
}

/** Lo más importante, en grande sobre un lienzo. Se anuncia al cambiar, también mientras se reproduce. */
export function Titular({ titulo, callado, children }: Props) {
  return (
    <>
      <p role={callado ? undefined : 'status'} className="text-2xl leading-tight font-semibold tracking-tight text-balance @max-[48rem]/lienzo:text-xl">
        {titulo}
      </p>
      {children && <p className="mt-1 text-texto-suave">{children}</p>}
    </>
  )
}
