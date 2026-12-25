/** Todo el ataque en una tira: dónde se concentra y qué parte se está viendo. La ventana se mueve y se estira. */
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'

import type { AlertaSuelta } from '@/dominio/actividad'

import { barras, dentro, escala, RANGO_MINIMO, type Rango } from './linea'

const ALTO = 34
const ASA = 9

interface Props {
  alertas: readonly AlertaSuelta[]
  rango: Rango
  total: Rango
  /** Mientras se arrastra. */
  alMover: (r: Rango) => void
  alFijar: () => void
}

export function Contexto({ alertas, rango, total, alMover, alFijar }: Props) {
  const marco = useRef<HTMLDivElement>(null)
  const [ancho, setAncho] = useState(0)
  useEffect(() => {
    const vigia = new ResizeObserver(([entrada]) => setAncho(entrada.contentRect.width))
    if (marco.current) vigia.observe(marco.current)
    return () => vigia.disconnect()
  }, [])
  const columnas = useMemo(() => {
    const suma = new Map<number, number>()
    for (const b of barras(alertas, total, ancho, 4)) suma.set(b.x, (suma.get(b.x) ?? 0) + b.alertas.length)
    return [...suma]
  }, [alertas, total, ancho])
  const maximo = Math.max(1, ...columnas.map(([, n]) => n))
  const { x, ms } = escala(total, ancho)
  const [a, b] = [x(rango.desde), x(rango.hasta)]

  const [agarre, setAgarre] = useState<{ que: 'mover' | 'desde' | 'hasta'; en: number; de: Rango }>()
  const donde = (ev: PointerEvent<HTMLElement>) => Math.min(Math.max(ev.clientX - ev.currentTarget.getBoundingClientRect().left, 0), ancho)

  function alPulsar(ev: PointerEvent<HTMLElement>) {
    if (ev.button !== 0) return
    ev.currentTarget.setPointerCapture(ev.pointerId)
    const px = donde(ev)
    if (Math.abs(px - a) <= ASA) return setAgarre({ que: 'desde', en: px, de: rango })
    if (Math.abs(px - b) <= ASA) return setAgarre({ que: 'hasta', en: px, de: rango })
    if (px > a && px < b) return setAgarre({ que: 'mover', en: px, de: rango })
    // Fuera de la ventana: viene hasta el puntero y se queda agarrada.
    const medio = (rango.hasta - rango.desde) / 2
    const nuevo = dentro({ desde: ms(px) - medio, hasta: ms(px) + medio }, total)
    alMover(nuevo)
    setAgarre({ que: 'mover', en: px, de: nuevo })
  }
  function alArrastrar(ev: PointerEvent<HTMLElement>) {
    if (!agarre) return
    const { que, de } = agarre
    const salto = ms(donde(ev)) - ms(agarre.en)
    if (que === 'mover') return alMover(dentro({ desde: de.desde + salto, hasta: de.hasta + salto }, total))
    if (que === 'desde') return alMover({ desde: Math.max(total.desde, Math.min(de.desde + salto, de.hasta - RANGO_MINIMO)), hasta: de.hasta })
    alMover({ desde: de.desde, hasta: Math.min(total.hasta, Math.max(de.hasta + salto, de.desde + RANGO_MINIMO)) })
  }
  function alSoltar() {
    if (!agarre) return
    setAgarre(undefined)
    alFijar()
  }

  return (
    <div ref={marco} aria-hidden className="relative cursor-grab touch-none rounded-lg bg-superficie-alterna select-none active:cursor-grabbing" style={{ height: ALTO }} onPointerDown={alPulsar} onPointerMove={alArrastrar} onPointerUp={alSoltar} onPointerCancel={alSoltar}>
      <svg width={ancho} height={ALTO} className="absolute inset-0 rounded-lg">
        {columnas.map(([px, n]) => {
          const h = 3 + ((ALTO - 9) * Math.sqrt(n)) / Math.sqrt(maximo)
          return <rect key={px} x={px} y={ALTO - 3 - h} width={3} height={h} rx={1} className="fill-texto-suave/60" />
        })}
        <rect x={0} width={Math.max(0, a)} height={ALTO} className="fill-superficie/70" />
        <rect x={b} width={Math.max(0, ancho - b)} height={ALTO} className="fill-superficie/70" />
        <rect x={a + 0.75} y={0.75} width={Math.max(4, b - a - 1.5)} height={ALTO - 1.5} rx={7} className="fill-acento/8 stroke-acento" strokeWidth={1.5} />
        <rect x={a - 1.5} y={ALTO / 2 - 7} width={5} height={14} rx={2.5} className="fill-acento" />
        <rect x={b - 3.5} y={ALTO / 2 - 7} width={5} height={14} rx={2.5} className="fill-acento" />
      </svg>
    </div>
  )
}
