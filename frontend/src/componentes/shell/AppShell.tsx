/**
 * El marco del portal: el menú, la barra superior con el submenú de la sección, la página (`<Outlet />`) y el panel del
 * Copiloto a la derecha. Los apartados que son lienzos ocupan todo el alto; los demás se desplazan.
 *
 * El Copiloto: si le deja al contenido al menos 1000 px, lo EMPUJA (le deja su ancho a la derecha); por debajo se
 * superpone. Se abre y se cierra con su botón, con Ctrl/Cmd + I y con Esc; su panel y su lógica se descargan solo al
 * abrirlo. El estado de las simulaciones vive aquí para que el Copiloto lo lea en tiempo real.
 */
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as EventoTeclado, type PointerEvent as EventoPuntero, type RefObject } from 'react'
import { Outlet, ScrollRestoration, useLocation, useNavigate, useSearchParams } from 'react-router'

import { Huecos } from '@/componentes/Cargando'
import { useMovimientoReducido } from '@/componentes/datos/useMovimientoReducido'
import { ProveedorPistas } from '@/componentes/Pista'
import { acotarAncho, ANCHO_PANEL, empujaContenido, useCopiloto } from '@/copiloto/estado'
import { ProveedorEstadoCopiloto } from '@/copiloto/ProveedorEstadoCopiloto'
import { cn } from '@/lib/utils'
import { useEstadoSimulaciones } from '@/paginas/conciencia/estadoSimulaciones'
import { ProveedorSimulaciones } from '@/paginas/conciencia/ProveedorSimulaciones'

import { BarraLateral, MenuInferior } from './BarraLateral'
import { BarraSuperior } from './BarraSuperior'
import { ANCHO_MENU, guardarMenuAbierto, menuAbiertoGuardado } from './menuLateral'
import { lugarDe, sentido } from './navegacion'
import { ContextoRanura } from './ranura'

// La paleta (y su índice: campañas, técnicas, diálogo) solo se descarga la primera vez que se abre.
const PaletaComandos = lazy(() => import('./PaletaComandos').then((m) => ({ default: m.PaletaComandos })))
// El panel del Copiloto y el vigía de señales débiles, igual: en diferido.
const PanelCopiloto = lazy(() => import('@/copiloto/PanelCopiloto'))
const VigiaCopiloto = lazy(() => import('@/copiloto/Vigia'))
// El modo presentación (F8.4): solo se descarga si la URL lo pide (`?presentacion=n`).
const Presentacion = lazy(() => import('@/componentes/presentacion/Presentacion'))

/** Páginas que ya cargan los datos del ataque: en ellas el vigía puede buscar señales sin descargar casi nada más. */
const CON_DATOS = ['/cronologia', '/ataque', '/incidentes', '/respuesta', '/copiloto', '/conciencia']

function CargandoPagina({ lienzo }: { lienzo: boolean }) {
  return (
    <div role="status" className={cn(lienzo ? 'h-full [&>div]:h-full' : 'mx-auto w-full max-w-[96rem]')}>
      <span className="sr-only">Cargando la página</span>
      {lienzo ? <div className="hueco" /> : <Huecos alturas={[40, 420]} />}
    </div>
  )
}

function useAnchoVentana() {
  const [ancho, setAncho] = useState(() => globalThis.innerWidth || 1440)
  useEffect(() => {
    const medir = () => setAncho(window.innerWidth)
    window.addEventListener('resize', medir)
    return () => window.removeEventListener('resize', medir)
  }, [])
  return ancho
}

/** Borde izquierdo del panel: se arrastra (o se mueve con las flechas) para cambiar su ancho, que se recuerda. */
function Redimensionador() {
  const { ancho, fijarAncho } = useCopiloto()
  const [arrastrando, setArrastrando] = useState(false)
  const maximo = acotarAncho(Number.POSITIVE_INFINITY)
  const alMover = (e: EventoPuntero<HTMLDivElement>) => {
    if (arrastrando) fijarAncho(window.innerWidth - e.clientX)
  }
  const alTeclear = (e: EventoTeclado<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') fijarAncho(ancho + 24)
    else if (e.key === 'ArrowRight') fijarAncho(ancho - 24)
    else return
    e.preventDefault()
  }
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Ancho del Copiloto"
      aria-valuemin={ANCHO_PANEL.minimo}
      aria-valuemax={maximo}
      aria-valuenow={ancho}
      tabIndex={0}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setArrastrando(true) }}
      onPointerMove={alMover}
      onPointerUp={() => setArrastrando(false)}
      onKeyDown={alTeclear}
      className="absolute inset-y-0 -left-1 z-10 w-2 cursor-col-resize transition-colors hover:bg-acento/25 focus-visible:bg-acento/40"
    />
  )
}

/** El menú, abierto o plegado. Al cambiar, el contenido ocupa su sitio de una vez y se desliza hasta él. */
function useMenu(contenido: RefObject<HTMLDivElement | null>) {
  const [abierto, setAbierto] = useState(menuAbiertoGuardado)
  const reducido = useMovimientoReducido()
  const alternar = useCallback(() => {
    guardarMenuAbierto(!abierto)
    setAbierto(!abierto)
    if (reducido) return
    const recorrido = (ANCHO_MENU.abierto - ANCHO_MENU.plegado) * (abierto ? 1 : -1)
    contenido.current?.animate?.([{ transform: `translateX(${recorrido}px)` }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' })
  }, [abierto, contenido, reducido])
  return { abierto, alternar }
}

/** Desde qué lado entra la página nueva: el del apartado al que se va. */
function useSentido(pathname: string) {
  const [paso, setPaso] = useState({ ruta: pathname, desde: 0 })
  if (paso.ruta !== pathname) setPaso({ ruta: pathname, desde: sentido(paso.ruta, pathname) })
  return paso.desde
}

function Shell() {
  const { pathname } = useLocation()
  const [parametros] = useSearchParams()
  const navegar = useNavigate()
  const presentacion = parametros.has('presentacion')
  const copiloto = useCopiloto()
  const { simulaciones } = useEstadoSimulaciones()
  const anchoVentana = useAnchoVentana()
  const contenido = useRef<HTMLDivElement>(null)
  const menu = useMenu(contenido)
  const desde = useSentido(pathname)
  const [ranura, setRanura] = useState<HTMLElement | null>(null)
  // El vigía de señales arranca cuando el navegador está ocioso: no compite con la carga de la página. Donde no hay
  // `requestIdleCallback` (jsdom, en los tests unitarios) no arranca; el contador se prueba aparte y en Playwright.
  const [vigiaListo, setVigiaListo] = useState(false)
  useEffect(() => {
    if (typeof window.requestIdleCallback !== 'function') return
    const id = window.requestIdleCallback(() => setVigiaListo(true), { timeout: 3000 })
    return () => window.cancelIdleCallback(id)
  }, [])

  // Búsqueda: Ctrl/Cmd + K. Copiloto: Ctrl/Cmd + I, y Esc lo cierra (si no hay un diálogo encima).
  const [paleta, setPaleta] = useState(false)
  const [paletaUsada, setPaletaUsada] = useState(false)
  const buscar = useCallback(() => {
    setPaletaUsada(true)
    setPaleta(true)
  }, [])
  const { alternar: alternarCopiloto, cerrar: cerrarCopiloto, abierto: copilotoAbierto } = copiloto
  useEffect(() => {
    const alPulsar = (e: KeyboardEvent) => {
      const atajo = e.ctrlKey || e.metaKey
      if (atajo && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        buscar()
      } else if (atajo && e.key.toLowerCase() === 'i') {
        e.preventDefault()
        alternarCopiloto()
      } else if (e.key === 'Escape' && copilotoAbierto && !e.defaultPrevented && !document.querySelector('[role="dialog"]')) {
        cerrarCopiloto()
      }
    }
    window.addEventListener('keydown', alPulsar)
    return () => window.removeEventListener('keydown', alPulsar)
  }, [alternarCopiloto, buscar, cerrarCopiloto, copilotoAbierto])

  const lugar = lugarDe(pathname)
  const lienzo = lugar?.apartado.lienzo ?? false
  const titulo = lugar?.apartado.titulo ?? 'Página no encontrada'
  // en /copiloto el Copiloto ya ocupa la página: el panel lateral no se abre encima
  const lateral = copiloto.abierto && pathname !== '/copiloto'
  const empuja = lateral && empujaContenido(anchoVentana, menu.abierto ? ANCHO_MENU.abierto : ANCHO_MENU.plegado, copiloto.ancho)
  // El vigía de señales: donde ya están los datos, con el panel abierto o con la simulación tocada.
  const vigilar = lateral || CON_DATOS.includes(pathname) || Object.keys(simulaciones).length > 0

  return (
    <ProveedorPistas>
      <title>{`${titulo} | Zenit`}</title>
      <div className="min-h-dvh overflow-x-clip bg-fondo">
        <a
          href="#contenido"
          className="fixed top-2 left-2 z-50 -translate-y-20 rounded-lg bg-acento px-4 py-2 text-sm font-medium text-sobre-acento focus:translate-y-0"
        >
          Saltar al contenido
        </a>
        <BarraLateral abierto={menu.abierto} alAlternar={menu.alternar} alBuscar={buscar} />
        <div
          ref={contenido}
          data-contenido
          className={cn('flex min-h-dvh flex-col', menu.abierto ? 'md:pl-58' : 'md:pl-16', lienzo && 'md:h-dvh')}
          style={empuja ? { paddingRight: copiloto.ancho } : undefined}
        >
          <BarraSuperior lugar={lugar} alBuscar={buscar} refRanura={setRanura} />
          <ContextoRanura value={ranura}>
            <main
              id="contenido"
              tabIndex={-1}
              className={cn(
                'relative min-w-0 flex-1 outline-none',
                // Un lienzo se queda con el alto que sobra; el resto de páginas se desplaza.
                lienzo ? 'p-3 max-md:pb-20 md:min-h-0 md:overflow-hidden' : 'px-3 pt-4 pb-24 sm:px-5 md:pb-10',
              )}
            >
              <h1 className="sr-only">{titulo}</h1>
              {/* Las páginas se cargan bajo demanda (rutas.tsx): mientras llegan, un hueco en su sitio. */}
              <Suspense fallback={<CargandoPagina lienzo={lienzo} />}>
                {/* Solo entra al cambiar de ruta: cambiar un filtro de la URL no vuelve a montar la página. */}
                <div key={pathname} style={{ '--desde': desde } as CSSProperties} className={cn('entrada-pagina', lienzo ? 'h-full' : 'mx-auto w-full max-w-[96rem]')}>
                  <Outlet />
                </div>
              </Suspense>
            </main>
          </ContextoRanura>
        </div>
        <MenuInferior />
        {lateral && (
          <aside
            id="panel-copiloto"
            aria-label="Copiloto"
            style={{ width: copiloto.ancho }}
            className={cn('entrada-panel fixed top-0 right-0 z-40 h-dvh max-w-full border-l border-borde bg-superficie', !empuja && 'shadow-flotante')}
          >
            <Redimensionador />
            <Suspense fallback={<div role="status" className="p-3"><span className="sr-only">Cargando el Copiloto</span><Huecos alturas={[160]} /></div>}>
              <PanelCopiloto modo="lateral" caso={copiloto.caso} />
            </Suspense>
          </aside>
        )}
        {vigiaListo && vigilar && (
          <Suspense fallback={null}>
            <VigiaCopiloto />
          </Suspense>
        )}
        {presentacion && (
          <Suspense fallback={null}>
            <Presentacion />
          </Suspense>
        )}
        {paletaUsada && (
          <Suspense fallback={null}>
            <PaletaComandos
              abierta={paleta}
              alCambiar={setPaleta}
              alAccion={({ accion, pregunta }) => (accion === 'copiloto' ? copiloto.abrir({ pregunta }) : navegar('/?presentacion=1'))}
            />
          </Suspense>
        )}
        <ScrollRestoration getKey={(l) => l.pathname} />
      </div>
    </ProveedorPistas>
  )
}

export function AppShell() {
  return (
    <ProveedorSimulaciones>
      <ProveedorEstadoCopiloto>
        <Shell />
      </ProveedorEstadoCopiloto>
    </ProveedorSimulaciones>
  )
}
