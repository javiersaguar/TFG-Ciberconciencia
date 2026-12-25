import { Search } from 'lucide-react'
import type { ComponentProps } from 'react'

import { cn } from '@/lib/utils'

import { CAMPO } from './clases'

interface Props extends Omit<ComponentProps<'input'>, 'onChange'> {
  etiqueta: string
  valor: string
  alEscribir: (texto: string) => void
}

export function Buscador({ etiqueta, valor, alEscribir, className, ...resto }: Props) {
  return (
    <label className={cn('relative block', className)}>
      <span className="sr-only">{etiqueta}</span>
      <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-texto-suave" aria-hidden />
      <input type="search" value={valor} onChange={(e) => alEscribir(e.target.value)} className={cn(CAMPO, 'pl-9')} {...resto} />
    </label>
  )
}
