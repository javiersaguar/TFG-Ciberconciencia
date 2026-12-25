/**
 * Qué está pasando, qué se hace primero y cuánto hay detrás. Es lo que se ve al abrir Zenit.
 *
 * Todo se refiere al ataque elegido (`?caso=dia2|dia1`) salvo el último bloque, que suma todas las capturas.
 */
import { useActividad } from '@/api/actividad'
import { useEvidencias, useIncidentes } from '@/api/incidentes'
import { Fallo } from '@/componentes/Aviso'
import { Huecos } from '@/componentes/Cargando'
import { SelectorCaso } from '@/componentes/shell/SelectorCaso'
import { CASOS } from '@/estado/caso'
import { useCaso, useParametros } from '@/estado/useCaso'
import { useEscenario } from '@/estado/useEscenario'

import { Alertas } from './Alertas'
import { Cola } from './Cola'
import { Embudo } from './Embudo'
import { Portada } from './Portada'
import { Tacticas } from './Tacticas'
import { TodasLasCapturas } from './TodasLasCapturas'

const ADMITIDOS = ['dia2', 'dia1'] as const

export default function PaginaResumen() {
  const caso = useCaso(ADMITIDOS)
  const [, cambiar] = useParametros()
  return (
    <>
      <SelectorCaso opciones={ADMITIDOS.map((id) => CASOS[id])} valor={caso} alElegir={(id) => cambiar({ caso: id })} />
      <Ataque key={caso} caso={caso} />
    </>
  )
}

function Ataque({ caso }: { caso: 'dia1' | 'dia2' }) {
  const { escenario: e, error, refetch } = useEscenario(caso)
  const actividad = useActividad(CASOS[caso].escenario)
  const incidentes = useIncidentes()
  const pruebas = useEvidencias(e?.incidentes.map((i) => i.id) ?? [])
  const fallo = error ?? actividad.error ?? incidentes.error
  if (fallo) {
    return (
      <Fallo
        error={fallo}
        reintentar={() => {
          void refetch()
          void actividad.refetch()
          void incidentes.refetch()
        }}
      />
    )
  }
  if (!e || !actividad.data || !incidentes.data) return <Cargando />
  const suyos = incidentes.data.incidentes.filter((i) => i.captura === e.captura)
  return (
    <div className="@container">
      <div className="grid gap-4">
        <Portada e={e} actividad={actividad.data} evidencias={pruebas.evidencias} />
        <Embudo e={e} actividad={actividad.data} incidentes={suyos} caso={caso} />
        <div className="grid gap-4 @min-[56rem]:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <Cola incidentes={suyos} evidencias={pruebas.evidencias} sinPruebas={Boolean(pruebas.error)} caso={caso} />
          <Alertas e={e} alertas={actividad.data.alertas} />
        </div>
        <div className="grid gap-4 @min-[56rem]:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <Tacticas e={e} alertas={actividad.data.alertas} caso={caso} />
          <TodasLasCapturas />
        </div>
      </div>
    </div>
  )
}

function Cargando() {
  return (
    <div role="status" className="@container grid gap-4">
      <span className="sr-only">Cargando el resumen</span>
      <Huecos alturas={[400, 92]} />
      <div className="grid gap-4 @min-[56rem]:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]" aria-hidden>
        <Huecos alturas={[340]} />
        <Huecos alturas={[340]} />
      </div>
    </div>
  )
}
