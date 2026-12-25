/**
 * La barra superior: dónde se está, los apartados de la sección en el centro y, a la derecha, lo que afecta a toda la
 * página (qué ataque se mira, de dónde salen los datos y el Copiloto). En pantallas estrechas el submenú pasa a su
 * propia fila.
 */
import { ChevronRight, MessagesSquare, Search } from 'lucide-react'
import { Link, useLocation } from 'react-router'

import { useCopiloto } from '@/copiloto/estado'
import { cn } from '@/lib/utils'

import { BotonDatos } from './BotonDatos'
import { Logo } from './Logo'
import type { Lugar } from './navegacion'
import { Submenu } from './Submenu'

interface Props {
  lugar: Lugar | undefined
  alBuscar: () => void
  /** Recibe el hueco para los controles de la página (`ranura.ts`). */
  refRanura: (sitio: HTMLElement | null) => void
}

export function BarraSuperior({ lugar, alBuscar, refRanura }: Props) {
  const Icono = lugar?.seccion.icono
  return (
    <header data-marco className="@container/barra sticky top-0 z-20 border-b border-borde bg-lateral">
      <div className="grid h-13 grid-cols-[minmax(max-content,1fr)_auto_minmax(max-content,1fr)] items-center gap-3 px-3 sm:px-5 @max-4xl/barra:grid-cols-[minmax(0,1fr)_auto] max-md:grid-cols-[auto_minmax(0,1fr)]!">
        <Link to="/" aria-label="Zenit, ir al resumen" className="rounded-lg p-1 md:hidden max-[359px]:hidden">
          <Logo className="size-6" />
        </Link>
        {/* En el móvil ya lo dicen el menú de abajo y el submenú: el sitio es para los controles. */}
        <nav aria-label="Ruta de navegación" className="flex min-w-0 items-center gap-1.5 text-sm text-texto-suave max-md:sr-only">
          {lugar ? (
            <>
              {Icono && <Icono className="size-4 shrink-0" aria-hidden />}
              <span className="truncate">{lugar.seccion.titulo}</span>
              <ChevronRight className="size-3.5 shrink-0 @max-6xl/barra:hidden" aria-hidden />
              <span aria-current="page" className="truncate font-medium text-texto @max-6xl/barra:sr-only">{lugar.apartado.titulo}</span>
            </>
          ) : (
            <span aria-current="page" className="font-medium text-texto">Página no encontrada</span>
          )}
        </nav>
        {lugar ? <Submenu lugar={lugar} className="min-w-0 @max-4xl/barra:hidden" /> : <span className="@max-4xl/barra:hidden" />}
        <div className="flex min-w-0 items-center justify-end gap-1.5 sm:gap-2">
          <div ref={refRanura} className="flex min-w-0 items-center gap-1.5 empty:hidden sm:gap-2" />
          <BotonDatos />
          <button type="button" onClick={alBuscar} aria-label="Buscar" className="pulsable grid size-9 cursor-pointer place-items-center rounded-lg text-texto-suave md:hidden">
            <Search className="size-4" aria-hidden />
          </button>
          <BotonCopiloto />
        </div>
      </div>
      {lugar && (
        <div className="hidden px-3 pb-2 sm:px-5 @max-4xl/barra:block">
          <Submenu lugar={lugar} />
        </div>
      )}
    </header>
  )
}

function BotonCopiloto() {
  const { abierto, alternar, avisos: n, refBoton } = useCopiloto()
  const { pathname } = useLocation()
  // En su página ya está a la vista.
  if (pathname === '/copiloto') return null
  return (
    <button
      ref={refBoton}
      type="button"
      onClick={alternar}
      aria-expanded={abierto}
      aria-controls="panel-copiloto"
      aria-keyshortcuts="Control+I Meta+I"
      title="Copiloto (Ctrl I)"
      className={cn(
        'pulsable flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm font-medium whitespace-nowrap',
        abierto ? 'border-acento bg-acento-suave text-acento' : 'border-borde bg-superficie text-texto hover:border-borde-fuerte',
      )}
    >
      <MessagesSquare className="size-4 shrink-0 text-acento" aria-hidden />
      <span className="@max-3xl/barra:sr-only">Copiloto</span>
      {n > 0 && (
        <span className="grid h-5 min-w-5 place-items-center rounded-full bg-aviso-suave px-1 text-xs font-semibold text-aviso tabular-nums">
          {n}
          <span className="sr-only"> {n === 1 ? 'señal' : 'señales'} que conviene vigilar</span>
        </span>
      )}
    </button>
  )
}
