import { useId, type ReactNode } from 'react'

import { cn } from '@/lib/utils'

interface Props {
  titulo: string
  /** A la derecha del título. */
  accion?: ReactNode
  className?: string
  children: ReactNode
}

/** Un grupo con título. Solo se usa cuando el marco ayuda a ver qué va junto; si no, basta con dejar aire. */
export function Panel({ titulo, accion, className, children }: Props) {
  const id = useId()
  return (
    <section aria-labelledby={id} className={cn('rounded-2xl border border-borde bg-superficie p-4 shadow-tarjeta', className)}>
      <div className="flex min-h-7 items-center justify-between gap-3">
        <h2 id={id}>{titulo}</h2>
        {accion}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  )
}
