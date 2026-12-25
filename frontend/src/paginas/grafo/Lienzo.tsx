/**
 * El dibujo de la arquitectura. Cada tarjeta lleva lo que ha pasado por ella hasta el momento que se mira y se pulsa
 * para saber qué hace. Se acerca y se mueve con la rueda, el panel táctil, arrastrando o con los botones (`zoom.ts`).
 *
 * Mientras se reproduce, los puntos que recorren las líneas son datos de verdad: salen cuando en ese momento del ataque
 * hubo eventos, saltó una alerta o se formó un incidente. Con movimiento reducido solo cambian las cifras.
 */
import './grafo.css'

import { Maximize, ZoomIn, ZoomOut } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'

import { Boton } from '@/componentes/Boton'
import { useMovimientoReducido } from '@/componentes/datos/useMovimientoReducido'
import type { Actividad } from '@/dominio/actividad'
import { miles } from '@/dominio/texto'
import { cn } from '@/lib/utils'

import { cifras, type Cifra, type Estado } from './cifras'
import { PIEZAS, type IdPieza, type Pieza, type TipoTramo } from './piezas'
import { encuadrar, medirLienzo, trazar, vecinas, type Caja, type Linea, type Medida } from './trazado'
import { useZoomLienzo } from './zoom'

const COLOR: Record<TipoTramo, string> = { camino: 'var(--acento)', apoyo: 'var(--borde-fuerte)', rechazo: 'var(--borde-fuerte)' }
const LEYENDA: Record<TipoTramo, string> = { camino: 'Camino del dato', apoyo: 'Apoyo', rechazo: 'Rechazados' }
/** Lo que ocupa la ficha, con su separación. */
const FICHA = 364

const enCaja = ({ x, y, ancho, alto }: Caja): CSSProperties => ({ left: x, top: y, width: ancho, height: alto })

interface Props {
  estado: Estado
  minutos: Actividad['minutos']
  elegida: IdPieza | undefined
  alElegir: (id: IdPieza | undefined) => void
  enMarcha: boolean
  /** La ficha de la pieza elegida, a la derecha del dibujo. */
  children?: ReactNode
}

export function Lienzo({ estado, minutos, elegida, alElegir, enMarcha, children }: Props) {
  const fila = useRef<HTMLDivElement>(null)
  // Mide lo mismo con la ficha abierta o cerrada: así el dibujo se desliza en vez de dar un salto.
  const marco = useRef<HTMLDivElement>(null)
  const [hueco, setHueco] = useState<Medida>({ ancho: 1180, alto: 740 })
  const { vista, arrastrando, acercar, alejar, restablecer } = useZoomLienzo(marco)

  useLayoutEffect(() => {
    const el = fila.current
    if (!el) return
    const vigia = new ResizeObserver(([entrada]) => {
      const [ancho, alto] = [Math.round(entrada.contentRect.width), Math.round(entrada.contentRect.height)]
      if (ancho > 40 && alto > 40) setHueco({ ancho, alto })
    })
    vigia.observe(el)
    return () => vigia.disconnect()
  }, [])

  const lienzo = useMemo(() => medirLienzo(hueco), [hueco])
  const { cajas, zonas, lineas } = useMemo(() => trazar(lienzo), [lienzo])
  const esquina = encuadrar(lienzo, { ancho: hueco.ancho - (elegida ? FICHA : 0), alto: hueco.alto }, cajas, elegida)
  const valores = cifras(estado)
  const cerca = elegida && vecinas(elegida)

  return (
    <div ref={fila} className="flex min-h-0 flex-1 gap-3">
      <div role="region" aria-label="Flujo de datos" className="relative min-w-0 flex-1 overflow-hidden rounded-2xl border border-borde bg-lienzo">
        <div ref={marco} className={cn('absolute top-0 left-0 touch-none select-none', arrastrando ? 'cursor-grabbing' : 'cursor-grab')} style={{ width: hueco.ancho, height: hueco.alto }}>
          <div className="absolute top-1/2 left-1/2" style={{ transform: `translate(${vista.x}px, ${vista.y}px) scale(${vista.zoom})` }}>
            <div
              className="absolute origin-top-left transition-transform duration-280 ease-mover motion-reduce:transition-none"
              style={{ width: lienzo.ancho, height: lienzo.alto, transform: `translate(${esquina.x - hueco.ancho / 2}px, ${esquina.y - hueco.alto / 2}px) scale(${lienzo.escala})` }}
            >
              {zonas.map(({ zona, caja }) => (
                <section key={zona.id} className="absolute rounded-2xl bg-superficie-alterna" style={enCaja(caja)}>
                  <h2 className="px-3.5 pt-1.5 text-sm font-medium text-texto-suave">{zona.titulo}</h2>
                </section>
              ))}
              <Lineas lineas={lineas} elegida={elegida} />
              <Pulsos lineas={lineas} correlacion={cajas.cep} estado={estado} enMarcha={enMarcha} />
              {PIEZAS.map((p) => (
                <Tarjeta key={p.id} pieza={p} caja={cajas[p.id]} estado={estado} minutos={minutos} cifra={valores[p.id]} elegida={p.id === elegida} apagada={cerca !== undefined && p.id !== elegida && !cerca.has(p.id)} alElegir={alElegir} />
              ))}
            </div>
          </div>
        </div>

        <ul aria-label="Líneas" className="absolute bottom-3 left-3 flex gap-4 rounded-xl border border-borde bg-superficie px-3 py-1.5 text-sm shadow-tarjeta">
          {(Object.keys(LEYENDA) as TipoTramo[]).map((t) => (
            <li key={t} className="flex items-center gap-2">
              <svg width="22" height="6" aria-hidden>
                <line x1="1.5" x2="20.5" y1="3" y2="3" stroke={COLOR[t]} strokeWidth={t === 'camino' ? 2.6 : 1.8} strokeDasharray={t === 'rechazo' ? '4 4' : undefined} strokeLinecap="round" />
              </svg>
              {LEYENDA[t]}
            </li>
          ))}
        </ul>
        <div role="group" aria-label="Zoom" className="absolute right-3 bottom-3 flex gap-0.5 rounded-xl border border-borde bg-superficie p-0.5 shadow-tarjeta">
          <Boton tono="neutro" tamano="icono" className="size-8" aria-label="Alejar" title="Alejar" onClick={alejar}>
            <ZoomOut aria-hidden />
          </Boton>
          <Boton tono="neutro" tamano="icono" className="size-8" aria-label="Acercar" title="Acercar" onClick={acercar}>
            <ZoomIn aria-hidden />
          </Boton>
          <Boton tono="neutro" tamano="icono" className="size-8" aria-label="Ver todo" title="Ver todo" onClick={restablecer}>
            <Maximize aria-hidden />
          </Boton>
        </div>
      </div>
      {children}
    </div>
  )
}

function Lineas({ lineas, elegida }: { lineas: readonly Linea[]; elegida: IdPieza | undefined }) {
  return (
    <svg className="pointer-events-none absolute inset-0 size-full overflow-visible" aria-hidden>
      <defs>
        {(Object.keys(COLOR) as TipoTramo[]).map((t) => (
          <marker key={t} id={`punta-${t}`} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto">
            <path d="M1,1.2 L9,5 L1,8.8 z" fill={COLOR[t]} />
          </marker>
        ))}
      </defs>
      {lineas.map(({ tramo, clave, d, rotulo }) => {
        const suya = tramo.desde === elegida || tramo.hasta === elegida
        return (
          <g key={clave} data-tramo={clave} data-tipo={tramo.tipo} className="transition-opacity duration-200" style={{ opacity: elegida && !suya ? 0.25 : 1 }}>
            <path d={d} fill="none" stroke={COLOR[tramo.tipo]} strokeWidth={tramo.tipo === 'camino' ? 2.6 : 1.8} strokeDasharray={tramo.tipo === 'rechazo' ? '4 5' : undefined} strokeLinecap="round" markerEnd={`url(#punta-${tramo.tipo})`} />
            {rotulo && (
              <text textAnchor={rotulo.ancla} className={cn('fill-texto-suave', rotulo.mono ? 'font-mono text-xs' : 'text-sm')}>
                {rotulo.lineas.map((linea, n) => (
                  <tspan key={linea} x={rotulo.x} y={rotulo.y + 4 + (n - (rotulo.lineas.length - 1) / 2) * 16}>
                    {linea}
                  </tspan>
                ))}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}

interface PropsTarjeta {
  pieza: Pieza
  caja: Caja
  estado: Estado
  minutos: Actividad['minutos']
  cifra: Cifra | undefined
  elegida: boolean
  apagada: boolean
  alElegir: (id: IdPieza | undefined) => void
}

function Tarjeta({ pieza: p, caja, estado, minutos, cifra, elegida, apagada, alElegir }: PropsTarjeta) {
  const Icono = p.icono
  return (
    <button
      type="button"
      data-pieza={p.id}
      aria-pressed={elegida}
      onClick={() => alElegir(elegida ? undefined : p.id)}
      className={cn(
        'pulsable absolute flex cursor-pointer flex-col rounded-xl border bg-superficie px-3 py-2.5 text-left',
        elegida ? 'border-acento shadow-flotante ring-1 ring-acento' : 'border-borde hover:border-borde-fuerte',
        cifra && !elegida && 'shadow-tarjeta',
        apagada && 'opacity-55',
      )}
      style={enCaja(caja)}
    >
      <span className="flex items-center gap-1.5 text-sm font-medium">
        <Icono className={cn('size-4 shrink-0', cifra ? 'text-acento' : 'text-texto-suave')} aria-hidden />
        {p.titulo}
      </span>
      {p.id === 'clickhouse' ? (
        <Guardado estado={estado} minutos={minutos} />
      ) : cifra ? (
        <>
          <span className="cifra mt-auto text-2xl leading-8 font-semibold tracking-tight">{cifra.valor}</span>
          <span className="truncate text-sm leading-5 text-texto-suave">{cifra.texto}</span>
        </>
      ) : (
        <span className="mt-1 text-sm leading-snug text-pretty text-texto-suave">{p.resumen}</span>
      )}
    </button>
  )
}

/** Lo que hay guardado, y cuánto ha llegado en cada minuto. */
function Guardado({ estado: s, minutos }: { estado: Estado; minutos: Actividad['minutos'] }) {
  const alto = Math.max(...minutos.map((m) => m.eventos))
  const filas = [
    ['Eventos', s.eventos],
    ['Alertas', s.alertas],
    ['Incidentes', s.incidentes.length],
    ['Prioridades', s.prioridades.length],
  ] as const
  return (
    <>
      <span className="mt-2 text-sm text-texto-suave">Eventos por minuto</span>
      <svg className="mt-1 min-h-0 w-full flex-1" viewBox={`0 0 ${minutos.length} 100`} preserveAspectRatio="none" aria-hidden>
        {minutos.map((m, i) => {
          const h = Math.max(2, (m.eventos / alto) * 100)
          return <rect key={m.en} x={i + 0.1} y={100 - h} width={0.8} height={h} className={m.en <= s.momento ? 'fill-acento/65' : 'fill-borde-fuerte/35'} />
        })}
      </svg>
      <span className="mt-3 grid gap-2">
        {filas.map(([nombre, n]) => (
          <span key={nombre} className="flex items-baseline justify-between gap-2 text-sm">
            <span className="text-texto-suave">{nombre}</span> <span className="cifra text-base font-semibold">{miles(n)}</span>
          </span>
        ))}
      </span>
    </>
  )
}

/* --- Los datos que pasan ------------------------------------------------------------------------------------------ */

const DURA_MS = 760
/** Los eventos no paran: con un punto cada tanto basta para que se vea. */
const CADA_MS = 340

/** Añade un elemento, lo anima y lo quita. */
function animar(capa: HTMLElement, clase: string, estilo: Partial<CSSStyleDeclaration>, fotogramas: Keyframe[], tiempo: KeyframeAnimationOptions) {
  const el = document.createElement('span')
  el.className = clase
  Object.assign(el.style, estilo)
  capa.append(el)
  const quitar = () => el.remove()
  el.animate(fotogramas, tiempo).finished.then(quitar, quitar)
}

function Pulsos({ lineas, correlacion, estado, enMarcha }: { lineas: readonly Linea[]; correlacion: Caja; estado: Estado; enMarcha: boolean }) {
  const capa = useRef<HTMLDivElement>(null)
  const reducido = useMovimientoReducido()
  const antes = useRef({ alertas: estado.alertas, incidentes: estado.incidentes.length, eventosEn: 0 })
  const { alertas, eventos } = estado
  const incidentes = estado.incidentes.length

  useEffect(() => {
    const previo = antes.current
    const el = capa.current
    let { eventosEn } = previo
    if (el?.animate && enMarcha && !reducido) {
      const lanzar = (clave: string, retraso = 0, clase = '') =>
        animar(
          el,
          `pulso ${clase}`,
          { offsetPath: `path('${lineas.find((l) => l.clave === clave)?.d}')` },
          [{ offsetDistance: '0%', opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.86 }, { offsetDistance: '100%', opacity: 0 }],
          { duration: DURA_MS, delay: retraso, easing: 'cubic-bezier(0.45, 0, 0.35, 1)', fill: 'both' },
        )
      const ahora = performance.now()
      if (ahora - eventosEn >= CADA_MS) {
        eventosEn = ahora
        for (const clave of ['telemetria-replay', 'replay-normalizador', 'normalizador-deteccion', 'normalizador-clickhouse']) lanzar(clave)
      }
      if (alertas > previo.alertas) for (const clave of ['deteccion-cep', 'deteccion-clickhouse']) lanzar(clave)
      if (incidentes > previo.incidentes) {
        const { x, y, ancho, alto } = correlacion
        animar(
          el,
          'onda',
          { left: `${x}px`, top: `${y}px`, width: `${ancho}px`, height: `${alto}px` },
          [{ opacity: 0.8, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1.14, 1.28)' }],
          { duration: 700, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
        )
        lanzar('cep-clickhouse', 0, 'pulso-incidente')
        ;['cep-grafo', 'grafo-scoring', 'scoring-api', 'api-portal'].forEach((clave, n) => lanzar(clave, n * DURA_MS * 0.62, 'pulso-incidente'))
      }
    }
    antes.current = { alertas, incidentes, eventosEn }
  }, [alertas, incidentes, eventos, enMarcha, reducido, lineas, correlacion])

  return <div ref={capa} className="pointer-events-none absolute inset-0" aria-hidden />
}
