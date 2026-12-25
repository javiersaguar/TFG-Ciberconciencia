/**
 * La barra del flujo: pararlo, volver a empezar, ir más deprisa y una cinta con el último minuto, una marca por alerta.
 * Pulsar una marca la abre. La cinta y el reloj se mueven sin pasar por React.
 */
import { Pause, Play, RotateCcw } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'

import { Boton } from '@/componentes/Boton'
import { useMovimientoReducido } from '@/componentes/datos/useMovimientoReducido'
import { cn } from '@/lib/utils'

import { Barrita } from './Barrita'
import { VENTANA_MS, type Alerta } from './flujo'
import { horaLocal } from './hora'
import type { RelojFlujo } from './useRelojFlujo'

interface Props {
  reloj: RelojFlujo
  /** Todas las del último minuto. */
  alertas: readonly Alerta[]
  /** Las que pasan los filtros: las demás se ven apagadas. */
  visibles: readonly Alerta[]
  elegida?: string
  alElegir: (a: Alerta) => void
}

export function BarraFlujo({ reloj: { tiempo, reloj, origen, enMarcha, velocidad, alternar, cambiarVelocidad, reiniciar }, alertas, visibles, elegida, alElegir }: Props) {
  const quieto = useMovimientoReducido()
  const cinta = useRef<HTMLDivElement>(null)
  const hora = useRef<HTMLParagraphElement>(null)

  useLayoutEffect(() => {
    let cuadro = 0
    const pintar = () => {
      // Con movimiento reducido la cinta no se desliza: da un paso con cada alerta.
      if (cinta.current) cinta.current.style.transform = `translateX(${(-(quieto ? tiempo : reloj.current) / VENTANA_MS) * 100}%)`
      const texto = horaLocal(origen + reloj.current)
      if (hora.current && hora.current.textContent !== texto) hora.current.textContent = texto
      if (enMarcha) cuadro = requestAnimationFrame(pintar)
    }
    pintar()
    return () => cancelAnimationFrame(cuadro)
  }, [enMarcha, origen, quieto, reloj, tiempo])

  const encendidas = new Set(visibles.map((a) => a.id))
  return (
    <div role="group" aria-label="Flujo de alertas" className="flex items-center gap-x-4 gap-y-1 rounded-2xl border border-borde bg-superficie px-3 py-1.5 shadow-tarjeta max-md:flex-wrap">
      <div className="flex items-center gap-1.5">
        <Boton tono="principal" onClick={alternar} className="min-w-32">
          {enMarcha ? <Pause aria-hidden /> : <Play aria-hidden />}
          {enMarcha ? 'Pausar' : 'Reanudar'}
        </Boton>
        <Boton tamano="icono" tono="neutro" aria-label="Reiniciar" title="Reiniciar" onClick={reiniciar}>
          <RotateCcw aria-hidden />
        </Boton>
        <Boton tamano="icono" tono="neutro" className="cifra text-sm" aria-label={`Velocidad ×${velocidad}. Cambiar`} title="Velocidad" onClick={cambiarVelocidad}>
          ×{velocidad}
        </Boton>
      </div>
      <p ref={hora} className="cifra w-20 text-lg font-semibold tracking-tight max-md:ml-auto max-md:text-right" title="Hora del flujo" />
      {/* Para el teclado, las mismas alertas están en la lista de al lado. */}
      <div className="flex min-w-0 flex-1 items-end gap-2.5 max-md:w-full max-md:flex-none" aria-hidden>
        <span className="pb-0.5 text-xs whitespace-nowrap text-texto-suave">Hace 1 min</span>
        <div className="mundo-cinta relative h-13 min-w-0 flex-1 overflow-hidden">
          <div ref={cinta} className="absolute inset-0">
            {alertas.map((a) => (
              <button key={a.id} type="button" tabIndex={-1} title={a.titulo} onClick={() => alElegir(a)} className="mundo-marca" style={{ left: `${100 + (a.sale / VENTANA_MS) * 100}%` }}>
                <Barrita nivel={a.nivel} className={cn(a.id === elegida && 'outline-2 outline-offset-2 outline-acento', !encendidas.has(a.id) && 'opacity-20')} />
              </button>
            ))}
          </div>
        </div>
        <span className="pb-0.5 text-xs text-texto-suave">Ahora</span>
      </div>
    </div>
  )
}
