/**
 * El ataque en el tiempo: un carril por equipo. Dentro, la ventana de cada incidente, las alertas (más altas cuantas más
 * caen juntas) y las conexiones que saltan de un equipo a otro.
 *
 * Arrastrando sobre el gráfico se amplía un tramo; al cambiar de tramo, las alertas se estiran o se encogen desde donde
 * estaban, para no perder la referencia. Lo mismo se puede hacer con el teclado desde los botones y la lista.
 */
import { Eye, EyeOff } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'

import { RELLENO_NIVEL } from '@/componentes/clases'
import type { Actividad, AlertaSuelta } from '@/dominio/actividad'
import type { Escenario } from '@/dominio/escenario'
import { NOMBRE_NIVEL } from '@/dominio/incidente'
import { NOMBRE_PATRON, tituloIncidente } from '@/dominio/patrones'
import { hora, miles } from '@/dominio/texto'
import { cn } from '@/lib/utils'

import { altoDeBarra, BANDA, barras, conectores, dentro, disponer, escala, marcas, mismoRango, ordenDeEquipos, type Barra, type Conector, type Rango } from './linea'

const COLUMNA = 116
const EJE = 24
/** Un clic que se mueve menos de esto no es un arrastre. */
const QUIETO = 4
/** A cuántos píxeles de una marca se considera que se ha acertado. */
const PUNTERIA = 7

interface Props {
  escenario: Escenario
  /** Las que pasan los filtros, en todo el ataque. */
  alertas: readonly AlertaSuelta[]
  conexiones: Actividad['conexiones']
  rango: Rango
  total: Rango
  equipos: readonly string[]
  /** El que se ha elegido en otra pantalla. */
  momento?: number
  elegida?: AlertaSuelta
  conexionElegida?: Actividad['conexiones'][number]
  incidenteElegido?: string
  /** Mientras se arrastra el tramo no se anima: va con el dedo. */
  suave: boolean
  alCambiarTramo: (r: Rango) => void
  alElegirAlerta: (a: AlertaSuelta) => void
  alElegirConexion: (c: Actividad['conexiones'][number]) => void
  alElegirIncidente: (id: string) => void
  alAlternarEquipo: (equipo: string) => void
}

type Cerca = { x: number; y: number; barra?: Barra; conector?: Conector }

export function Carriles({ escenario: e, alertas, conexiones, rango, total, equipos, momento, elegida, conexionElegida, incidenteElegido, suave, alCambiarTramo, alElegirAlerta, alElegirConexion, alElegirIncidente, alAlternarEquipo }: Props) {
  const marco = useRef<HTMLDivElement>(null)
  const [medida, setMedida] = useState(0)
  useEffect(() => {
    const vigia = new ResizeObserver(([entrada]) => setMedida(entrada.contentRect.width))
    if (marco.current) vigia.observe(marco.current)
    return () => vigia.disconnect()
  }, [])
  const estrecho = medida > 0 && medida < 620
  const columna = estrecho ? 0 : COLUMNA
  const ancho = Math.max(0, medida - columna)

  const orden = useMemo(() => ordenDeEquipos(e), [e])
  const { carriles, alto } = useMemo(() => disponer(orden, e.incidentes, estrecho ? 22 : 0), [orden, e, estrecho])
  const columnas = useMemo(() => barras(alertas, rango, ancho), [alertas, rango, ancho])
  const saltos = useMemo(() => conectores(conexiones, e.incidentes, rango, ancho), [conexiones, e, rango, ancho])
  const maximo = Math.max(1, ...columnas.map((b) => b.alertas.length))
  const { x, ms } = escala(rango, ancho)
  const visible = (equipo: string) => equipos.includes(equipo)
  const carrilDe = (equipo: string) => carriles.find((c) => c.equipo === equipo)

  /* Al cambiar de tramo, lo nuevo sale de donde estaba lo viejo (solo se anima `transform`). */
  const capa = useRef<SVGGElement>(null)
  const anterior = useRef(rango)
  useLayoutEffect(() => {
    const a = anterior.current
    anterior.current = rango
    if (!suave || mismoRango(a, rango) || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const largo = a.hasta - a.desde
    const desde = `translateX(${((rango.desde - a.desde) / largo) * ancho}px) scaleX(${(rango.hasta - rango.desde) / largo})`
    const animacion = capa.current?.animate?.([{ transform: desde }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(0.77, 0, 0.175, 1)' })
    return () => animacion?.cancel()
  }, [rango, ancho, suave])

  const [arrastre, setArrastre] = useState<{ desde: number; hasta: number }>()
  const [cerca, setCerca] = useState<Cerca>()
  const sitio = (ev: PointerEvent<HTMLElement>) => {
    const r = ev.currentTarget.getBoundingClientRect()
    return { px: Math.min(Math.max(ev.clientX - r.left, 0), ancho), py: ev.clientY - r.top }
  }
  /** Lo que hay debajo del puntero: antes una alerta de ese carril que una conexión que pasa por él. */
  function debajo(px: number, py: number): Cerca | undefined {
    const carril = carriles.find((c) => py >= c.y && py <= c.y + c.alto)
    const barra = carril && columnas.filter((b) => b.equipo === carril.equipo && Math.abs(b.x + 2.5 - px) <= PUNTERIA).sort((a, b) => Math.abs(a.x + 2.5 - px) - Math.abs(b.x + 2.5 - px))[0]
    if (carril && barra && py > carril.base - 44) return { x: barra.x + 2.5, y: carril.base - altoDeBarra(barra.alertas.length, maximo), barra }
    const conector = saltos.filter((s) => Math.abs(s.x - px) <= PUNTERIA && entre(s, py)).sort((a, b) => Number(b.salto) - Number(a.salto) || Math.abs(a.x - px) - Math.abs(b.x - px))[0]
    return conector ? { x: conector.x, y: Math.min(...extremos(conector)), conector } : undefined
  }
  const extremos = (s: Conector): [number, number] => [(carrilDe(s.origen)?.base ?? 0) - 18, (carrilDe(s.destino)?.base ?? 0) - 18]
  const entre = (s: Conector, y: number) => {
    const [a, b] = extremos(s)
    return y >= Math.min(a, b) - 4 && y <= Math.max(a, b) + 4
  }

  function alSoltar(ev: PointerEvent<HTMLElement>) {
    if (!arrastre) return
    setArrastre(undefined)
    const { px, py } = sitio(ev)
    if (Math.abs(arrastre.hasta - arrastre.desde) >= QUIETO) {
      alCambiarTramo(dentro({ desde: ms(Math.min(arrastre.desde, arrastre.hasta)), hasta: ms(Math.max(arrastre.desde, arrastre.hasta)) }, total))
      return
    }
    const acierto = debajo(px, py)
    if (acierto?.barra) alElegirAlerta(masGrave(acierto.barra))
    else if (acierto?.conector) alElegirConexion(acierto.conector.conexiones[0])
  }

  return (
    <div ref={marco} className="relative select-none" style={{ height: alto + EJE }}>
      {carriles.map((c) => {
        const papel = e.equipos.find((q) => q.nombre === c.equipo)?.papel
        const Ojo = visible(c.equipo) ? Eye : EyeOff
        return (
          <div key={c.equipo} className={cn('transition-opacity duration-200', !visible(c.equipo) && 'opacity-45')}>
            <div aria-hidden className="absolute right-0 rounded-lg bg-superficie-alterna" style={{ left: columna, top: c.y, height: c.alto }} />
            <button
              type="button"
              aria-pressed={visible(c.equipo)}
              onClick={() => alAlternarEquipo(c.equipo)}
              title={visible(c.equipo) ? `Ocultar ${c.equipo}` : `Mostrar ${c.equipo}`}
              className={cn('group/equipo absolute z-10 cursor-pointer rounded-md text-left', estrecho ? 'flex items-center gap-1.5 px-2 pt-1 text-xs' : 'py-1')}
              style={{ left: 0, top: estrecho ? c.y : c.y + c.alto / 2 - 20, width: estrecho ? undefined : COLUMNA - 12 }}
            >
              <span className="flex items-center gap-1.5 font-semibold">
                {c.equipo}
                <Ojo className={cn('size-3.5 text-texto-suave transition-opacity duration-150', visible(c.equipo) && 'opacity-0 group-hover/equipo:opacity-100 group-focus-visible/equipo:opacity-100')} aria-hidden />
              </span>
              {papel === 'controlador' && <span className="block text-xs text-texto-suave">Controlador</span>}
            </button>
          </div>
        )
      })}

      <div className="absolute top-0 right-0 bottom-0" style={{ left: columna }}>
        <svg width={ancho} height={alto + EJE} className="absolute inset-0 overflow-hidden" role="img" aria-label={`${miles(alertas.length)} alertas por equipo, de ${hora(rango.desde)} a ${hora(rango.hasta)}`}>
          {marcas(rango, ancho).map((m) => {
            const px = x(m.ms)
            const medio = m.texto.length * 3.4
            return (
              <g key={m.ms}>
                <line x1={px} x2={px} y1={0} y2={alto} className="stroke-borde" />
                <text x={Math.min(Math.max(px, medio), ancho - medio)} y={alto + 17} textAnchor="middle" className="fill-texto-suave text-xs tabular-nums">
                  {m.texto}
                </text>
              </g>
            )
          })}
          <g ref={capa}>
            {saltos.map((s) => {
              const [de, a] = extremos(s)
              const marcado = conexionElegida && s.conexiones.includes(conexionElegida)
              const apagado = !visible(s.origen) || !visible(s.destino)
              return (
                <g key={`${s.origen}-${s.destino}-${s.x}-${s.salto}`} className={cn(s.salto ? 'fill-acento stroke-acento' : 'fill-texto-suave stroke-texto-suave', apagado ? 'opacity-15' : s.salto ? 'opacity-90' : 'opacity-40')}>
                  <line x1={s.x} x2={s.x} y1={de} y2={a} strokeWidth={marcado ? 3 : s.salto ? 1.6 : 1} />
                  <path d={`M${s.x - 3.5} ${a - Math.sign(a - de) * 6}h7L${s.x} ${a}z`} stroke="none" />
                </g>
              )
            })}
            {columnas.map((b) => {
              const h = altoDeBarra(b.alertas.length, maximo)
              const base = carrilDe(b.equipo)?.base ?? 0
              const marcada = elegida && b.alertas.includes(elegida)
              return (
                <g key={`${b.equipo}-${b.x}`}>
                  <rect x={b.x} y={base - h} width={5} height={h} rx={1.5} className={cn(RELLENO_NIVEL[b.nivel], incidenteElegido && !b.alertas.some((a) => a.incidentes.includes(incidenteElegido)) && 'opacity-35')} />
                  {marcada && <rect x={b.x - 3} y={base - h - 3} width={11} height={h + 6} rx={4} className="fill-none stroke-texto" strokeWidth={1.75} />}
                </g>
              )
            })}
          </g>
          {momento !== undefined && momento >= rango.desde && momento <= rango.hasta && <line x1={x(momento)} x2={x(momento)} y1={0} y2={alto} className="stroke-peligro" strokeWidth={1.5} strokeDasharray="4 3" />}
          {arrastre && <rect x={Math.min(arrastre.desde, arrastre.hasta)} y={0} width={Math.abs(arrastre.hasta - arrastre.desde)} height={alto} rx={4} className="fill-acento/15 stroke-acento" />}
        </svg>

        <div
          className="absolute inset-0 cursor-crosshair touch-pan-y"
          onPointerDown={(ev) => {
            if (ev.button !== 0) return
            ev.currentTarget.setPointerCapture(ev.pointerId)
            const { px } = sitio(ev)
            setCerca(undefined)
            setArrastre({ desde: px, hasta: px })
          }}
          onPointerMove={(ev) => {
            const { px, py } = sitio(ev)
            if (arrastre) return setArrastre({ ...arrastre, hasta: px })
            const nuevo = debajo(px, py)
            setCerca((antes) => (antes?.barra === nuevo?.barra && antes?.conector === nuevo?.conector ? antes : nuevo))
          }}
          onPointerUp={alSoltar}
          onPointerCancel={() => setArrastre(undefined)}
          onPointerLeave={() => setCerca(undefined)}
          onDoubleClick={() => alCambiarTramo(total)}
        />

        {/* Por encima de la zona de arrastre: se eligen con un clic o con el teclado. */}
        {carriles.flatMap((c) =>
          c.bandas.map(({ incidente: i, fila }) => {
            const [a, b] = [Math.max(0, x(i.desde)), Math.min(ancho, x(i.hasta))]
            if (b < 0 || a > ancho || ancho === 0) return null
            const largo = Math.max(10, b - a)
            const titulo = tituloIncidente({ patron: i.patron, equipos: i.equipos.map((q) => q.nombre) })
            const marcado = i.id === incidenteElegido
            return (
              <button
                key={`${i.id}-${rango.desde}-${rango.hasta}`}
                type="button"
                aria-pressed={marcado}
                aria-label={`${titulo}, de ${hora(i.desde)} a ${hora(i.hasta)}`}
                title={titulo}
                onClick={() => alElegirIncidente(i.id)}
                className={cn(
                  'entrada-pieza absolute cursor-pointer truncate rounded-md border px-1.5 text-left text-xs font-medium transition-colors duration-150',
                  marcado ? 'border-acento bg-acento text-sobre-acento' : 'border-acento/35 bg-acento-suave text-acento hover:border-acento',
                  !visible(c.equipo) && 'opacity-45',
                )}
                style={{ left: Math.min(a, ancho - 10), width: largo, height: BANDA, top: c.y + 6 + (estrecho ? 22 : 0) + fila * (BANDA + 4) }}
              >
                {largo > 60 && NOMBRE_PATRON[i.patron]}
              </button>
            )
          }),
        )}

        {cerca && <Etiqueta cerca={cerca} ancho={ancho} />}
      </div>
    </div>
  )
}

/** La más grave de una barra; si empatan, la primera. */
const masGrave = (b: Barra) => b.alertas.find((a) => a.nivel === b.nivel) ?? b.alertas[0]

/** Lo que hay debajo del puntero, sin tener que pulsar. */
function Etiqueta({ cerca, ancho }: { cerca: Cerca; ancho: number }) {
  const { barra, conector } = cerca
  const reglas = barra ? new Map(barra.alertas.map((a) => [a.regla, a.nivel])) : undefined
  return (
    <div
      className="pointer-events-none absolute z-20 w-max max-w-64 rounded-md bg-texto px-2.5 py-1.5 text-xs text-superficie shadow-flotante"
      style={{ left: Math.min(Math.max(cerca.x, 100), Math.max(100, ancho - 130)), top: cerca.y - 8, transform: 'translate(-50%, -100%)' }}
    >
      {barra && reglas && (
        <>
          <p className="cifra font-semibold">
            {hora(barra.alertas[0].en)}, {barra.alertas.length === 1 ? 'una alerta' : `${barra.alertas.length} alertas`}
          </p>
          {[...reglas].slice(0, 3).map(([regla, nivel]) => (
            <p key={regla} className="truncate">
              {NOMBRE_NIVEL[nivel]}: {regla}
            </p>
          ))}
          {reglas.size > 3 && <p>y {reglas.size - 3} reglas más</p>}
        </>
      )}
      {conector && (
        <>
          <p className="cifra font-semibold">
            {hora(conector.conexiones[0].en)}, {conector.origen} a {conector.destino}
          </p>
          <p>
            {conector.conexiones[0].servicio} (puerto {conector.conexiones[0].puerto}){conector.conexiones.length > 1 && ` y ${conector.conexiones.length - 1} más`}
          </p>
        </>
      )}
    </div>
  )
}
