/**
 * La red en plano: lo mismo que la maqueta, para quien la prefiere así, para el móvil y para los equipos sin gráfica.
 *
 * Los equipos son botones de verdad sobre un SVG con los trazos, que además se leen en una lista para quien no los ve.
 * En pantallas anchas se acerca y se mueve con la rueda, el panel táctil, arrastrando o con los botones; en el móvil es
 * una lista que se desplaza con la página.
 */
import './plano.css'

import { X } from 'lucide-react'
import { useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react'

import { FONDO_NIVEL } from '@/componentes/clases'
import { ASPECTO } from '@/componentes/mapa/estados'
import { Mandos } from '@/componentes/Mandos'
import { NIVELES } from '@/dominio/incidente'
import { miles } from '@/dominio/texto'
import { cn } from '@/lib/utils'
import { useZoomLienzo } from '@/paginas/grafo/zoom'

import type { Capas } from './escena/Maqueta'
import { ICONO_NODO } from './iconos'
import { claveSitios } from './maqueta'
import { disponer, trazar, type Disposicion, type Medida } from './plano'
import { describirSalto, totalDe, type Nodo, type Vista } from './vista'

interface Props {
  vista: Vista
  capas: Capas
  elegido?: string
  alElegir: (id: string) => void
  /** En el móvil: una lista que crece hacia abajo. */
  estrecha: boolean
  /** Lo que ocupa el titular, encima del dibujo. */
  arriba: number
  ampliar: ComponentProps<typeof Mandos>['ampliar']
}

export function Plano({ estrecha, arriba, ...resto }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  // En las pruebas, que no maquetan, unas medidas en las que cabe todo.
  const [medida, setMedida] = useState<Medida>({ ancho: 1000, alto: 700 })
  useLayoutEffect(() => {
    const nodo = ref.current
    if (!nodo) return
    const medir = () => {
      if (nodo.clientWidth > 0) setMedida({ ancho: nodo.clientWidth, alto: nodo.clientHeight })
    }
    medir()
    const vigia = new ResizeObserver(medir)
    vigia.observe(nodo)
    return () => vigia.disconnect()
  }, [])
  const { vista } = resto
  const clave = claveSitios(vista)
  const hueco = { ancho: medida.ancho - (estrecha ? 0 : 76), alto: medida.alto - arriba - 48 }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- el sitio de cada equipo solo cambia si cambian los equipos
  const plano = useMemo(() => disponer(vista, hueco, estrecha), [clave, hueco.ancho, hueco.alto, estrecha])

  if (estrecha) {
    return (
      <div ref={ref} className="relative mx-4 mb-4" style={{ height: plano.alto }}>
        <Dibujo plano={plano} {...resto} />
      </div>
    )
  }
  return (
    <div ref={ref} className="absolute inset-0">
      <Movible plano={plano} hueco={hueco} arriba={arriba} ampliar={resto.ampliar}>
        <Dibujo plano={plano} {...resto} />
      </Movible>
    </div>
  )
}

function Movible({ plano, hueco, arriba, ampliar, children }: { plano: Disposicion; hueco: Medida; arriba: number; ampliar: Props['ampliar']; children: ReactNode }) {
  const marco = useRef<HTMLDivElement>(null)
  const { vista: zoom, arrastrando, acercar, alejar, restablecer } = useZoomLienzo(marco)
  const cabe = Math.min(1, hueco.ancho / plano.ancho, hueco.alto / plano.alto)
  return (
    <>
      <div ref={marco} className={cn('absolute inset-0 touch-none overflow-hidden select-none', arrastrando ? 'cursor-grabbing' : 'cursor-grab')}>
        <div className="absolute top-1/2 left-1/2" style={{ transform: `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.zoom})` }}>
          <div className="absolute" style={{ width: plano.ancho, height: plano.alto, transform: `translate(-50%, -50%) translate(-22px, ${(arriba - 48) / 2}px) scale(${cabe})` }}>
            {children}
          </div>
        </div>
      </div>
      <Mandos alAcercar={acercar} alAlejar={alejar} alEncuadrar={restablecer} encuadrar="Ver toda la red" ampliar={ampliar} />
    </>
  )
}

function Dibujo({ plano, vista, capas, elegido, alElegir }: { plano: Disposicion } & Omit<Props, 'estrecha' | 'arriba' | 'ampliar'>) {
  const nodos = vista.nodos.filter((n) => !n.oculto)
  const saltos = vista.saltos.filter((s) => capas.posibles || s.tipo !== 'posible')
  const trazos = trazar(saltos, plano)
  const cables = capas.conexiones
    ? trazar(
        vista.cables.map((c) => ({ id: c.id, origen: c.extremos[0], destino: c.extremos[1] })),
        plano,
        false,
      )
    : []
  const suyo = (id: string) => vista.cables.find((c) => c.id === id)?.extremos.includes(elegido ?? '')
  const lejos = (s: Vista['saltos'][number]) => elegido !== undefined && s.origen !== elegido && s.destino !== elegido
  return (
    <>
      {plano.forma !== 'lista' && plano.zonas.map(({ id, caja }) => <div key={id} className="absolute rounded-2xl bg-superficie/55" style={enCaja(caja)} />)}
      <svg className="pointer-events-none absolute inset-0 overflow-visible" width={plano.ancho} height={plano.alto} aria-hidden>
        {cables.map(({ id, linea }) => (
          <path key={id} className={cn('cable', elegido && (suyo(id) ? 'cable-elegido' : 'opacity-30'))} d={linea} />
        ))}
        {/* Lo que ya ha pasado, encima de lo posible. */}
        {trazos
          .map((t, i) => ({ ...t, salto: saltos[i] }))
          .sort((a, b) => Number(a.salto.tipo === 'confirmado') - Number(b.salto.tipo === 'confirmado'))
          .map(({ id, linea, punta, salto }) => (
            <g key={id} className={cn('transition-opacity duration-200', lejos(salto) && 'opacity-20')}>
              <path className={`salto salto-${salto.tipo}`} d={linea} pathLength={salto.tipo === 'confirmado' ? 1 : undefined} />
              <path className={`punta-${salto.tipo}`} d={punta} />
            </g>
          ))}
      </svg>
      {/* Los nombres de las zonas, encima de los trazos: en las franjas los cruzan. */}
      {plano.zonas.map(({ id, titulo, caja }) => (
        <p key={id} className={cn('absolute truncate text-sm font-medium text-texto-suave', plano.forma !== 'lista' && 'ml-2 rounded-md bg-superficie px-1.5')} style={{ left: caja.x, top: caja.y + (plano.forma === 'lista' ? 0 : plano.forma === 'franjas' ? 2 : 6), maxWidth: caja.ancho }}>
          {titulo}
        </p>
      ))}
      {nodos.map((n) => (
        <Carta key={n.id} n={n} caja={plano.cajas.get(n.id)!} maximo={vista.maximoAlertas} conAlertas={capas.alertas} elegido={n.id === elegido} alElegir={alElegir} />
      ))}
      {trazos.map(
        ({ id, medio }, i) =>
          saltos[i].tipo === 'cortado' && (
            <span key={id} className="pointer-events-none absolute flex size-5 -translate-1/2 items-center justify-center rounded-full border border-borde-fuerte bg-superficie text-texto-suave" style={{ left: medio.x, top: medio.y }} aria-hidden>
              <X className="size-3.5" strokeWidth={2.4} />
            </span>
          ),
      )}
      <ul className="sr-only">
        {saltos.map((s) => (
          <li key={s.id}>{describirSalto(vista, s)}</li>
        ))}
      </ul>
    </>
  )
}

const enCaja = ({ x, y, ancho, alto }: { x: number; y: number; ancho: number; alto: number }) => ({ left: x, top: y, width: ancho, height: alto })

function Carta({ n, caja, maximo, conAlertas, elegido, alElegir }: { n: Nodo; caja: Parameters<typeof enCaja>[0]; maximo: number; conAlertas: boolean; elegido: boolean; alElegir: (id: string) => void }) {
  const { icono: Estado, texto, carta, tinta } = ASPECTO[n.estado]
  const Icono = ICONO_NODO[n.tipo]
  const total = totalDe(n.alertas)
  const alertas = conAlertas && total > 0
  const nombre = [n.nombre, n.nombre !== texto && texto.toLowerCase(), alertas && `${miles(total)} ${total === 1 ? 'alerta' : 'alertas'}`]
  return (
    <button
      type="button"
      aria-pressed={elegido}
      aria-label={nombre.filter(Boolean).join(', ')}
      onClick={() => alElegir(n.id)}
      className={cn('plano-carta absolute flex cursor-pointer items-center gap-2 rounded-lg border-[1.5px] px-2 text-left hover:shadow-flotante', carta, elegido && 'outline-2 outline-offset-2 outline-acento')}
      style={enCaja(caja)}
    >
      <Icono className={cn('size-5 shrink-0', tinta)} strokeWidth={1.8} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{n.nombre}</span>
        {n.estado !== 'normal' && n.nombre !== texto && (
          <span className={cn('flex items-center gap-1 text-xs', tinta)}>
            {Estado && <Estado className="size-3 shrink-0" strokeWidth={2.2} aria-hidden />}
            <span className="truncate">{texto}</span>
          </span>
        )}
      </span>
      {alertas && (
        <span className="grid w-9 shrink-0 justify-items-end gap-1">
          <span className="cifra text-sm font-semibold">{miles(total)}</span>
          <span className="flex h-1.5 w-full justify-end gap-px overflow-hidden rounded-full" aria-hidden>
            {NIVELES.map((nivel) => {
              const parte = (n.alertas![nivel] / Math.max(1, maximo)) * 100
              return parte > 0 && <span key={nivel} className={cn('min-w-0.5 rounded-[1px]', FONDO_NIVEL[nivel])} style={{ width: `${parte}%` }} />
            })}
          </span>
        </span>
      )}
    </button>
  )
}
