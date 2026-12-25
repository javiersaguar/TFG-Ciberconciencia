/**
 * Helios: un ataque inventado que avanza en directo mientras se decide cómo pararlo. La simulación sigue su curso
 * aunque se cambie de página: el Copiloto y el plan leen el mismo reloj.
 */
import { useMemo } from 'react'

import { PanelLienzo } from '@/componentes/PanelLienzo'
import { Titular } from '@/componentes/Titular'
import { useParametros } from '@/estado/useCaso'
import type { Recomendacion } from '@/paginas/conciencia/asistente/reglas'
import { HELIOS as org } from '@/paginas/conciencia/organizaciones/helios'

import { BarraSimulada } from './BarraSimulada'
import { Marco } from './Marco'
import { FichaActivo } from './panel/FichaActivo'
import { HistoriaSimulada } from './panel/HistoriaSimulada'
import { MedidasSimuladas } from './panel/MedidasSimuladas'
import { leerPestana, PESTANAS } from './panel/pestanas'
import { SituacionSimulada } from './panel/SituacionSimulada'
import { analizar, titularSimulado } from './simulada'
import { useHelios } from './useHelios'
import { vistaSimulada } from './vista'

export function RedSimulada() {
  const [params, cambiar] = useParametros()
  const mando = useHelios()
  const { simulaciones, iniciar, fijarTiempo, aplicar } = mando
  const sim = simulaciones[org.id]
  const analisis = useMemo(() => analizar(org, sim), [sim])
  const { ev, ruta, riesgo, recomendaciones, aplicadas } = analisis
  const vista = useMemo(() => vistaSimulada(org, ev, ruta, riesgo), [ev, ruta, riesgo])

  const ver = leerPestana(params.get('ver')) ?? 'situacion'
  const equipo = params.get('equipo')
  const nodo = vista.nodos.find((n) => n.id === equipo)
  const ultimo = ev.ocurridos.at(-1)
  const poner = ({ clave, titulo, efecto }: Recomendacion) => aplicar(org.id, { clave, titulo, efecto })
  const ir = (t: number) => fijarTiempo(org.id, t)

  return (
    <Marco
      vista={vista}
      titular={
        <Titular titulo={titularSimulado(org, ev)}>
          {ultimo ? (
            <>
              <span className="cifra font-medium text-texto">{ultimo.hora}</span> {ultimo.titulo}
            </>
          ) : (
            'Simula un ciberataque y decide cómo pararlo mientras avanza.'
          )}
        </Titular>
      }
      capas={['conexiones', 'posibles']}
      elegido={nodo?.id}
      alElegir={(id) => cambiar({ equipo: id })}
      enMarcha={sim.enMarcha}
      alSeguir={() => !sim.enMarcha && iniciar(org.id)}
      panel={
        <PanelLienzo
          etiqueta="Qué ver del ataque"
          pestanas={PESTANAS}
          ver={ver}
          alVer={(v) => cambiar({ ver: v === 'situacion' ? undefined : v, equipo: undefined })}
          ficha={nodo && <FichaActivo org={org} analisis={analisis} nodo={nodo} alAplicar={poner} />}
          deQuien={equipo ?? undefined}
          alCerrarFicha={() => cambiar({ equipo: undefined })}
        >
          {ver === 'situacion' && <SituacionSimulada org={org} analisis={analisis} segundo={sim.tiempo} alElegir={(id) => cambiar({ equipo: id })} alVerMedidas={() => cambiar({ ver: 'medidas' })} />}
          {ver === 'medidas' && <MedidasSimuladas org={org} empezado={ev.empezado} recomendaciones={recomendaciones} aplicadas={aplicadas} alAplicar={poner} />}
          {ver === 'historia' && <HistoriaSimulada org={org} ev={ev} aplicadas={aplicadas} alIr={ir} />}
        </PanelLienzo>
      }
      tiempo={<BarraSimulada org={org} ev={ev} mando={mando} />}
    />
  )
}
