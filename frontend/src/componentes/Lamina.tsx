import { useId, type ReactNode } from 'react'

import { cn } from '@/lib/utils'

interface Props {
  titulo: string
  id?: string
  detalle?: ReactNode
  /** A la derecha del título. */
  accion?: ReactNode
  className?: string
  children: ReactNode
}

/** Un gráfico o una tabla con su título y, si hace falta, cómo se lee. */
export function Lamina({ titulo, id, detalle, accion, className, children }: Props) {
  const suyo = useId()
  return (
    <section aria-labelledby={id ?? suyo} className={cn('min-w-0 rounded-2xl border border-borde bg-superficie p-4 shadow-tarjeta sm:p-5', className)}>
      <div className="flex items-start justify-between gap-4 max-sm:flex-col max-sm:gap-3">
        <div className="min-w-0">
          <h3 id={id ?? suyo}>{titulo}</h3>
          {detalle && <p className="mt-0.5 max-w-[70ch] text-pretty text-texto-suave">{detalle}</p>}
        </div>
        {accion && <div className="max-w-full shrink-0">{accion}</div>}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  )
}
