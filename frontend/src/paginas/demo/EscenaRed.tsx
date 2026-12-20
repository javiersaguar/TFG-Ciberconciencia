/**
 * El mapa del ataque: los equipos por zonas de red, los saltos detectados (rojo) y la ruta que queda abierta (ámbar).
 *
 * Solo se mueve lo que trae el hito que acaba de llegar, una vez: las evidencias se reúnen, el salto se dibuja en su
 * sentido, los equipos cambian de estado y, al final, aparece la ruta posible. Quieto, es exactamente la misma imagen.
 * Al pulsar un equipo se abre su ficha, la misma de `/conciencia`.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react'

import { ControlesZoom } from '@/paginas/grafo/ControlesZoom'
import { useZoomLienzo } from '@/paginas/grafo/zoom'

import { FichaActivo } from '../conciencia/GrafoOrganizacion'
import { ICONO_ACTIVO } from '../conciencia/iconos'
import type { Activo } from '../conciencia/modelo'
import { alrededor, porElCamino } from './coreografia'
import { NOTA, procedenciaMapa, type Mapa, type NodoMapa, type TramoMapa } from './escena'
import { comoCamino, disponer, puntoEn, trazar, type Medidas, type Plano, type Punto, type Trazo } from './plano'
import type { Proyeccion } from './proyeccion'

interface Props {
  proyeccion: Proyeccion
  mapa: Mapa
  /** El hito acaba de llegar: se anima. */
  anima: boolean
}

/** El hueco del mapa, en píxeles. El valor inicial es el de una pantalla pequeña, hasta que se mide la real. */
function useMedidas(marco: RefObject<HTMLElement | null>): Medidas {
  const [medidas, setMedidas] = useState<Medidas>({ ancho: 1280, alto: 480, rem: 16 })
  useLayoutEffect(() => {
    const el = marco.current
    if (!el) return
    const medir = () => {
      const { width, height } = el.getBoundingClientRect()
      if (width < 40 || height < 40) return
      setMedidas({ ancho: width, alto: height, rem: parseFloat(getComputedStyle(document.documentElement).fontSize) || 16 })
    }
    medir()
    const observador = new ResizeObserver(medir)
    observador.observe(el)
    return () => observador.disconnect()
  }, [marco])
  return medidas
}

const SALIDA_MS = 180

/** Las líneas que dejan de tocar al volver atrás: se quedan un instante, apagándose, en vez de desaparecer de golpe. */
function useSalientes(lineas: TramoMapa[]): TramoMapa[] {
  const [visto, setVisto] = useState<{ lineas: TramoMapa[]; salen: TramoMapa[] }>({ lineas, salen: [] })
  if (visto.lineas !== lineas) {
    const siguen = new Set(lineas.map((t) => t.clave))
    setVisto({ lineas, salen: visto.lineas.filter((t) => !siguen.has(t.clave)) })
  }
  const { salen } = visto
  useEffect(() => {
    if (!salen.length) return
    const reloj = window.setTimeout(() => setVisto((v) => ({ ...v, salen: [] })), SALIDA_MS)
    return () => window.clearTimeout(reloj)
  }, [salen])
  return salen
}

/** Las evidencias del hito: por el camino de un salto, o alrededor del equipo en el que se juntan. */
function Evidencias({ mapa, plano, tramo, rem }: { mapa: Mapa; plano: Plano; tramo: Trazo | null; rem: number }) {
  const centro = plano.centros.get(mapa.nodos.find((n) => n.foco)?.activo.id ?? '')
  if (!mapa.evidencias || (!tramo && !centro)) return null
  const puntos: Punto[] = tramo ? porElCamino(mapa.evidencias, tramo) : alrededor(mapa.evidencias, centro!, plano.nodo)
  return (
    <g className="demo-evidencias" data-tipo={tramo ? 'salto' : 'equipo'} data-descartadas={mapa.descartadas}>
      {puntos.map((p, i) => {
        const hacia = tramo ? { x: 0, y: 0 } : { x: centro!.x - p.x, y: centro!.y - p.y }
        return (
          <circle key={i} cx={p.x} cy={p.y} r={0.3 * rem} style={{ '--i': i, '--dx': `${hacia.x}px`, '--dy': `${hacia.y}px` } as CSSProperties} />
        )
      })}
    </g>
  )
}

/** El rótulo de la ruta va en medio de su tramo más recto: en una curva cortaría la línea. */
function tramoMasLlano(tramos: (Trazo | null)[]): Punto | null {
  const desnivel = ([a, , , b]: Trazo) => Math.min(Math.abs(b.y - a.y), Math.abs(b.x - a.x))
  const [mejor] = tramos.filter((t) => t !== null).sort((a, b) => desnivel(a) - desnivel(b))
  return mejor ? puntoEn(mejor, 0.5) : null
}

interface PropsNodo {
  nodo: NodoMapa
  plano: Plano
  columna: number
  anima: boolean
  alAbrir: (a: Activo) => void
}

function Nodo({ nodo, plano, columna, anima, alAbrir }: PropsNodo) {
  const { activo, estado, foco, cambia } = nodo
  const centro = plano.centros.get(activo.id)
  if (!centro) return null
  const Icono = ICONO_ACTIVO[activo.tipo]
  const detalle = estado === 'atacante' ? (activo.ip ?? activo.area) : activo.area
  return (
    <button
      type="button"
      className="demo-nodo"
      data-activo={activo.id}
      data-estado={estado}
      data-foco={foco}
      aria-label={[activo.nombre, detalle, NOTA[estado]].filter(Boolean).join(', ')}
      onClick={() => alAbrir(activo)}
      style={{ left: centro.x - plano.nodo.ancho / 2, top: centro.y - plano.nodo.alto / 2, width: plano.nodo.ancho, height: plano.nodo.alto, '--columna': columna } as CSSProperties}
    >
      <span className="demo-nodo-foco" aria-hidden />
      {anima && cambia && estado === 'detectado' && <span className="demo-nodo-onda" aria-hidden />}
      <span className="demo-nodo-cara">
        <Icono strokeWidth={1.75} aria-hidden />
        <span className="demo-nodo-texto">
          <strong data-largo={activo.nombre.length > 11}>{activo.nombre}</strong>
          <small>{detalle}</small>
        </span>
      </span>
      {/* las tres notas están siempre y se cruzan con un fundido; la que no toca ni se ve ni se lee */}
      {(['detectado', 'riesgo', 'objetivo'] as const).map((e) => (
        <span key={e} className="demo-nodo-nota" data-nota={e} data-activa={estado === e} aria-hidden>
          {NOTA[e]}
        </span>
      ))}
    </button>
  )
}

export function EscenaRed({ proyeccion, mapa, anima }: Props) {
  const marco = useRef<HTMLDivElement>(null)
  const medidas = useMedidas(marco)
  const { vista, arrastrando, acercar, alejar } = useZoomLienzo(marco)
  const [ficha, abrirFicha] = useState<Activo | null>(null)
  const { org, ev } = proyeccion
  const plano = useMemo(() => disponer(org, medidas), [org, medidas])
  const { rem } = medidas

  const saltosSalen = useSalientes(mapa.saltos)
  const rutaSale = useSalientes(mapa.ruta)
  const enRuta = new Set(mapa.ruta.map((t) => t.clave))
  const salto = mapa.saltos.find((t) => t.nuevo)
  const tramoNuevo = salto ? trazar(plano, salto.desde, salto.hasta) : null
  // si no cabe entre dos columnas, sobra: el destino ya dice «Objetivo posible»
  const cabeRotulo = !plano.vertical && plano.hueco > 6.5 * rem
  const rotulada = mapa.ruta.length ? mapa.ruta : rutaSale
  const rotuloRuta = cabeRotulo ? tramoMasLlano(rotulada.map((t) => trazar(plano, t.desde, t.hasta))) : null
  // la punta tiene el vértice en el origen, para que acabe justo donde el trazo
  const punta = `M${-0.6 * rem},${-0.4 * rem} L0,0 L${-0.6 * rem},${0.4 * rem}`

  return (
    <div
      ref={marco}
      role="region"
      aria-label={`Grafo de ${org.nombre}`}
      className="demo-red"
      data-arrastrando={arrastrando}
      data-vertical={plano.vertical}
      data-denso={plano.nodo.ancho < 6 * rem}
    >
      <div className="demo-red-lienzo" style={{ transform: `translate(${vista.x}px, ${vista.y}px) scale(${vista.zoom})` }}>
        {plano.zonas.map((z) => (
          <p key={z.id} className="demo-zona" style={{ left: z.x, top: z.y }}>
            {z.titulo}
          </p>
        ))}

        <svg width={medidas.ancho} height={medidas.alto} aria-hidden>
          {org.enlaces.map((e) => {
            const tramo = trazar(plano, e.desde, e.hasta)
            const clave = `${e.desde}>${e.hasta}`
            return tramo && <path key={clave} d={comoCamino(tramo)} className="demo-enlace" data-cubierto={enRuta.has(clave)} />
          })}
          {[...mapa.ruta, ...rutaSale].map((t) => {
            const tramo = trazar(plano, t.desde, t.hasta)
            if (!tramo) return null
            const d = comoCamino(tramo)
            return (
              <g key={t.clave} className="demo-ruta" data-ruta={t.clave} data-sale={rutaSale.includes(t)}>
                <path d={d} className="demo-ruta-linea" />
                <path d={punta} className="demo-ruta-punta" style={{ offsetPath: `path("${d}")` }} />
              </g>
            )
          })}
          {[...mapa.saltos, ...saltosSalen].map((t) => {
            const tramo = trazar(plano, t.desde, t.hasta)
            if (!tramo) return null
            const d = comoCamino(tramo)
            return (
              <g key={t.clave} className="demo-salto" data-paso={t.clave} data-nuevo={anima && t.nuevo} data-sale={saltosSalen.includes(t)}>
                <path d={d} pathLength={1} className="demo-salto-linea" />
                <path d={punta} className="demo-salto-punta" style={{ offsetPath: `path("${d}")` }} />
              </g>
            )
          })}
          {anima && <Evidencias mapa={mapa} plano={plano} tramo={tramoNuevo} rem={rem} />}
        </svg>

        {rotuloRuta && (
          <p className="demo-ruta-rotulo" data-sale={rotulada === rutaSale} style={{ left: rotuloRuta.x, top: rotuloRuta.y }}>
            Ruta posible
          </p>
        )}

        {mapa.nodos.map((n) => (
          <Nodo key={n.activo.id} nodo={n} plano={plano} columna={org.zonas.findIndex((z) => z.id === n.activo.zona)} anima={anima} alAbrir={abrirFicha} />
        ))}
      </div>

      <p className="demo-procedencia-mapa">{procedenciaMapa(org)}</p>
      <ControlesZoom zoom={vista.zoom} alAcercar={acercar} alAlejar={alejar} />
      {ficha && <FichaActivo org={org} ev={ev} activo={ficha} alCerrar={() => abrirFicha(null)} />}
    </div>
  )
}
