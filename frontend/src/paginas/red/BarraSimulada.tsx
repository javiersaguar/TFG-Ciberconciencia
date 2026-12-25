/** La barra del tiempo de la simulación, con un paso del atacante en cada marca. La comparten la red y el mundo. */
import { Pause, Play, RotateCcw } from 'lucide-react'
import { useMemo } from 'react'

import { Boton } from '@/componentes/Boton'
import { Barra } from '@/componentes/tiempo/Barra'
import { PASO_RELOJ_MS } from '@/paginas/conciencia/estadoSimulaciones'
import type { Organizacion } from '@/paginas/conciencia/modelo'
import type { Evaluacion } from '@/paginas/conciencia/simulacion'
import type { useSimulaciones } from '@/paginas/conciencia/useSimulaciones'

import { marcasSimuladas, relojEscenario } from './simulada'

const VELOCIDADES = [1, 2, 4] as const

interface Props {
  org: Organizacion
  ev: Evaluacion
  /** El resultado de `useSimulaciones`: el reloj sigue aunque se cambie de página. */
  mando: ReturnType<typeof useSimulaciones>
}

export function BarraSimulada({ org, ev, mando: { simulaciones, iniciar, pausar, reiniciar, fijarVelocidad, fijarTiempo } }: Props) {
  const sim = simulaciones[org.id]
  const marcas = useMemo(() => marcasSimuladas(org, ev), [org, ev])
  const saltos = useMemo(() => org.pasos.map((p) => p.t).sort((a, b) => a - b), [org])
  const ir = (t: number) => fijarTiempo(org.id, t)
  const accion = sim.enMarcha ? 'Pausar' : ev.empezado && !ev.terminado ? 'Reanudar' : 'Simular ciberataque'
  return (
    <Barra
      etiqueta="Momento de la simulación"
      inicio={0}
      fin={ev.duracion}
      valor={Math.min(sim.tiempo, ev.duracion)}
      texto={relojEscenario(org, sim.tiempo)}
      detalle="Hora del escenario"
      extremos={[relojEscenario(org, 0), relojEscenario(org, ev.duracion)]}
      marcas={marcas}
      saltos={saltos}
      enMarcha={sim.enMarcha}
      tic={PASO_RELOJ_MS}
      parar={() => sim.enMarcha && pausar(org.id)}
      alMover={ir}
      alFijar={ir}
      mandos={
        <>
          <Boton tono="principal" onClick={() => (sim.enMarcha ? pausar(org.id) : iniciar(org.id))} className="min-w-32">
            {sim.enMarcha ? <Pause aria-hidden /> : <Play aria-hidden />}
            {accion}
          </Boton>
          <Boton tamano="icono" tono="neutro" aria-label="Reiniciar" title="Reiniciar" disabled={!ev.empezado} onClick={() => reiniciar(org.id)}>
            <RotateCcw aria-hidden />
          </Boton>
          <Boton
            tamano="icono"
            tono="neutro"
            className="cifra text-sm"
            aria-label={`Velocidad ×${sim.velocidad}. Cambiar`}
            title="Velocidad"
            onClick={() => fijarVelocidad(org.id, VELOCIDADES[(VELOCIDADES.indexOf(sim.velocidad) + 1) % VELOCIDADES.length])}
          >
            ×{sim.velocidad}
          </Boton>
        </>
      }
    />
  )
}
