/**
 * El panel al lado de un lienzo: unas pestañas y, al elegir algo en el dibujo, su ficha en el sitio de la pestaña hasta
 * que se cierra.
 */
import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'

import { Boton } from './Boton'
import { Segmentos } from './Segmentos'

interface Props<T extends string> {
  /** Qué se elige con las pestañas. */
  etiqueta: string
  pestanas: readonly { valor: T; texto: string }[]
  ver: T
  alVer: (valor: T) => void
  /** Va fijo bajo las pestañas: unos filtros. */
  cabecera?: ReactNode
  /** La ficha de lo elegido. */
  ficha?: ReactNode
  /** De quién es: al cambiar, se vuelve arriba. */
  deQuien?: string
  alCerrarFicha: () => void
  children: ReactNode
}

export function PanelLienzo<T extends string>({ etiqueta, pestanas, ver, alVer, cabecera, ficha, deQuien, alCerrarFicha, children }: Props<T>) {
  return (
    <>
      <div className="grid gap-3 border-b border-borde p-3">
        <Segmentos etiqueta={etiqueta} opciones={pestanas} valor={ver} alElegir={alVer} className="w-full" />
        {!ficha && cabecera}
      </div>
      <div key={ficha ? `ficha ${deQuien}` : ver} data-desplaza className="entrada-pieza min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
        {ficha ? (
          <>
            <Boton tono="sutil" tamano="menor" onClick={alCerrarFicha} className="-mt-1 mb-2 -ml-2.5">
              <ArrowLeft aria-hidden />
              Volver
            </Boton>
            {ficha}
          </>
        ) : (
          children
        )}
      </div>
    </>
  )
}
