/** El ataque de principio a fin. Pulsar un momento lleva la red a esa hora; al mover el tiempo, la lista lo sigue. */
import { ArrowRight } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Link } from 'react-router'

import { ENLACE } from '@/componentes/clases'
import { useMovimientoReducido } from '@/componentes/datos/useMovimientoReducido'
import { ICONO_TEMA } from '@/componentes/temas'
import type { Hito } from '@/dominio/relato'
import { hora } from '@/dominio/texto'
import { useEnlace } from '@/estado/useCaso'
import { cn } from '@/lib/utils'

interface Props {
  hitos: readonly Hito[]
  actual?: Hito
  alIr: (t: number) => void
}

export function Historia({ hitos, actual, alIr }: Props) {
  const enlace = useEnlace()
  const lista = useRef<HTMLOListElement>(null)
  const quieto = useMovimientoReducido()
  const abierta = useRef(false)
  const id = actual?.id
  // Solo se desplaza el panel, nunca la página: en el móvil la lista está debajo de la red y se la llevaría. Y solo si
  // el momento actual no se ve entero.
  useEffect(() => {
    const fila = lista.current?.querySelector<HTMLElement>('[aria-current="step"]')
    const panel = lista.current?.closest<HTMLElement>('[data-desplaza]')
    const primera = !abierta.current
    abierta.current = true
    if (!fila || !panel || panel.scrollHeight <= panel.clientHeight) return
    const [f, p] = [fila.getBoundingClientRect(), panel.getBoundingClientRect()]
    if (f.top >= p.top && f.bottom <= p.bottom) return
    panel.scrollTo({ top: f.top - p.top + panel.scrollTop - panel.clientHeight / 3, behavior: primera || quieto ? 'auto' : 'smooth' })
  }, [id, quieto])

  return (
    <>
      <ol ref={lista} className="-mx-2">
        {hitos.map((h) => {
          const esActual = h === actual
          const pasado = actual !== undefined && h.desde <= actual.desde
          const Icono = ICONO_TEMA[h.tema]
          return (
            <li key={h.id} aria-current={esActual ? 'step' : undefined} className={cn('rounded-lg transition-colors duration-200', esActual && 'bg-acento-suave')}>
              <button type="button" onClick={() => alIr(h.desde)} className={cn('grid w-full cursor-pointer grid-cols-[1.125rem_minmax(0,1fr)] gap-x-3 rounded-lg px-2 py-2 text-left', !esActual && 'hover:bg-superficie-alterna')}>
                <Icono className={cn('mt-[0.2rem] size-[1.125rem]', pasado ? 'text-peligro' : 'text-texto-suave opacity-70')} strokeWidth={2} aria-hidden />
                <span className="min-w-0">
                  <span className={cn('block font-medium', !pasado && 'text-texto-suave')}>{h.frase}</span>
                  <span className="block text-sm text-texto-suave">
                    <span className="cifra">{hora(h.desde)}</span> en {h.equipo}
                    {!pasado && ', después'}
                  </span>
                </span>
              </button>
              {esActual && (
                <div className="grid gap-1.5 pr-3 pb-3 pl-[2.375rem] text-sm">
                  {h.porque && <p className="text-pretty">{h.porque}</p>}
                  <Link to={enlace('/incidentes', { id: h.incidentes[0] })} className={cn(ENLACE, 'inline-flex w-fit items-center gap-1')}>
                    Ver su incidente
                    <ArrowRight className="size-3.5" aria-hidden />
                  </Link>
                </div>
              )}
            </li>
          )
        })}
      </ol>
      <p className="mt-4 text-sm text-texto-suave">
        Son los momentos con más peso.{' '}
        <Link to={enlace('/cronologia')} className={ENLACE}>
          Ver todas las alertas
        </Link>
      </p>
    </>
  )
}
