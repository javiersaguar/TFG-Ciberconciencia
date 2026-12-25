/**
 * La rueda vista desde arriba: lo mismo que en 3D, para el móvil, para quien la prefiere así y para los equipos sin
 * gráfica. Lo que se ha visto es un círculo, más grande cuantas más alertas tiene.
 */
import { useLayoutEffect, useRef, useState, type ComponentProps, type PointerEvent, type ReactNode, type RefObject } from 'react'

import { Mandos } from '@/componentes/Mandos'
import { cn } from '@/lib/utils'
import { useZoomLienzo } from '@/paginas/grafo/zoom'

import { DibujoRueda } from './DibujoRueda'
import type { Asiento, Rueda } from './rueda'
import { describirRueda, type VistaRueda } from './vista'

interface Props {
  rueda: Rueda
  vista: VistaRueda
  maximo: number
  nombre: (tecnica: string) => string
  elegida?: string
  alElegir: (tecnica: string) => void
  /** En el móvil: ocupa el ancho y no se mueve. */
  estrecha: boolean
  /** Lo que ocupa el titular, encima del dibujo. */
  arriba: number
  ampliar: ComponentProps<typeof Mandos>['ampliar']
}

export function RuedaPlana({ estrecha, arriba, ampliar, ...resto }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  // En las pruebas, que no maquetan, unas medidas en las que cabe todo.
  const [lado, setLado] = useState(600)
  useLayoutEffect(() => {
    const nodo = ref.current
    if (!nodo) return
    const medir = () => {
      if (nodo.clientWidth > 0) setLado(estrecha ? nodo.clientWidth : Math.max(240, Math.min(nodo.clientWidth - 96, nodo.clientHeight - arriba - 34)))
    }
    medir()
    const vigia = new ResizeObserver(medir)
    vigia.observe(nodo)
    return () => vigia.disconnect()
  }, [estrecha, arriba])
  const svg = useRef<SVGSVGElement>(null)
  const dibujo = <DibujoRueda {...resto} etiqueta={describirRueda(resto.vista)} lado={lado} ref={svg} />
  if (estrecha) {
    return (
      <div ref={ref} className="mx-auto mb-3 w-[calc(100%-1rem)] max-w-xl">
        <Senalable svg={svg} rueda={resto.rueda} nombre={resto.nombre} alElegir={resto.alElegir} className="relative">
          {dibujo}
        </Senalable>
      </div>
    )
  }
  return (
    <div ref={ref} className="absolute inset-0">
      <Movible arriba={arriba} ampliar={ampliar} svg={svg} {...resto}>
        {dibujo}
      </Movible>
    </div>
  )
}

function Movible({ arriba, ampliar, svg, rueda, nombre, alElegir, children }: { arriba: number; ampliar: Props['ampliar']; svg: RefObject<SVGSVGElement | null>; children: ReactNode } & Pick<Props, 'rueda' | 'nombre' | 'alElegir'>) {
  const marco = useRef<HTMLDivElement>(null)
  const { vista: zoom, arrastrando, acercar, alejar, restablecer } = useZoomLienzo(marco)
  return (
    <>
      <Senalable ref={marco} svg={svg} rueda={rueda} nombre={nombre} alElegir={alElegir} className={cn('absolute inset-0 touch-none overflow-hidden select-none', arrastrando && 'cursor-grabbing')}>
        <div className="absolute top-1/2 left-1/2" style={{ transform: `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.zoom})` }}>
          <div className="absolute" style={{ transform: `translate(-50%, -50%) translate(0, ${(arriba - 34) / 2}px)` }}>
            {children}
          </div>
        </div>
      </Senalable>
      <Mandos alAcercar={acercar} alAlejar={alejar} alEncuadrar={restablecer} encuadrar="Ver toda la rueda" ampliar={ampliar} />
    </>
  )
}

interface PropsSenalable extends Pick<Props, 'rueda' | 'nombre' | 'alElegir'> {
  svg: RefObject<SVGSVGElement | null>
  ref?: RefObject<HTMLDivElement | null>
  /** Las únicas que se pueden señalar. Sin él, todas. */
  soloDe?: readonly string[]
  className: string
  children: ReactNode
}

/** Señalar y elegir la técnica más cercana: cada punto solo es demasiado pequeño para acertarle. */
export function Senalable({ svg, rueda, nombre, alElegir, soloDe, ref, className, children }: PropsSenalable) {
  const [senal, setSenal] = useState<{ id: string; x: number; y: number }>()
  const pulsado = useRef({ x: 0, y: 0 })
  const cercana = (e: { clientX: number; clientY: number }): Asiento | undefined => {
    const matriz = svg.current?.getScreenCTM?.()
    if (!matriz) return undefined
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matriz.inverse())
    let mejor: { a: Asiento; d: number } | undefined
    for (const a of soloDe ? rueda.asientos.filter((x) => soloDe.includes(x.id)) : rueda.asientos) {
      const d = Math.hypot(a.x - p.x, a.z - p.y)
      if (d < (mejor?.d ?? 0.5)) mejor = { a, d }
    }
    return mejor?.a
  }
  const senalar = (e: PointerEvent<HTMLDivElement>) => {
    const a = e.buttons === 0 ? cercana(e) : undefined
    if (!a) return setSenal(undefined)
    if (a.id === senal?.id) return
    const p = new DOMPoint(a.x, a.z).matrixTransform(svg.current!.getScreenCTM()!)
    const caja = e.currentTarget.getBoundingClientRect()
    setSenal({ id: a.id, x: p.x - caja.left, y: p.y - caja.top })
  }
  return (
    <div
      ref={ref}
      className={cn(className, senal && 'cursor-pointer')}
      onPointerMove={senalar}
      onPointerLeave={() => setSenal(undefined)}
      onPointerDown={(e) => {
        pulsado.current = { x: e.clientX, y: e.clientY }
      }}
      onClick={(e) => {
        // Soltar después de arrastrar no es elegir.
        if (Math.hypot(e.clientX - pulsado.current.x, e.clientY - pulsado.current.y) > 6) return
        const a = cercana(e)
        if (a) alElegir(a.id)
      }}
    >
      {children}
      {senal && (
        <span className="pointer-events-none absolute top-0 left-0 z-1 rounded-md bg-texto px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-superficie shadow-flotante" style={{ transform: `translate(${senal.x}px, ${senal.y - 12}px) translate(-50%, -100%)` }} aria-hidden>
          {nombre(senal.id)}
        </span>
      )}
    </div>
  )
}
