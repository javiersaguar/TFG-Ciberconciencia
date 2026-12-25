/** Las piezas que repiten las pestañas del panel. */
import { ChevronRight, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

/** Un apartado del panel. */
export function Bloque({ titulo, accion, className, children }: { titulo: ReactNode; accion?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={cn('not-first:mt-6', className)}>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 className="text-base">{titulo}</h2>
        {accion}
      </div>
      {children}
    </section>
  )
}

interface PropsFila {
  icono: LucideIcon
  /** El color del icono. */
  tinta: string
  titulo: ReactNode
  detalle?: ReactNode
  alPulsar: () => void
}

/** Un equipo en una lista: al pulsarlo se abre su ficha. */
export function FilaEquipo({ icono: Icono, tinta, titulo, detalle, alPulsar }: PropsFila) {
  return (
    <li>
      <button type="button" onClick={alPulsar} className="group -mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-superficie-alterna">
        <Icono className={cn('size-[1.125rem] shrink-0', tinta)} strokeWidth={2} aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{titulo}</span>
          {detalle && <span className="block truncate text-sm text-texto-suave">{detalle}</span>}
        </span>
        <ChevronRight className="size-4 shrink-0 text-texto-suave opacity-60 transition-transform duration-150 ease-suave group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden />
      </button>
    </li>
  )
}

interface PropsCasilla {
  nombre: string
  nota?: string
  marcada: boolean
  alCambiar: () => void
}

export function Casilla({ nombre, nota, marcada, alCambiar }: PropsCasilla) {
  return (
    <label className="-mx-2 flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-superficie-alterna">
      <input type="checkbox" checked={marcada} onChange={alCambiar} className="size-4 shrink-0 cursor-pointer accent-acento" />
      <span className="min-w-0 flex-1 truncate font-medium">{nombre}</span>
      {nota && <span className="shrink-0 text-sm text-texto-suave">{nota}</span>}
    </label>
  )
}
