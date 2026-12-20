/**
 * El mismo mapa en volumen. La escena es la de `/conciencia`; aquí solo se enseña, y lleva debajo qué significa cada
 * línea. La ruta posible aparece cuando aparece en el grafo, después de un salto: las dos vistas cuentan lo mismo.
 */
import { lazy, Suspense } from 'react'

import { procedenciaMapa, type Mapa } from './escena'
import type { Proyeccion } from './proyeccion'

const Maqueta3D = lazy(() => import('../conciencia/Maqueta3D'))

const nada = () => {}

interface Props {
  proyeccion: Proyeccion
  mapa: Mapa
  /** El hito acaba de llegar: un punto recorre el salto. */
  anima: boolean
  alVolver: () => void
}

export function EscenaMaqueta({ proyeccion, mapa, anima, alVolver }: Props) {
  const hayRuta = mapa.ruta.length > 0
  return (
    <div className="demo-maqueta">
      <Suspense fallback={<p className="demo-vacio">Preparando la maqueta…</p>}>
        <Maqueta3D
          {...proyeccion}
          ruta={hayRuta ? proyeccion.ruta : null}
          acciones={[]}
          enMarcha={anima}
          soloLectura
          alIniciar={nada}
          alPausar={nada}
          alVolverA2D={alVolver}
        />
      </Suspense>
      <p className="demo-procedencia-mapa">{procedenciaMapa(proyeccion.org)}</p>
      {mapa.saltos.length > 0 && (
        <ul className="demo-leyenda" aria-label="Qué significa cada línea">
          <li data-linea="salto">Salto detectado</li>
          {hayRuta && <li data-linea="ruta">Ruta posible</li>}
          <li>Conexión de red</li>
        </ul>
      )}
    </div>
  )
}
