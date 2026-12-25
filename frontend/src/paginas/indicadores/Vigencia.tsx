/**
 * Los indicadores que siguen valiendo, semana a semana, si no se renueva la lista. La línea sigue al ratón y también se
 * mueve con las flechas o con el dedo: por debajo es un control deslizante.
 */
import { useId, useState } from 'react'

import { Deslizador, SALIENTE } from '@/componentes/Deslizador'
import { Lamina } from '@/componentes/Lamina'
import { useAncho } from '@/componentes/useAncho'
import type { Indicadores } from '@/dominio/amenazas'
import { diaCorto, miles } from '@/dominio/texto'
import { cn } from '@/lib/utils'

import { fechaDe, marcasDeMes, vigencia, type ClaveCapa } from './vigencia'

const ALTO = 220
/** Sitio para las cifras del eje. */
const EJE = 60
const COLOR: Record<ClaveCapa, { area: string; muestra: string }> = {
  ficheros: { area: 'fill-calor-5', muestra: 'bg-calor-5' },
  dominios: { area: 'fill-calor-4', muestra: 'bg-calor-4' },
  direcciones: { area: 'fill-calor-2', muestra: 'bg-calor-2' },
}
const PASO = 20_000

export function Vigencia({ indicadores, className }: { indicadores: Indicadores; className?: string }) {
  const v = vigencia(indicadores)
  const [semana, setSemana] = useState(v.revisada)
  const [caja, medido] = useAncho<HTMLDivElement>()
  const recorte = useId()
  const ancho = Math.max(120, (medido || 640) - EJE)
  const ultima = v.total.length - 1
  const tope = Math.ceil(v.total[0] / PASO) * PASO
  const x = (s: number) => (s / ultima) * ancho
  const y = (n: number) => ALTO - (n / tope) * ALTO

  // Cada capa se apoya en la anterior: el borde de arriba de la última es el total.
  const suelos = v.capas.map((_, i) => v.total.map((_t, s) => v.capas.slice(0, i).reduce((n, c) => n + c.vivos[s], 0)))
  const area = (i: number) => {
    const arriba = v.capas[i].vivos.map((n, s) => `${x(s)} ${y(suelos[i][s] + n)}`)
    const abajo = suelos[i].map((n, s) => `${x(s)} ${y(n)}`).reverse()
    return `M${[...arriba, ...abajo].join('L')}Z`
  }
  const fecha = diaCorto(fechaDe(v, semana))

  return (
    <Lamina titulo="Cuántos seguirían valiendo sin renovar la lista" detalle="Cada tipo vale unos días desde que se vio. Mueve la línea para ver otra fecha." className={className}>
      <p className="cifra" aria-hidden>
        <span className="text-2xl font-semibold">{miles(v.total[semana])}</span> <span className="text-texto-suave">el {fecha}</span>
      </p>
      <div ref={caja} className="relative mt-3 rounded-lg has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-acento">
        <svg width={ancho + EJE} height={ALTO + 26} className="block max-w-full overflow-visible" aria-hidden>
          <clipPath id={recorte}>
            <rect width={ancho} height={ALTO} className="barra-ancha" />
          </clipPath>
          {[0, 0.5, 1].map((f) => (
            <g key={f} transform={`translate(0 ${y(tope * f)})`}>
              <line x1={EJE} x2={EJE + ancho} className="stroke-borde" />
              <text x={EJE - 8} dy="0.32em" textAnchor="end" className="cifra fill-texto-suave text-xs">
                {miles(tope * f)}
              </text>
            </g>
          ))}
          <g transform={`translate(${EJE} 0)`}>
            <g clipPath={`url(#${recorte})`}>
              {v.capas.map((c, i) => (
                <path key={c.clave} d={area(i)} className={cn('stroke-superficie stroke-[1.5]', COLOR[c.clave].area)} />
              ))}
            </g>
            {marcasDeMes(v).map((m, i) => (
              <text key={m.en} x={x(m.en)} y={ALTO + 18} textAnchor="middle" className={cn('cifra fill-texto-suave text-xs', ancho < 420 && i % 2 === 1 && 'hidden')}>
                {m.texto}
              </text>
            ))}
            <g style={{ transform: `translateX(${x(semana)}px)` }} className="transition-transform duration-150 ease-suave motion-reduce:transition-none">
              <line y1={-4} y2={ALTO} className="stroke-texto stroke-[1.5]" />
              <circle cy={y(v.total[semana])} r={5} className="fill-texto stroke-superficie stroke-2 transition-[cy] duration-150 ease-suave motion-reduce:transition-none" />
            </g>
          </g>
        </svg>
        <Deslizador
          etiqueta="Fecha"
          texto={`${fecha}: ${miles(v.total[semana])} siguen valiendo`}
          valor={semana}
          maximo={ultima}
          alMover={setSemana}
          alSalir={() => setSemana(v.revisada)}
          style={{ left: EJE - SALIENTE, width: ancho + SALIENTE * 2, height: ALTO }}
        />
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1.5 text-sm">
        {v.capas.map((c) => (
          <li key={c.clave} className="flex items-center gap-2">
            <span aria-hidden className={cn('size-3 shrink-0 rounded-[3px]', COLOR[c.clave].muestra)} />
            {c.nombre}
            <span className="cifra text-texto-suave">{c.dias} días</span>
            <span className="cifra min-w-[3.25rem] font-medium">{miles(c.vivos[semana])}</span>
          </li>
        ))}
      </ul>
    </Lamina>
  )
}
