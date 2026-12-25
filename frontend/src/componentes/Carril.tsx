import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

import { useIndicador } from './useIndicador'

/** Una opción dentro del carril: la usan los enlaces del submenú y los botones de los filtros. */
export const OPCION_CARRIL =
  'relative flex h-[30px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 text-sm font-medium whitespace-nowrap text-texto-suave transition-colors duration-150 select-none hover:text-texto data-[elegido=true]:text-texto [&_svg]:size-3.5 [&_svg]:shrink-0'

/** La pista gris con la pastilla blanca que se desliza hasta lo elegido. */
export function Carril({ elegido, className, children }: { elegido: string | undefined; className?: string; children: ReactNode }) {
  const { pista, pastilla } = useIndicador<HTMLDivElement>(elegido)
  return (
    <div className={cn('max-w-full overflow-x-auto rounded-lg bg-superficie-hundida p-[3px] [scrollbar-width:none]', className)}>
      <div ref={pista} className="relative flex w-max min-w-full">
        <span aria-hidden className="pointer-events-none absolute inset-0 drop-shadow-[0_1px_1.5px_rgb(23_33_46/0.16)]">
          <span ref={pastilla} className="absolute inset-0 bg-superficie transition-[clip-path] duration-220 ease-suave motion-reduce:transition-none" />
        </span>
        {children}
      </div>
    </div>
  )
}
