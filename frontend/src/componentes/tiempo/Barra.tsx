/**
 * La barra del tiempo: los botones, el reloj y una línea por la que se arrastra para ir a cualquier momento.
 *
 * No sabe qué hay en cada momento. Un ataque real pone su perfil de alertas y sus incidentes (`LineaTiempo`); la
 * simulación, los pasos del atacante. Con las flechas del teclado se salta de un cambio al siguiente.
 */
import './tiempo.css'

import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'

import { Pista } from '@/componentes/Pista'
import { cn } from '@/lib/utils'

import { posicion } from './marcas'

export interface MarcaBarra {
  en: number
  /** Posición, de 0 a 1. */
  donde: number
  /** Qué hay ahí, para quien no ve la pista. */
  nombre: string
  pista: ReactNode
  className?: string
}

interface Props {
  etiqueta: string
  inicio: number
  fin: number
  valor: number
  /** El reloj. */
  texto: string
  detalle?: string
  extremos: readonly [string, string]
  marcas: readonly MarcaBarra[]
  /** Los momentos en los que cambia algo. */
  saltos: readonly number[]
  enMarcha: boolean
  /** Cada cuánto da un paso el reloj, en milisegundos: entre uno y otro, el mando se desliza. */
  tic?: number
  /** Al moverlo a mano se para: manda quien mira. */
  parar: () => void
  /** Mientras se arrastra. */
  alMover: (t: number) => void
  /** Al soltar y con cualquier otra forma de cambiarlo. */
  alFijar: (t: number) => void
  mandos: ReactNode
  /** Lo que se dibuja detrás de la línea. */
  fondo?: ReactNode
  className?: string
}

export function Barra({ etiqueta, inicio, fin, valor, texto, detalle, extremos, marcas, saltos, enMarcha, tic = 90, parar, alMover, alFijar, mandos, fondo, className }: Props) {
  const parte = posicion({ inicio, fin }, valor)

  function ir(t: number) {
    parar()
    alFijar(t)
  }
  function alPulsarTecla(ev: KeyboardEvent) {
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowUp') ir(saltos.find((t) => t > valor) ?? fin)
    else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowDown') ir(saltos.findLast((t) => t < valor) ?? inicio)
    else return
    ev.preventDefault()
  }

  return (
    <div role="group" aria-label={etiqueta} className={cn('flex items-center gap-x-4 gap-y-1 rounded-2xl border border-borde bg-superficie px-3 py-1.5 shadow-tarjeta max-md:flex-wrap', className)}>
      <div className="flex items-center gap-1.5">{mandos}</div>
      <p className="cifra w-20 text-lg font-semibold tracking-tight max-md:ml-auto max-md:text-right" title={detalle}>
        {texto}
      </p>
      <div className="flex min-w-0 flex-1 items-end gap-2 max-md:w-full max-md:flex-none">
        <span className="cifra pb-0.5 text-xs text-texto-suave" aria-hidden>
          {extremos[0]}
        </span>
        <div className={cn('linea-tiempo min-w-0 flex-1', enMarcha && 'linea-en-marcha')} style={{ '--tic': `${tic}ms` } as CSSProperties}>
          <input
            type="range"
            className="tiempo"
            min={inicio}
            max={fin}
            step="any"
            value={valor}
            aria-label="Momento que se mira"
            aria-valuetext={texto}
            onChange={(ev) => {
              parar()
              alMover(Number(ev.target.value))
            }}
            onPointerUp={(ev) => alFijar(Number(ev.currentTarget.value))}
            onKeyDown={alPulsarTecla}
            onKeyUp={(ev) => /^(Page|Home|End)/.test(ev.key) && alFijar(Number(ev.currentTarget.value))}
          />
          <div className="linea-campo" aria-hidden>
            {fondo}
            <div className="linea-pista">
              <div className="linea-hecho" style={{ transform: `scaleX(${parte})` }} />
            </div>
            <div className="linea-mando" style={{ transform: `translateX(${parte * 100}%)` }} />
          </div>
          {marcas.map((m) => (
            <Pista key={m.en} texto={m.pista}>
              <button
                type="button"
                className={cn('marca', m.en <= valor && 'marca-pasada', m.className)}
                style={{ '--donde': m.donde } as CSSProperties}
                aria-label={m.nombre}
                onClick={() => ir(m.en)}
              />
            </Pista>
          ))}
        </div>
        <span className="cifra pb-0.5 text-xs text-texto-suave" aria-hidden>
          {extremos[1]}
        </span>
      </div>
    </div>
  )
}
