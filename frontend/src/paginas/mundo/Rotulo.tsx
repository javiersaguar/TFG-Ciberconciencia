import type { CSSProperties, Ref } from 'react'

import { cn } from '@/lib/utils'

import { partir } from './rotulos'
import type { Sitio } from './vista'

/** El nombre de un sitio, igual en el globo y en el mapa. Quien lo usa lo lleva a su sitio. */
export function Rotulo({ sitio, ref, className, style }: { sitio: Sitio; ref?: Ref<HTMLSpanElement>; className?: string; style: CSSProperties }) {
  const [nombre, resto] = partir(sitio.nombre)
  return (
    <span
      ref={ref}
      className={cn(
        'pointer-events-none absolute top-0 left-0 rounded-lg border bg-superficie/92 px-2 py-1 text-sm leading-tight font-semibold whitespace-nowrap shadow-tarjeta',
        sitio.clase === 'atacante' ? 'border-peligro/45' : 'border-borde',
        className,
      )}
      style={style}
      aria-hidden
    >
      {nombre}
      {resto && <span className="@max-[30rem]/lienzo:hidden">{resto}</span>}
      {sitio.rotulo?.cifra !== undefined && <span className="cifra ml-1.5 font-medium text-texto-suave">{sitio.rotulo.cifra}</span>}
    </span>
  )
}
