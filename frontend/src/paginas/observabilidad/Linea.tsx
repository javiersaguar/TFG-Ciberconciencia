import { useState, type PointerEvent } from 'react'

import type { Punto } from '@/dominio/cuadros'
import { horaCorta } from '@/dominio/texto'
import { cn } from '@/lib/utils'

import { masCercano } from './cuadros'
import './observabilidad.css'

export interface Serie {
  nombre: string
  puntos: readonly Punto[]
}

const TRAZO = ['stroke-(--chart-1)', 'stroke-(--chart-2)']
const FONDO = ['bg-(--chart-1)', 'bg-(--chart-2)']

/** Una medida en el tiempo. Al pasar por encima se lee el valor de ese momento; si no, el último. */
export function Linea({ titulo, series, formato }: { titulo: string; series: readonly Serie[]; formato: (n: number) => string }) {
  const [mirado, setMirado] = useState<number>()
  const llenas = series.filter((s) => s.puntos.length > 1)
  if (llenas.length === 0) {
    return (
      <figure>
        <figcaption className="text-sm text-texto-suave">{titulo}</figcaption>
        <p className="mt-1">Sin medidas</p>
      </figure>
    )
  }
  const [desde] = llenas[0].puntos[0]
  const [hasta] = llenas[0].puntos[llenas[0].puntos.length - 1]
  const mayor = Math.max(...llenas.flatMap((s) => s.puntos.map(([, v]) => v)))
  const x = (t: number) => ((t - desde) / (hasta - desde)) * 100
  const y = (v: number) => 96 - (mayor > 0 ? v / mayor : 0) * 88
  const en = mirado ?? hasta
  const seguir = (e: PointerEvent<HTMLDivElement>) => {
    const caja = e.currentTarget.getBoundingClientRect()
    setMirado(masCercano(llenas[0].puntos, desde + ((e.clientX - caja.left) / caja.width) * (hasta - desde))?.[0])
  }
  return (
    <figure className="flex min-w-0 flex-col">
      <figcaption className="text-sm text-texto-suave">{titulo}</figcaption>
      <dl className="mt-0.5 flex flex-wrap gap-x-4">
        {llenas.map((s, i) => (
          <div key={s.nombre} className="flex items-baseline gap-1.5">
            <dt className={cn('text-xs text-texto-suave', llenas.length === 1 && 'sr-only')}>
              <span aria-hidden className={cn('mr-1 inline-block h-0.5 w-3 translate-y-[-3px] rounded-full', FONDO[i])} />
              {s.nombre}
            </dt>
            <dd className={cn('cifra font-semibold', llenas.length === 1 && 'text-lg')}>{formato(masCercano(s.puntos, en)![1])}</dd>
          </div>
        ))}
      </dl>
      <div className="relative mt-auto touch-pan-y pt-2" onPointerMove={seguir} onPointerDown={seguir} onPointerLeave={() => setMirado(undefined)} aria-hidden>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="linea-descubre h-16 w-full">
          {llenas.map((s, i) => {
            const trazo = s.puntos.map(([t, v], n) => `${n ? 'L' : 'M'}${x(t).toFixed(2)},${y(v).toFixed(2)}`).join('')
            return (
              <g key={s.nombre}>
                {llenas.length === 1 && <path d={`${trazo}L100,100L0,100Z`} className="fill-calor-1" />}
                <path d={trazo} fill="none" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" className={TRAZO[i]} />
              </g>
            )
          })}
        </svg>
        {mirado !== undefined && <span className="absolute top-2 bottom-0 w-px bg-borde-fuerte" style={{ left: `${x(mirado)}%` }} />}
      </div>
      <p className="cifra relative mt-1 flex justify-between text-xs text-texto-suave" aria-hidden>
        <span className={cn(mirado !== undefined && 'opacity-0')}>{horaCorta(desde)}</span>
        <span className={cn(mirado !== undefined && 'opacity-0')}>{horaCorta(hasta)}</span>
        {mirado !== undefined && (
          <span className="absolute -translate-x-1/2" style={{ left: `clamp(1.2rem, ${x(mirado)}%, calc(100% - 1.2rem))` }}>
            {horaCorta(mirado)}
          </span>
        )}
      </p>
    </figure>
  )
}
