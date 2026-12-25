/**
 * El menú: el logotipo, la búsqueda y las cinco secciones. Se pliega hasta dejar solo los iconos.
 *
 * Al plegarse no se anima ningún ancho: el fondo se encoge con `transform`, los rótulos se apagan y el contenido se
 * desliza a su sitio (`AppShell`). Así los lienzos 3D cambian de tamaño una sola vez.
 */
import { PanelLeft, Search } from 'lucide-react'
import type { ReactElement } from 'react'
import { Link, useLocation } from 'react-router'

import { BotonTema } from '@/componentes/tema/BotonTema'
import { useEnlace } from '@/estado/useCaso'
import { cn } from '@/lib/utils'

import { Pista } from '../Pista'
import { Logo } from './Logo'
import { lugarDe, SECCIONES, type Seccion } from './navegacion'

const FILA = 'relative flex h-10 cursor-pointer items-center gap-3 overflow-hidden rounded-lg px-[11px] text-base font-medium whitespace-nowrap'
/** Alto de una entrada más su separación, en píxeles: lo que recorre la marca de la elegida. */
const PASO = 44

/** El rótulo de una entrada: se apaga al plegar el menú y sigue ahí para un lector de pantalla. */
const rotulo = (abierto: boolean) => cn('transition-opacity duration-150', !abierto && 'opacity-0')

function ConPista({ abierto, texto, children }: { abierto: boolean; texto: string; children: ReactElement }) {
  return abierto ? children : <Pista texto={texto} lado="right">{children}</Pista>
}

function Entrada({ seccion, elegida, abierto }: { seccion: Seccion; elegida: boolean; abierto: boolean }) {
  const enlace = useEnlace()
  const Icono = seccion.icono
  return (
    <ConPista abierto={abierto} texto={seccion.titulo}>
      <Link
        to={enlace(seccion.apartados[0].ruta)}
        aria-current={elegida ? 'true' : undefined}
        className={cn(FILA, 'transition-colors duration-150', elegida ? 'text-texto' : 'text-texto-suave hover:text-texto')}
      >
        <Icono className={cn('size-[18px] shrink-0', elegida && 'text-acento')} strokeWidth={elegida ? 2.2 : 1.9} aria-hidden />
        <span className={rotulo(abierto)}>{seccion.titulo}</span>
      </Link>
    </ConPista>
  )
}

export function BarraLateral({ abierto, alAlternar, alBuscar }: { abierto: boolean; alAlternar: () => void; alBuscar: () => void }) {
  const { pathname } = useLocation()
  const elegida = SECCIONES.findIndex((s) => s === lugarDe(pathname)?.seccion)
  const enlace = useEnlace()
  const accion = abierto ? 'Plegar el menú' : 'Desplegar el menú'
  return (
    <aside id="menu-lateral" data-marco className="pointer-events-none fixed inset-y-0 left-0 z-30 hidden w-58 md:block">
      <span aria-hidden className={cn('absolute inset-0 origin-left bg-lateral transition-transform duration-220 ease-suave motion-reduce:transition-none', !abierto && 'scale-x-[0.2759]')} />
      <span aria-hidden className={cn('absolute inset-y-0 left-0 w-px bg-borde transition-transform duration-220 ease-suave motion-reduce:transition-none', abierto ? 'translate-x-[231px]' : 'translate-x-[63px]')} />
      <div className={cn('pointer-events-auto relative flex h-full flex-col gap-3 px-3 pt-3 pb-4', abierto ? 'w-58' : 'w-16')}>
        <div className={cn('flex items-center', abierto ? 'h-9 gap-1' : 'flex-col gap-2')}>
          <Link to={enlace('/')} aria-label="Zenit, ir al resumen" className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-1">
            <Logo className="size-8 shrink-0" />
            {abierto && <span className="truncate text-xl leading-none font-bold tracking-[-0.045em] text-primario">Zenit</span>}
          </Link>
          <button
            type="button"
            onClick={alAlternar}
            aria-expanded={abierto}
            aria-controls="menu-lateral"
            aria-label={accion}
            title={accion}
            className="pulsable grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg text-texto-suave hover:bg-superficie-hundida hover:text-texto"
          >
            <PanelLeft className="size-4" aria-hidden />
          </button>
        </div>

        <ConPista abierto={abierto} texto="Buscar (Ctrl K)">
          <button
            type="button"
            onClick={alBuscar}
            aria-keyshortcuts="Control+K Meta+K"
            className="pulsable flex h-9 cursor-pointer items-center gap-2.5 overflow-hidden rounded-lg border border-borde bg-superficie px-[11px] text-sm whitespace-nowrap text-texto-suave hover:border-borde-fuerte hover:text-texto"
          >
            <Search className="size-4 shrink-0" aria-hidden />
            <span className={cn('flex-1 text-left', rotulo(abierto))}>Buscar</span>
            <kbd className={cn('font-sans text-xs', rotulo(abierto))} aria-hidden>Ctrl K</kbd>
          </button>
        </ConPista>

        <nav aria-label="Secciones" className="relative mt-2">
          {elegida >= 0 && (
            <span
              aria-hidden
              style={{ transform: `translateY(${elegida * PASO}px)` }}
              className="absolute inset-x-0 top-0 h-10 rounded-lg border border-borde bg-superficie shadow-tarjeta transition-transform duration-220 ease-suave motion-reduce:transition-none"
            />
          )}
          <ul className="grid gap-1">
            {SECCIONES.map((s, i) => (
              <li key={s.id}>
                <Entrada seccion={s} elegida={i === elegida} abierto={abierto} />
              </li>
            ))}
          </ul>
        </nav>

        <BotonTema conTexto={abierto} className={cn('mt-auto h-10 cursor-pointer justify-start gap-3 px-[11px] hover:bg-superficie-hundida [&_span]:text-base [&_svg]:size-[18px]', abierto ? 'w-full' : 'w-10')} />
      </div>
    </aside>
  )
}

/** En el móvil el menú va abajo, donde llega el pulgar. */
export function MenuInferior() {
  const { pathname } = useLocation()
  const elegida = lugarDe(pathname)?.seccion
  const enlace = useEnlace()
  return (
    <nav aria-label="Secciones" data-marco className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-borde bg-lateral px-1 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] md:hidden">
      {SECCIONES.map((s) => {
        const actual = s === elegida
        const Icono = s.icono
        return (
          <Link
            key={s.id}
            to={enlace(s.apartados[0].ruta)}
            aria-current={actual ? 'true' : undefined}
            className={cn('flex min-w-0 flex-col items-center gap-0.5 rounded-lg py-1 text-xs font-medium', actual ? 'text-acento' : 'text-texto-suave')}
          >
            <span className={cn('grid h-7 w-12 place-items-center rounded-full transition-colors duration-150', actual && 'bg-acento-suave')}>
              <Icono className="size-[18px]" strokeWidth={actual ? 2.2 : 1.9} aria-hidden />
            </span>
            <span className="max-w-full truncate">{s.titulo}</span>
          </Link>
        )
      })}
    </nav>
  )
}
