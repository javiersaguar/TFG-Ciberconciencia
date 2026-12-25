/** Lo que se ve cuando no hay nada que enseñar: por qué, y qué se puede hacer. */
import { CloudOff, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

import { Boton } from './Boton'

interface Props {
  icono: LucideIcon
  titulo: string
  className?: string
  children?: ReactNode
}

export function Aviso({ icono: Icono, titulo, className, children }: Props) {
  return (
    <div className={cn('flex flex-col items-center gap-2 px-6 py-14 text-center', className)}>
      <Icono className="size-7 text-texto-suave" strokeWidth={1.6} aria-hidden />
      <p className="text-lg font-semibold">{titulo}</p>
      <div className="flex max-w-md flex-col items-center gap-4 text-texto-suave">{children}</div>
    </div>
  )
}

/** Un error de carga: dice qué ha pasado y deja reintentar. */
export function Fallo({ error, reintentar }: { error: Error; reintentar: () => void }) {
  return (
    <div role="alert">
      <Aviso icono={CloudOff} titulo="No se han podido cargar los datos">
        <p className="break-words">{error.message}</p>
        <Boton onClick={() => reintentar()}>Reintentar</Boton>
      </Aviso>
    </div>
  )
}
