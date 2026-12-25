/** Los equipos en una fila, cada uno con lo que le pasa. Al cambiar algo, cada carta pasa a su nuevo estado. */
import type { LucideIcon } from 'lucide-react'

import { cn } from '@/lib/utils'

import { ASPECTO, type EstadoVisible } from './estados'

interface Props {
  equipos: readonly { nombre: string; icono: LucideIcon; estado: EstadoVisible }[]
  className?: string
}

export function EquiposEstado({ equipos, className }: Props) {
  return (
    <ul className={cn('flex flex-wrap gap-2', className)}>
      {equipos.map(({ nombre, icono: Icono, estado }) => {
        const { icono: Marca, texto, carta, tinta } = ASPECTO[estado]
        return (
          <li key={nombre} className={cn('flex min-w-0 items-center gap-2.5 rounded-lg border py-1.5 pr-3 pl-2.5 transition-colors duration-200', carta)}>
            <Icono className={cn('size-4 shrink-0', tinta)} strokeWidth={1.8} aria-hidden />
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{nombre}</span>
              <span className={cn('flex items-center gap-1 text-xs', tinta)}>
                {Marca && <Marca className="size-3 shrink-0" aria-hidden />}
                {texto}
              </span>
            </span>
          </li>
        )
      })}
    </ul>
  )
}
