/**
 * Una técnica en la matriz. El color dice cuánto hay; el número, cuánto exactamente. Sin color y con marco, la buscamos
 * y no ha saltado; con el marco a trazos, no la busca ninguna regla.
 */
import { ChevronDown } from 'lucide-react'

import type { EstadoTecnica, Tecnica } from '@/dominio/cobertura'
import { miles } from '@/dominio/texto'
import { cn } from '@/lib/utils'

import { claseCasilla } from './colores'
import { describir, nivelDeCalor, type Capa } from './logica'

interface Props {
  tecnica: Tecnica
  capa: Capa
  maximo: number
  elegida: string | undefined
  abierta: boolean
  alAlternar: () => void
  alElegir: (id: string) => void
}

export function Casilla({ tecnica: t, capa, maximo, elegida, abierta, alAlternar, alElegir }: Props) {
  return (
    <li>
      <div className={cn('relative flex rounded-lg border', claseCasilla(t.estado, nivelDeCalor(t[capa], maximo)), elegida === t.id && 'outline-2 outline-offset-1 outline-acento')}>
        <Dato t={t} capa={capa} elegida={elegida === t.id} alElegir={alElegir} className={cn('py-1.5', t.variantes.length > 0 && '[&>:first-child]:pr-5')} />
        {t.variantes.length > 0 && (
          <button
            type="button"
            aria-expanded={abierta}
            aria-label={`Variantes de ${t.nombre}`}
            title={`${t.variantes.length} variantes`}
            onClick={alAlternar}
            className="absolute top-0.5 right-0.5 flex size-6 cursor-pointer items-center justify-center rounded-md hover:bg-texto/10"
          >
            <ChevronDown className={cn('size-3.5 transition-transform duration-150 ease-suave motion-reduce:transition-none', abierta && 'rotate-180')} aria-hidden />
          </button>
        )}
      </div>
      {abierta && (
        <ul className="mt-1 ml-2.5 grid gap-1">
          {t.variantes.map((v) => (
            <li key={v.id} className={cn('flex rounded-md border', claseCasilla(v.estado, nivelDeCalor(v[capa], maximo)), elegida === v.id && 'outline-2 outline-offset-1 outline-acento')}>
              <Dato t={v} capa={capa} elegida={elegida === v.id} alElegir={alElegir} className="py-1" />
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}

interface PropsDato {
  t: { id: string; nombre: string; estado: EstadoTecnica; alertas: number; reglas: number }
  capa: Capa
  elegida: boolean
  alElegir: (id: string) => void
  className: string
}

function Dato({ t, capa, elegida, alElegir, className }: PropsDato) {
  return (
    <button type="button" data-tecnica={t.id} aria-label={describir(t)} aria-current={elegida || undefined} onClick={() => alElegir(t.id)} className={cn('min-w-0 flex-1 cursor-pointer scroll-mx-4 scroll-mt-16 scroll-mb-4 px-2 text-left', className)}>
      <span className="block text-xs font-medium break-words">{t.nombre}</span>
      <span className="mt-0.5 flex items-baseline justify-between gap-2 text-xs">
        <span className="font-mono">{t.id}</span>
        {t[capa] > 0 && <span className="cifra font-semibold">{miles(t[capa])}</span>}
      </span>
    </button>
  )
}
