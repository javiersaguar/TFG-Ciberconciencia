/**
 * ¿A qué grupo conocido se parece lo que se está viendo, y qué más convendría buscar? Todas las técnicas de ATT&CK en una
 * rueda, con las vistas en columnas y las de un grupo marcadas.
 *
 *   ?caso=dia2|dia1  ?t=08:04:25  ?actor=G0016  ?tecnica=T1003.001  ?ver=buscar  ?buscar=sand  ?vista=plano
 */
import { useActividad } from '@/api/actividad'
import { useAmenazas } from '@/api/amenazas'
import { useCatalogo, useCobertura } from '@/api/cobertura'
import { Fallo } from '@/componentes/Aviso'
import { SelectorCaso } from '@/componentes/shell/SelectorCaso'
import { CASOS } from '@/estado/caso'
import { useCaso, useParametros } from '@/estado/useCaso'
import { useEscenario } from '@/estado/useEscenario'

import { Actores } from './Actores'

const ADMITIDOS = ['dia2', 'dia1'] as const

export default function PaginaActores() {
  const caso = useCaso(ADMITIDOS)
  const [, cambiar] = useParametros()
  const { escenario, error, refetch } = useEscenario(caso)
  const consultas = [useActividad(CASOS[caso].escenario), useAmenazas(), useCatalogo(), useCobertura()] as const
  const [actividad, amenazas, catalogo, cobertura] = consultas
  const fallo = error ?? consultas.find((c) => c.error)?.error
  return (
    <>
      <SelectorCaso opciones={ADMITIDOS.map((id) => CASOS[id])} valor={caso} alElegir={(id) => cambiar({ caso: id, t: undefined })} />
      {fallo ? (
        <Fallo
          error={fallo}
          reintentar={() => {
            void refetch()
            for (const c of consultas) if (c.error) void c.refetch()
          }}
        />
      ) : !escenario || !actividad.data || !amenazas.data || !catalogo.data || !cobertura.data ? (
        <div role="status" className="hueco h-full max-md:h-[70dvh]">
          <span className="sr-only">Cargando la rueda de técnicas</span>
        </div>
      ) : (
        <Actores key={caso} e={escenario} titulo={CASOS[caso].titulo} actividad={actividad.data} amenazas={amenazas.data} catalogo={catalogo.data} cobertura={cobertura.data} />
      )}
    </>
  )
}
