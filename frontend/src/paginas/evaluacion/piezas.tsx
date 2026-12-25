/** Las piezas que se repiten en los resultados: las cifras con su intervalo y lo que falta por medir. */
import { CircleDashed } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'

import { decimal, type Medida } from '@/dominio/evaluacion'
import { cn } from '@/lib/utils'

/** Datos sueltos, cada uno en su frase. */
export function Datos({ children }: { children: ReactNode }) {
  return <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(15rem,100%),1fr))] gap-x-8 gap-y-3 text-pretty [&_strong]:font-semibold">{children}</ul>
}

export function Falta({ children }: { children: ReactNode }) {
  return (
    <p className="flex max-w-[80ch] items-start gap-2.5 text-pretty text-texto-suave">
      <CircleDashed className="mt-1 size-4 shrink-0" aria-hidden />
      <span>
        <strong className="font-semibold text-texto">Falta por medir.</strong> {children}
      </span>
    </p>
  )
}

/** Las rayas verticales y los números de una escala, comunes a todas sus filas. */
interface Escala {
  escala?: readonly [number, number]
  marcas?: readonly number[]
  /** Un valor con el que comparar, como acertar al azar. */
  referencia?: { valor: number; texto: string }
  comoTexto?: (v: number) => string
  /** Los números del eje, si van con otro formato. */
  comoMarca?: (v: number) => string
}

// La columna de los nombres mide lo mismo en todos los gráficos de la página, salvo que el gráfico sea estrecho
const FILAS = 'grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 sm:grid-cols-[auto_minmax(0,1fr)_auto] @xl:grid-cols-[14rem_minmax(0,1fr)_auto]'
const FILA = 'col-span-full grid grid-cols-subgrid items-center'
const GRAFICO = 'relative h-9 max-sm:order-last max-sm:col-span-full max-sm:h-6'

const posicion = ([min, max]: readonly [number, number]) => (v: number) => `${((Math.min(max, Math.max(min, v)) - min) / (max - min)) * 100}%`

function Eje({ escala = [0, 1], marcas = [0, 0.25, 0.5, 0.75, 1], referencia, comoTexto = decimal, comoMarca = comoTexto }: Escala) {
  const x = posicion(escala)
  return (
    <li aria-hidden className={cn('cifra relative mt-1 text-xs text-texto-suave max-sm:col-span-full sm:col-start-2', referencia ? 'h-9' : 'h-5')}>
      {marcas.map((m) => (
        <span key={m} className={cn('absolute top-0 whitespace-nowrap', m === escala[0] ? '' : m === escala[1] ? '-translate-x-full' : '-translate-x-1/2')} style={{ left: x(m) }}>
          {comoMarca(m)}
        </span>
      ))}
      {referencia && (
        <span className="absolute top-4 -translate-x-1/2 whitespace-nowrap" style={{ left: x(referencia.valor) }}>
          {referencia.texto}
        </span>
      )}
    </li>
  )
}

interface PropsIntervalos extends Escala {
  titulo: string
  filas: readonly {
    nombre: string
    /** Sin valor, solo se pinta el intervalo. */
    medida: { valor: number | null; ic: Medida['ic'] }
    /** La que se usa. */
    elegida?: boolean
    /** Lo que se lee a la derecha, si no es la cifra y su intervalo. */
    texto?: ReactNode
  }[]
}

/** Un punto por cifra y una raya con su intervalo del 95 %, todas en la misma escala. */
export function Intervalos({ titulo, filas, ...eje }: PropsIntervalos) {
  const { escala = [0, 1], referencia, comoTexto = decimal } = eje
  const x = posicion(escala)
  return (
    <figure className="@container">
      <figcaption className="sr-only">{titulo}</figcaption>
      <ul className={FILAS}>
        {filas.map((f, i) => (
          <li key={f.nombre} className={FILA}>
            <span className={cn('min-w-0 py-1', f.elegida ? 'font-semibold' : 'text-texto-suave')}>{f.nombre}</span>
            <span aria-hidden className={GRAFICO}>
              <span className="absolute inset-x-0 top-1/2 h-px bg-borde" />
              {referencia && <span className="absolute inset-y-0 w-px bg-borde-fuerte" style={{ left: x(referencia.valor) }} />}
              {f.medida.ic && (
                <span
                  className={cn('barra-ancha absolute top-1/2 h-[5px] -translate-y-1/2 rounded-full', f.elegida ? 'bg-calor-3' : 'bg-calor-2')}
                  style={{ left: x(f.medida.ic[0]), right: `calc(100% - ${x(f.medida.ic[1])})`, '--i': i } as CSSProperties}
                />
              )}
              {f.medida.valor !== null && <Punto x={x(f.medida.valor)} elegido={f.elegida} />}
            </span>
            <span className="cifra text-right text-sm whitespace-nowrap text-texto-suave">
              {f.texto ?? (
                <>
                  {f.medida.valor !== null && <strong className="text-base font-semibold text-texto">{comoTexto(f.medida.valor)}</strong>}
                  {f.medida.ic && <span className="ml-2">{comoTexto(f.medida.ic[0])} a {comoTexto(f.medida.ic[1])}</span>}
                </>
              )}
            </span>
          </li>
        ))}
        <Eje {...eje} />
      </ul>
    </figure>
  )
}

const Punto = ({ x, elegido }: { x: string; elegido: boolean | undefined }) => (
  <span className={cn('absolute top-1/2 size-3 -translate-1/2 rounded-full ring-2 ring-superficie', elegido ? 'bg-acento' : 'bg-borde-fuerte')} style={{ left: x }} />
)

interface PropsPesas extends Escala {
  titulo: string
  /** Qué es el punto gris y qué el azul. */
  claves: readonly [string, string]
  filas: readonly { nombre: string; valores: readonly [number, number] }[]
}

/** Dos puntos por fila y la raya que los une: cuánto cambia de uno a otro. */
export function Pesas({ titulo, claves, filas, ...eje }: PropsPesas) {
  const { escala = [0, 1], referencia, comoTexto = decimal } = eje
  const x = posicion(escala)
  return (
    <figure className="@container">
      <figcaption className="sr-only">{titulo}</figcaption>
      <Leyenda claves={[{ texto: claves[0], clase: 'rounded-full bg-borde-fuerte' }, { texto: claves[1], clase: 'rounded-full bg-acento' }]} />
      <ul className={cn(FILAS, 'mt-2')}>
        {filas.map((f, i) => {
          const [a, b] = f.valores
          return (
            <li key={f.nombre} className={FILA}>
              <span className="min-w-0 py-1">{f.nombre}</span>
              <span aria-hidden className={GRAFICO}>
                <span className="absolute inset-x-0 top-1/2 h-px bg-borde" />
                {referencia && <span className="absolute inset-y-0 w-px bg-borde-fuerte" style={{ left: x(referencia.valor) }} />}
                <span
                  className="barra-ancha absolute top-1/2 h-[5px] -translate-y-1/2 bg-calor-3"
                  style={{ left: x(Math.min(a, b)), right: `calc(100% - ${x(Math.max(a, b))})`, '--i': i } as CSSProperties}
                />
                <Punto x={x(a)} elegido={false} />
                <Punto x={x(b)} elegido />
              </span>
              <span className="cifra text-right text-sm whitespace-nowrap text-texto-suave">
                <span className="sr-only">{claves[0]}: </span>
                {comoTexto(a)}
                <span className="sr-only">. {claves[1]}: </span>
                <strong className="ml-3 text-base font-semibold text-texto">{comoTexto(b)}</strong>
              </span>
            </li>
          )
        })}
        <Eje {...eje} />
      </ul>
    </figure>
  )
}

/** Un cuadro por unidad: se ve cuántos son sin leer un eje. El texto de al lado dice lo mismo. */
export function Cuadros({ grupos }: { grupos: readonly { cuantos: number; clase: string }[] }) {
  return (
    <span aria-hidden className="flex flex-wrap gap-0.5">
      {grupos.flatMap((g, i) => Array.from({ length: g.cuantos }, (_, n) => <span key={`${i}-${n}`} className={cn('size-3.5 rounded-[3px]', g.clase)} />))}
    </span>
  )
}

/** Qué significa cada color. */
export function Leyenda({ claves, className }: { claves: readonly { texto: string; clase: string; cuenta?: number }[]; className?: string }) {
  return (
    <ul className={cn('flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-texto-suave', className)}>
      {claves.map((c) => (
        <li key={c.texto} className="flex items-center gap-1.5">
          <span aria-hidden className={cn('size-3.5 shrink-0 rounded-[3px]', c.clase)} />
          {c.texto}
          {c.cuenta !== undefined && <span className="cifra font-medium text-texto">{c.cuenta}</span>}
        </li>
      ))}
    </ul>
  )
}
