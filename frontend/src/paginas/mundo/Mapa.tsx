/**
 * El mundo en plano: lo mismo que el globo, con el mundo entero a la vista. Para quien lo prefiere así y para los equipos
 * sin gráfica. Va solo a lo que hay que mirar, y se mueve con la rueda, arrastrando o con los botones.
 */
import { X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'

import { RELLENO_NIVEL } from '@/componentes/clases'
import { useMovimientoReducido } from '@/componentes/datos/useMovimientoReducido'
import { Mandos } from '@/componentes/Mandos'
import { NIVELES } from '@/dominio/incidente'
import { cn } from '@/lib/utils'
import { useZoomLienzo } from '@/paginas/grafo/zoom'

import { encuadrePlano, margenDe, mundoEntero, type VistaPlano } from './encuadres'
import { RASTRO_MS, VUELO_MS } from './flujo'
import { ALTO, ANCHO, caminoEnPlano, CONTORNO, enPlano, PAISES, recorrido, RETICULA } from './paises'
import { Rotulo } from './Rotulo'
import { anchoDe, colocar, porOrden, SEPARACION } from './rotulos'
import { describirMundo, describirTraza, type Sitio, type TonoTraza, type Traza, type VistaMundo } from './vista'

interface Props {
  vista: VistaMundo
  reloj: RefObject<number>
  enMarcha: boolean
  elegida?: string
  alElegir: (id: string) => void
  ampliar: { activo: boolean; alternar: () => void }
}

const TINTA: Record<TonoTraza, string> = {
  critical: 'text-sev-critica',
  high: 'text-sev-alta',
  medium: 'text-sev-media',
  low: 'text-sev-baja',
  informational: 'text-sev-info',
  ataque: 'text-sev-critica',
  cortada: 'text-(--linea-bloqueada)',
}

export function Mapa({ vista, reloj, enMarcha, elegida, alElegir, ampliar }: Props) {
  const marco = useRef<HTMLDivElement>(null)
  const quieto = useMovimientoReducido()
  const [hueco, setHueco] = useState({ ancho: ANCHO, alto: ALTO })
  const { vista: mano, arrastrando, acercar, alejar, restablecer } = useZoomLienzo(marco)
  /** Va solo a su sitio: con la rueda o arrastrando, en cambio, tiene que ir pegado a la mano. */
  const [vuela, setVuela] = useState(false)
  useEffect(() => {
    const nodo = marco.current
    if (!nodo) return
    const medir = () => {
      if (nodo.clientWidth === 0) return
      setVuela(false)
      setHueco({ ancho: nodo.clientWidth, alto: nodo.clientHeight })
    }
    medir()
    const vigia = new ResizeObserver(medir)
    vigia.observe(nodo)
    return () => vigia.disconnect()
  }, [])

  /** Lo que se miraba al pedir el mundo entero: hasta que cambie, se ve entero. */
  const [entero, setEntero] = useState<string>()
  const margen = margenDe(hueco.ancho)
  const mirado = encuadrePlano(vista, elegida, hueco, margen)
  const { clave } = mirado
  const sitio = entero === clave ? mundoEntero(hueco, margen) : mirado
  const [antes, setAntes] = useState(clave)
  if (antes !== clave) {
    setAntes(clave)
    setVuela(true)
    setEntero(undefined)
    restablecer()
  }
  const plano: VistaPlano = { escala: sitio.escala * mano.zoom, x: sitio.x * mano.zoom + mano.x, y: sitio.y * mano.zoom + mano.y }
  const animando = (hacer: () => void) => () => {
    setVuela(true)
    hacer()
  }
  const mirada = vista.trazas.find((t) => t.id === elegida)
  const conNombre = porOrden(vista.sitios)
  const lados = colocar(
    conNombre.map((s) => {
      const { x, y } = donde(enPlano(s), plano)
      return { id: s.id, x: x + hueco.ancho / 2, y: y + hueco.alto / 2, ancho: anchoDe(s, hueco.ancho), lado: s.rotulo!.lado }
    }),
    { ancho: hueco.ancho, margen },
  )

  return (
    <>
      <div
        ref={marco}
        onWheelCapture={() => setVuela(false)}
        onPointerDownCapture={() => setVuela(false)}
        className={cn('absolute inset-0 touch-pan-y overflow-hidden select-none md:touch-none', arrastrando ? 'cursor-grabbing' : 'cursor-grab', vuela && 'mundo-vuela')}
      >
        <div className="absolute top-1/2 left-1/2">
          <Fondo iluminados={vista.iluminados.join()} plano={plano} />
          <svg role="group" aria-label={describirMundo(vista)} width={1} height={1} className="absolute overflow-visible">
            <g className="mundo-va" style={{ transform: `translate(${plano.x}px, ${plano.y}px) scale(${plano.escala})` }}>
              <g transform={`translate(${-ANCHO / 2} ${-ALTO / 2})`}>
                {vista.trazas.map((t) => (
                  <Linea key={t.id} traza={t} escala={plano.escala} elegida={t.id === elegida} atenuada={Boolean(mirada) && t.id !== elegida} reloj={reloj} enMarcha={enMarcha} quieto={quieto} alElegir={alElegir} />
                ))}
              </g>
            </g>
            {vista.sitios.map((s) => (
              <Ciudad key={s.id} sitio={s} maximo={vista.maximo} plano={plano} senalada={mirada?.desde.id === s.id || mirada?.hasta.id === s.id} />
            ))}
            {vista.trazas.map((t) => (quieto || t.sale === undefined) && t.tono !== 'cortada' && <Punta key={t.id} traza={t} plano={plano} atenuada={Boolean(mirada) && t.id !== elegida} />)}
          </svg>
          {conNombre.map((s) => {
            const lado = lados.get(s.id)
            const sitio = `${enPantalla(enPlano(s), plano)} translate(${lado === 'izquierda' ? `calc(-100% - ${SEPARACION}px)` : `${SEPARACION}px`}, -50%)`
            return <Rotulo key={s.id} sitio={s} className={cn('mundo-va', !lado && 'opacity-0')} style={{ transform: sitio }} />
          })}
          {vista.trazas.map((t) => t.tono === 'cortada' && <Cruz key={t.id} traza={t} plano={plano} />)}
        </div>
      </div>
      <Mandos
        alAcercar={animando(acercar)}
        alAlejar={animando(alejar)}
        encuadrar="Ver todo el mundo"
        alEncuadrar={animando(() => {
          restablecer()
          setEntero(clave)
        })}
        ampliar={ampliar}
      />
    </>
  )
}

/** Océano, retícula y países, en una capa aparte: lo que se mueve encima no obliga a repintarlos. */
function Fondo({ iluminados, plano: { x, y, escala } }: { iluminados: string; plano: VistaPlano }) {
  const dibujo = useMemo(() => {
    const con = new Set(iluminados.split(','))
    return (
      <>
        <path d={CONTORNO} className="mundo-oceano" />
        <path d={RETICULA} className="mundo-reticula" />
        {PAISES.map((p, i) => (
          <path key={i} d={p.trazo} className={cn('mundo-pais', con.has(p.codigo) && 'mundo-pais-iluminado')} />
        ))}
      </>
    )
  }, [iluminados])
  return (
    <svg
      width={ANCHO}
      height={ALTO}
      viewBox={`0 0 ${ANCHO} ${ALTO}`}
      className="mundo-fondo mundo-va absolute max-w-none overflow-visible"
      strokeWidth={0.6 / Math.max(1, escala * 0.8)}
      style={{ transform: `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${escala})` }}
      aria-hidden
    >
      {dibujo}
    </svg>
  )
}

/** Dónde cae un punto del mapa en la pantalla, contado desde el centro del lienzo. */
const donde = ([px, py]: readonly [number, number], { x, y, escala }: VistaPlano) => ({ x: x + (px - ANCHO / 2) * escala, y: y + (py - ALTO / 2) * escala })
const enPantalla = (punto: readonly [number, number], plano: VistaPlano) => {
  const { x, y } = donde(punto, plano)
  return `translate(${x}px, ${y}px)`
}

function Cruz({ traza, plano }: { traza: Traza; plano: VistaPlano }) {
  return (
    <span className="mundo-va pointer-events-none absolute top-0 left-0 flex size-5 items-center justify-center rounded-full border border-borde-fuerte bg-superficie text-texto-suave" style={{ transform: `${enPantalla(recorrido(traza.desde, traza.hasta)(0.5), plano)} translate(-50%, -50%)` }} aria-hidden>
      <X className="size-3.5" strokeWidth={2.4} />
    </span>
  )
}

/** La punta de una traza que se queda, mirando hacia su destino. */
function Punta({ traza, plano, atenuada }: { traza: Traza; plano: VistaPlano; atenuada: boolean }) {
  const en = recorrido(traza.desde, traza.hasta)
  const [[ax, ay], fin] = [en(0.98), en(1)]
  const giro = (Math.atan2(fin[1] - ay, fin[0] - ax) * 180) / Math.PI
  return (
    <g className="mundo-va" style={{ transform: enPantalla(fin, plano) }} aria-hidden>
      <path d="M-15 -5.5 L-5 0 L-15 5.5 Z" transform={`rotate(${giro})`} fill="currentColor" className={cn('mundo-punta', TINTA[traza.tono], atenuada && 'opacity-25')} />
    </g>
  )
}

/** Un punto y, si le han llegado alertas, una columna con lo más grave abajo, como en el globo. Miden siempre lo mismo. */
function Ciudad({ sitio, maximo, plano, senalada }: { sitio: Sitio; maximo: number; plano: VistaPlano; senalada: boolean }) {
  const alto = 44 / Math.max(1, maximo)
  const tramos = NIVELES.map((n) => ({ n, h: (sitio.llegadas?.[n] ?? 0) * alto })).filter((t) => t.h > 0)
  const ciudad = sitio.clase === 'ciudad'
  return (
    <g className={cn('mundo-va', sitio.clase === 'atacante' ? 'text-sev-critica' : 'text-acento')} style={{ transform: enPantalla(enPlano(sitio), plano) }} aria-hidden>
      {tramos.map(({ n, h }, i) => (
        <rect key={n} x={-3.5} width={7} y={-6 - tramos.slice(0, i + 1).reduce((s, t) => s + t.h, 0)} height={h} className={RELLENO_NIVEL[n]} />
      ))}
      <circle r={ciudad ? (senalada ? 5 : 3.2) : 5.5} className={cn('mundo-ciudad', (senalada || !ciudad) && 'mundo-ciudad-senalada')} />
    </g>
  )
}

interface PropsLinea {
  traza: Traza
  escala: number
  elegida: boolean
  atenuada: boolean
  reloj: RefObject<number>
  enMarcha: boolean
  quieto: boolean
  alElegir: (id: string) => void
}

const entre01 = (v: number) => Math.max(0, Math.min(1, v))
/** Lo que tarda en crecer una traza que se queda. */
const CRECER_MS = 1100
/** Cuándo empieza a borrarse una del flujo. */
const BORRAR_MS = VUELO_MS + 1400

function Linea({ traza, escala, elegida, atenuada, reloj, enMarcha, quieto, alElegir }: PropsLinea) {
  const { id, desde, hasta, tono, sale, ultima } = traza
  const [a, b] = [`${desde.lat},${desde.lon}`, `${hasta.lat},${hasta.lon}`]
  // eslint-disable-next-line react-hooks/exhaustive-deps -- el camino solo depende de dónde están los dos sitios
  const camino = useMemo(() => caminoEnPlano(desde, hasta), [a, b])
  const linea = useRef<SVGGElement>(null)
  const cabeza = useRef<SVGPathElement>(null)
  const onda = useRef<SVGCircleElement>(null)
  /** Por dónde va, de 0 a 1. */
  const avance = useRef(quieto ? 1 : 0)

  useEffect(() => {
    let cuadro = 0
    let antes: number | undefined
    const pintar = (ahora: number) => {
      let [opacidad, tras] = [1, -1]
      if (sale === undefined) avance.current = quieto ? 1 : Math.min(1, avance.current + (antes === undefined ? 0 : Math.min(ahora - antes, 50)) / CRECER_MS)
      else {
        const edad = reloj.current - sale
        avance.current = quieto ? 1 : entre01(edad / VUELO_MS)
        opacidad = 1 - entre01((edad - BORRAR_MS) / (RASTRO_MS - BORRAR_MS)) ** 2
        tras = (edad - VUELO_MS) / 900
      }
      antes = ahora
      const vuela = avance.current < 1
      /** Mientras el ataque avanza, una cuenta recorre lo que ya ha cruzado. */
      const cuenta = !vuela && enMarcha && !quieto && tono === 'ataque' ? (ahora / 2400) % 1 : undefined
      if (linea.current) {
        linea.current.style.opacity = String(opacidad)
        const visto = camino.dibujado(avance.current)
        camino.partes.forEach(({ desde: empieza }, i) => {
          const parte = linea.current?.children[i] as SVGPathElement | undefined
          if (!parte) return
          parte.style.visibility = visto > empieza ? 'visible' : 'hidden'
          if (tono !== 'cortada') parte.style.strokeDashoffset = String(1 - Math.max(0, visto - empieza))
        })
      }
      if (cabeza.current) {
        const [x, y] = camino.en(cuenta ?? avance.current)
        cabeza.current.setAttribute('transform', `translate(${x} ${y})`)
        cabeza.current.style.opacity = vuela || cuenta !== undefined ? '1' : '0'
      }
      if (onda.current) {
        onda.current.style.opacity = quieto || tras < 0 || tras > 1 ? '0' : String(0.9 * (1 - tras))
        onda.current.style.transform = `scale(${1 + Math.max(0, tras) * 2.4})`
      }
      if (!quieto && (enMarcha || (vuela && sale === undefined))) cuadro = requestAnimationFrame(pintar)
    }
    pintar(performance.now())
    return () => cancelAnimationFrame(cuadro)
  })

  const [x, y] = enPlano(hasta)
  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={describirTraza(traza)}
      aria-pressed={elegida}
      className={cn('mundo-traza cursor-pointer outline-none', TINTA[tono], atenuada && 'mundo-traza-atenuada')}
      onClick={() => alElegir(id)}
      onKeyDown={(ev) => {
        if (ev.key !== 'Enter' && ev.key !== ' ') return
        ev.preventDefault()
        alElegir(id)
      }}
    >
      <path d={camino.partes.map((p) => p.trazo).join('')} className="mundo-zona" />
      <g ref={linea} strokeWidth={(elegida || ultima ? 3 : sale === undefined ? 2.4 : 1.8) / escala}>
        {camino.partes.map((p) => (
          <path key={p.desde} d={p.trazo} pathLength={p.largo} className={cn('mundo-linea', tono === 'cortada' && 'mundo-linea-cortada')} />
        ))}
      </g>
      {/* Un trazo sin largo y con la punta redonda es un punto que mide lo mismo a cualquier escala. */}
      <path ref={cabeza} d="M0 0h0" className="mundo-cabeza" aria-hidden />
      <g transform={`translate(${x} ${y})`} aria-hidden>
        <circle ref={onda} r={6 / escala} className="mundo-onda" />
      </g>
    </g>
  )
}
