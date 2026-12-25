import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

interface Props {
  /** De qué es el dibujo. */
  nombre: string
  /** El dibujo ocupa lo que mide, en vez de un alto fijo: una lista, en el móvil. */
  crece?: boolean
  /** Lo que llena el lienzo por detrás de todo: el dibujo y los botones de la cámara. */
  dibujo?: ReactNode
  /** Lo más importante, en grande sobre el dibujo. */
  titular: ReactNode
  /** Cómo se ve: arriba, a la derecha. */
  controles: ReactNode
  /** El dibujo, cuando `crece`: va debajo del titular. */
  debajo?: ReactNode
  leyenda?: ReactNode
  etiquetaPanel: string
  panel: ReactNode
  /** La barra del tiempo. */
  tiempo: ReactNode
}

/**
 * Una pantalla con un lienzo: el dibujo, el panel de la derecha y la barra del tiempo. Uno al lado del otro si caben; si
 * no, uno debajo del otro, y se desplazan con la barra del tiempo a la vista.
 */
export function MarcoLienzo({ nombre, crece, dibujo, titular, controles, debajo, leyenda, etiquetaPanel, panel, tiempo }: Props) {
  return (
    <div className="@container/marco flex flex-col gap-3 md:h-full">
      <div className="flex min-h-0 flex-1 flex-col gap-3 @min-[54rem]/marco:flex-row md:@max-[54rem]/marco:overflow-y-auto">
        <section aria-label={nombre} className="@container/lienzo relative flex min-h-0 min-w-0 flex-none flex-col @min-[54rem]/marco:flex-1">
          <div className={cn('red-lienzo relative isolate min-h-0 overflow-hidden rounded-2xl border border-borde', crece ? '@min-[54rem]/marco:overflow-y-auto' : 'h-[clamp(26rem,56dvh,34rem)] @min-[54rem]/marco:h-auto @min-[54rem]/marco:flex-1')}>
            {dibujo}
            {/* El dibujo se apaga hacia arriba y hacia abajo: lo que va escrito encima se lee siempre. */}
            {!crece && (
              <>
                <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-linear-to-b from-lienzo via-lienzo/70 to-transparent" aria-hidden />
                <div className="pointer-events-none absolute top-0 left-0 h-40 w-[min(48rem,100%)] bg-[radial-gradient(farthest-side_at_0_0,var(--lienzo)_45%,transparent)]" aria-hidden />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-linear-to-t from-lienzo/90 to-transparent" aria-hidden />
              </>
            )}
            <div className="pointer-events-none relative flex items-start justify-between gap-x-4 gap-y-3 px-4 py-3.5 @max-[40rem]/lienzo:flex-col">
              <div className="max-w-xl min-w-0">{titular}</div>
              <div className="pointer-events-auto flex shrink-0 items-center gap-2">{controles}</div>
            </div>
            {debajo}
          </div>
          {/* Sobre el dibujo si hay sitio; si no, debajo. */}
          {leyenda && <div className={cn('pointer-events-none px-1 pt-2.5', !crece && '@min-[40rem]/lienzo:absolute @min-[40rem]/lienzo:bottom-3.5 @min-[40rem]/lienzo:left-4 @min-[40rem]/lienzo:max-w-[calc(100%-11rem)] @min-[40rem]/lienzo:p-0')}>{leyenda}</div>}
        </section>
        <aside aria-label={etiquetaPanel} className="flex flex-none flex-col overflow-hidden rounded-2xl border border-borde bg-superficie shadow-tarjeta @min-[54rem]/marco:min-h-0 @min-[54rem]/marco:w-88 @min-[96rem]/marco:w-96">
          {panel}
        </aside>
      </div>
      <div className="max-md:sticky max-md:bottom-[4.75rem] max-md:z-10">{tiempo}</div>
    </div>
  )
}
