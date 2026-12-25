/**
 * ¿Cómo se convierte un registro de Windows en un incidente? La arquitectura entera en un dibujo, con lo que ha pasado
 * por cada pieza en el momento del ataque que se elija.
 */
import { useMemo } from 'react'

import { useActividad } from '@/api/actividad'
import { useIncidentes } from '@/api/incidentes'
import { Fallo } from '@/componentes/Aviso'
import { SelectorCaso } from '@/componentes/shell/SelectorCaso'
import { LineaTiempo } from '@/componentes/tiempo/LineaTiempo'
import { marcas } from '@/componentes/tiempo/marcas'
import { useReproductor } from '@/componentes/tiempo/useReproductor'
import { useMedia } from '@/componentes/useMedia'
import type { Actividad } from '@/dominio/actividad'
import type { Escenario } from '@/dominio/escenario'
import type { Incidente } from '@/dominio/incidente'
import { CASOS } from '@/estado/caso'
import { useCaso, useParametros } from '@/estado/useCaso'
import { useEscenario } from '@/estado/useEscenario'
import { useTiempo } from '@/estado/useTiempo'
import { cn } from '@/lib/utils'

import { estadoEn } from './cifras'
import { Ficha } from './Ficha'
import { Lienzo } from './Lienzo'
import { Lista } from './Lista'
import { esPieza, type IdPieza } from './piezas'

const ADMITIDOS = ['dia2', 'dia1'] as const

export default function PaginaGrafo() {
  const caso = useCaso(ADMITIDOS)
  const [, cambiar] = useParametros()
  const { escenario, error, refetch } = useEscenario(caso)
  const actividad = useActividad(CASOS[caso].escenario)
  const incidentes = useIncidentes()
  const fallo = error ?? actividad.error ?? incidentes.error
  return (
    <>
      <SelectorCaso opciones={ADMITIDOS.map((id) => CASOS[id])} valor={caso} alElegir={(id) => cambiar({ caso: id, t: undefined })} />
      {fallo ? (
        <Fallo error={fallo} reintentar={() => void (error ? refetch() : actividad.error ? actividad.refetch() : incidentes.refetch())} />
      ) : !escenario || !actividad.data || !incidentes.data ? (
        <div role="status" className="flex h-full flex-col gap-3 max-md:h-[70dvh]">
          <span className="sr-only">Cargando el flujo de datos</span>
          <div className="hueco flex-1" />
          <div className="hueco h-17" />
        </div>
      ) : (
        <Flujo key={caso} e={escenario} actividad={actividad.data} incidentes={incidentes.data.incidentes} />
      )}
    </>
  )
}

function Flujo({ e, actividad, incidentes }: { e: Escenario; actividad: Actividad; incidentes: readonly Incidente[] }) {
  const [params, cambiar] = useParametros()
  const pedida = params.get('pieza')
  const elegida = esPieza(pedida) ? pedida : undefined
  const { elegido, momento, alMover, alFijar } = useTiempo(e)
  const paradas = useMemo(() => marcas(e).map((m) => m.en), [e])
  const reproductor = useReproductor({ inicio: e.inicio, fin: e.fin, momento: elegido, alMover, alFijar, paradas })
  const estado = useMemo(() => estadoEn(e, actividad, incidentes, momento), [e, actividad, incidentes, momento])
  // En una pantalla estrecha el dibujo no se podría leer: las mismas piezas van en una lista.
  const cabe = useMedia('(min-width: 1180px)')
  const elegir = (id: IdPieza | undefined) => cambiar({ pieza: id })

  const ficha = elegida && (
    <aside aria-label="Pieza elegida" className={cn('flex flex-col overflow-hidden rounded-2xl border border-borde bg-superficie shadow-tarjeta', cabe && 'min-h-0 w-88 shrink-0')}>
      <Ficha id={elegida} escenario={e} actividad={actividad} estado={estado} alElegir={elegir} />
    </aside>
  )

  return (
    <div
      className="flex flex-col gap-3 md:h-full"
      onKeyDown={(ev) => {
        if (ev.key !== 'Escape' || !elegida || ev.defaultPrevented) return
        ev.preventDefault()
        elegir(undefined)
      }}
    >
      {cabe ? (
        <Lienzo estado={estado} minutos={actividad.minutos} elegida={elegida} alElegir={elegir} enMarcha={reproductor.enMarcha}>
          {ficha}
        </Lienzo>
      ) : (
        <div className="md:-mx-1 md:min-h-0 md:flex-1 md:overflow-y-auto md:px-1">{ficha ?? <Lista estado={estado} alElegir={elegir} />}</div>
      )}
      <LineaTiempo escenario={e} alertas={actividad.alertas} momento={elegido} alMover={alMover} alFijar={alFijar} reproductor={reproductor} principal className={cn(!cabe && 'order-first')} />
    </div>
  )
}
