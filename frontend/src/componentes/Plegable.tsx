import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

interface Props {
  titulo: ReactNode
  abierto?: boolean
  className?: string
  children: ReactNode
}

/** Un detalle que no hace falta para decidir, a un clic. Es el `<details>` del navegador: teclado y búsqueda incluidos. */
export function Plegable({ titulo, abierto, className, children }: Props) {
  return (
    <details open={abierto} className={cn('group', className)}>
      <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-md py-1 font-medium text-texto-suave select-none hover:text-texto [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-4 shrink-0 transition-transform duration-150 ease-suave group-open:rotate-90 motion-reduce:transition-none" aria-hidden />
        {titulo}
      </summary>
      <div className="pt-2 pl-[1.375rem]">{children}</div>
    </details>
  )
}
