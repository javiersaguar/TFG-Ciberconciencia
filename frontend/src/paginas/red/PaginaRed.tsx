/**
 * ¿Qué tiene el atacante ahora mismo y cómo se le para? La red entera, en 3D o en plano, con un ataque real grabado o
 * con la simulación de Helios.
 *
 *   ?caso=dia2|dia1|helios  ?t=08:04:25 (en Helios, segundos)  ?ver=medidas|historia  ?equipo=NEWYORK  ?vista=plano
 *   ?medidas=aislar:UTICA   ?tomados=NASHUA                    lo que se prueba y lo que se supone
 */
import { Navigate } from 'react-router'

import { useActividad } from '@/api/actividad'
import { useEvidencias } from '@/api/incidentes'
import { Fallo } from '@/componentes/Aviso'
import { SelectorCaso } from '@/componentes/shell/SelectorCaso'
import { CASOS } from '@/estado/caso'
import { useCaso, useEnlace, useParametros } from '@/estado/useCaso'
import { useEscenario } from '@/estado/useEscenario'

import { RedReal } from './RedReal'
import { RedSimulada } from './RedSimulada'

const ADMITIDOS = ['dia2', 'dia1', 'helios'] as const

export default function PaginaRed() {
  const caso = useCaso(ADMITIDOS)
  const [params, cambiar] = useParametros()
  const enlace = useEnlace()
  // El mundo estaba aquí dentro; ahora tiene su apartado.
  if (params.get('ambito') === 'mundo') return <Navigate to={enlace('/mapa', { caso, ver: 'ataque' })} replace />
  return (
    <>
      <SelectorCaso
        opciones={ADMITIDOS.map((id) => CASOS[id])}
        valor={caso}
        alElegir={(id) => cambiar({ caso: id, org: undefined, t: undefined, equipo: undefined, medidas: undefined, tomados: undefined })}
      />
      {caso === 'helios' ? <RedSimulada /> : <Real key={caso} caso={caso} />}
    </>
  )
}

function Real({ caso }: { caso: 'dia1' | 'dia2' }) {
  const { escenario, error, refetch } = useEscenario(caso)
  const actividad = useActividad(CASOS[caso].escenario)
  const pruebas = useEvidencias(escenario?.incidentes.map((i) => i.id) ?? [])
  const fallo = error ?? actividad.error ?? pruebas.error
  if (fallo) {
    return (
      <Fallo
        error={fallo}
        reintentar={() => {
          void refetch()
          void actividad.refetch()
          pruebas.refetch()
        }}
      />
    )
  }
  if (!escenario || !actividad.data || !pruebas.evidencias) {
    return (
      <div role="status" className="hueco h-full">
        <span className="sr-only">Cargando la red</span>
      </div>
    )
  }
  return <RedReal e={escenario} actividad={actividad.data} evidencias={pruebas.evidencias} />
}
