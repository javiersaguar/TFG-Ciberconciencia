/**
 * El Copiloto: el mismo componente en el panel lateral (`modo="lateral"`) y en la página `/copiloto`
 * (`modo="completo"`), donde las señales y las preguntas pasan a su propia columna. Se descarga al abrirlo.
 */
import { Eraser, Maximize2, MessagesSquare, Minimize2, X } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'

import { useAmenazas } from '@/api/amenazas'
import { useCatalogo, useCobertura, useFiabilidad } from '@/api/cobertura'
import { useIncidentes } from '@/api/incidentes'
import { Fallo } from '@/componentes/Aviso'
import { Boton } from '@/componentes/Boton'
import { Huecos } from '@/componentes/Cargando'
import { Pista } from '@/componentes/Pista'
import { Plegable } from '@/componentes/Plegable'
import { Segmentos } from '@/componentes/Segmentos'
import { useMedia } from '@/componentes/useMedia'
import { tituloIncidente } from '@/dominio/patrones'
import { CASOS, type IdCaso } from '@/estado/caso'
import { cn } from '@/lib/utils'

import { Conversacion } from './Conversacion'
import { useCopiloto } from './estado'
import { Preguntas } from './Preguntas'
import { temas } from './respuestas'
import { Senales } from './Senales'
import type { ContextoCopiloto, SeleccionContexto } from './tipos'
import { useContextoCopiloto } from './useContextoCopiloto'
import { usePreguntar } from './usePreguntar'

const OPCIONES: readonly { valor: IdCaso; texto: string }[] = [
  { valor: 'dia2', texto: 'Día 2' },
  { valor: 'dia1', texto: 'Día 1' },
  { valor: 'helios', texto: 'Helios' },
]

/** Lo que está elegido en la página o, si la página no dice nada, lo que se eligió al preguntar. */
function useSeleccion(): SeleccionContexto | undefined {
  const { peticion } = useCopiloto()
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  const { data } = useIncidentes()
  const id = pathname === '/incidentes' || pathname === '/respuesta' ? params.get('id') : null
  return useMemo(() => {
    const i = id ? data?.incidentes.find((x) => x.id === id) : undefined
    return i ? { tipo: 'incidente', id: i.id, etiqueta: tituloIncidente(i) } : peticion?.seleccion
  }, [id, data, peticion])
}

/** En qué punto se está: el momento que marca la página o por dónde va la simulación. */
function puntoDelCaso(c: ContextoCopiloto | undefined): string | undefined {
  if (!c) return undefined
  if (!c.simulacion) return c.hora && `Con lo que se sabía a las ${c.hora}`
  return c.hora ? `Ataque simulado, a las ${c.hora}` : 'Ataque simulado, sin empezar'
}

function BotonIcono({ texto, alPulsar, children }: { texto: string; alPulsar: () => void; children: ReactNode }) {
  return (
    <Pista texto={texto}>
      <Boton tono="neutro" tamano="icono" aria-label={texto} onClick={alPulsar} className="size-8">{children}</Boton>
    </Pista>
  )
}

export default function PanelCopiloto({ modo, caso }: { modo: 'lateral' | 'completo'; caso: IdCaso }) {
  const copiloto = useCopiloto()
  const navegar = useNavigate()
  const seleccion = useSeleccion()
  const { contexto: base, error, reintentar } = useContextoCopiloto(caso, seleccion)
  const cobertura = useCobertura().data
  const fiabilidad = useFiabilidad().data
  const catalogo = useCatalogo().data
  const amenazas = useAmenazas().data
  const contexto = useMemo(() => base && { ...base, amenazas, razonador: { ...base.razonador, cobertura, fiabilidad, catalogo } }, [base, amenazas, cobertura, fiabilidad, catalogo])
  const momento = puntoDelCaso(contexto)
  const lateral = modo === 'lateral'

  const ampliar = () => {
    navegar(`/copiloto?caso=${caso}`)
    copiloto.cerrar()
  }
  const reducir = () => {
    copiloto.abrir()
    if ((window.history.state as { idx?: number } | null)?.idx) navegar(-1)
    else navegar(`/?caso=${caso}`)
  }
  const acciones = (borrar?: () => void) => (
    <div className="-mr-1.5 ml-auto flex shrink-0 items-center">
      {borrar && <BotonIcono texto="Borrar la conversación" alPulsar={borrar}><Eraser aria-hidden /></BotonIcono>}
      {lateral ? <BotonIcono texto="Ampliar" alPulsar={ampliar}><Maximize2 aria-hidden /></BotonIcono> : <BotonIcono texto="Reducir" alPulsar={reducir}><Minimize2 aria-hidden /></BotonIcono>}
      {lateral && <BotonIcono texto="Cerrar" alPulsar={copiloto.cerrar}><X aria-hidden /></BotonIcono>}
    </div>
  )
  const cabecera = (borrar?: () => void) => (
    <header className="border-b border-borde px-4">
      <div className="flex h-13 items-center gap-2">
        <MessagesSquare className="size-4 shrink-0 text-acento" aria-hidden />
        <h2 className="shrink-0 text-base">Copiloto</h2>
        {!lateral && <p className="min-w-0 truncate text-sm text-texto-suave">{momento ?? `Sobre ${CASOS[caso].titulo}`}</p>}
        {acciones(borrar)}
      </div>
      {lateral && (
        <div className="pb-3">
          <Segmentos etiqueta="De qué se habla" opciones={OPCIONES} valor={caso} alElegir={copiloto.fijarCaso} />
          {momento && <p className="mt-2 text-xs text-texto-suave">{momento}</p>}
        </div>
      )}
    </header>
  )

  const marco = 'flex h-full min-h-0 flex-col'
  if (error) return <div className={marco}>{cabecera()}<Fallo error={error} reintentar={reintentar} /></div>
  if (!contexto) {
    return (
      <div className={marco}>
        {cabecera()}
        <div role="status" className="p-4"><span className="sr-only">Cargando el Copiloto</span><Huecos alturas={[20, 120, 120]} /></div>
      </div>
    )
  }
  return <Cuerpo key={caso} contexto={contexto} lateral={lateral} cabecera={cabecera} />
}

function Cuerpo({ contexto, lateral, cabecera }: { contexto: ContextoCopiloto; lateral: boolean; cabecera: (borrar?: () => void) => ReactNode }) {
  const { descartar } = useCopiloto()
  const charla = usePreguntar(contexto)
  const cabeDosColumnas = useMedia('(min-width: 64rem)')
  const enColumna = !lateral && cabeDosColumnas
  const { senales } = contexto
  const vigilar = <Senales senales={senales} alDescartar={(id) => descartar(contexto.caso, id)} />
  const vacia = charla.mensajes.length === 0

  const conversacion = (
    <section aria-label="Copiloto" className={lateral ? 'flex h-full min-h-0 flex-col' : 'flex h-full min-h-[calc(100dvh-11rem)] flex-col overflow-hidden rounded-2xl border border-borde bg-superficie md:min-h-0'}>
      {cabecera(vacia ? undefined : charla.borrar)}
      <Conversacion contexto={contexto} charla={charla} amplia={enColumna}>
        {!enColumna && senales.length > 0 && (
          // Con la conversación empezada se pliega, para que no la tape.
          <Plegable key={vacia ? 'abierta' : 'plegada'} abierto={vacia} titulo={`Conviene vigilar (${senales.length})`} className="text-sm">
            {vigilar}
          </Plegable>
        )}
      </Conversacion>
    </section>
  )
  if (!enColumna) return conversacion
  return (
    <div className={cn('grid h-full min-h-0 gap-3', (senales.length > 0 || !vacia) && 'grid-cols-[minmax(0,1fr)_22rem]')}>
      {conversacion}
      {(senales.length > 0 || !vacia) && <aside aria-label="Señales y preguntas" className="grid min-h-0 content-start gap-3 overflow-y-auto">
        {senales.length > 0 && (
          <section aria-labelledby="conviene-vigilar" className="rounded-2xl border border-borde bg-superficie p-4">
            <h2 id="conviene-vigilar" className="mb-3 text-base">Conviene vigilar</h2>
            {vigilar}
          </section>
        )}
        {!vacia && (
          <section aria-labelledby="que-preguntar" className="entrada-pieza rounded-2xl border border-borde bg-superficie p-4">
            <h2 id="que-preguntar" className="mb-3 text-base">Más preguntas</h2>
            <Preguntas temas={temas(contexto)} alPreguntar={charla.enviar} ocupado={charla.enCurso} className="grid gap-4" />
          </section>
        )}
      </aside>}
    </div>
  )
}
