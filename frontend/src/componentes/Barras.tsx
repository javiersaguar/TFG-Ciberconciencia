import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router'

import { miles } from '@/dominio/texto'
import { cn } from '@/lib/utils'

export interface FilaBarra {
  clave: string
  nombre: ReactNode
  valor: number
  /** Adónde lleva la fila. */
  a?: string
  /** El color de la barra, si significa algo. */
  clase?: string
}

interface Props {
  etiqueta: string
  filas: readonly FilaBarra[]
  formato?: (n: number) => string
  className?: string
}

/** Cantidades que se comparan entre sí: el nombre, su barra y la cifra. Si no cabe, la barra pasa debajo del nombre. */
export function Barras({ etiqueta, filas, formato = miles, className }: Props) {
  const mayor = Math.max(1, ...filas.map((f) => f.valor))
  const fila = (f: FilaBarra, i: number) => (
    <>
      <span className="min-w-0 truncate" title={typeof f.nombre === 'string' ? f.nombre : undefined}>
        {f.nombre}
      </span>
      <span aria-hidden className="order-last col-span-full pb-1.5 @md:order-none @md:col-span-1 @md:pb-0">
        <span
          className={cn('barra-ancha block h-2 min-w-0.5 rounded-full', f.clase ?? 'bg-calor-4')}
          style={{ width: `${(f.valor / mayor) * 100}%`, '--i': Math.min(i, 8) } as CSSProperties}
        />
      </span>
      <span className="cifra text-right font-medium">{formato(f.valor)}</span>
    </>
  )
  const rejilla = 'col-span-full grid grid-cols-subgrid items-center'
  return (
    <div className={cn('@container', className)}>
      <ul aria-label={etiqueta} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 text-sm @md:grid-cols-[minmax(0,46%)_minmax(0,1fr)_auto]">
        {filas.map((f, i) => (
          <li key={f.clave} className={cn(rejilla, !f.a && 'min-h-8 py-1')}>
            {f.a ? (
              <Link to={f.a} className={cn(rejilla, '-mx-2 min-h-8 rounded-md px-2 py-1 hover:bg-superficie-alterna')}>
                {fila(f, i)}
              </Link>
            ) : (
              fila(f, i)
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
