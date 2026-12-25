import { useId, type ReactNode } from 'react'

import { miles } from '@/dominio/texto'
import { cn } from '@/lib/utils'

interface Props {
  titulo: string
  /** Qué tienen en común, en una frase. */
  detalle?: ReactNode
  cuenta?: number
  /** Va a la derecha, en lugar de la cuenta. */
  accion?: ReactNode
  className?: string
  children: ReactNode
}

/** Un bloque de una lista larga: su nombre, por qué van juntos y cuántos son. */
export function Grupo({ titulo, detalle, cuenta, accion, className, children }: Props) {
  const id = useId()
  return (
    <section aria-labelledby={id} className={className}>
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 id={id}>{titulo}</h2>
          {detalle && <p className="text-sm text-texto-suave">{detalle}</p>}
        </div>
        {accion ?? (cuenta !== undefined && <span className={cn('cifra shrink-0 rounded-md border border-borde bg-superficie px-2 py-0.5 text-sm font-medium text-texto-suave')}>{miles(cuenta)}</span>)}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  )
}
