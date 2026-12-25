import { Link } from 'react-router'

import { ENLACE } from '@/componentes/clases'
import { Hallazgo } from '@/componentes/Hallazgo'
import { Lamina } from '@/componentes/Lamina'
import { Plegable } from '@/componentes/Plegable'
import type { Evaluacion } from '@/dominio/evaluacion'
import { cn } from '@/lib/utils'

import { Datos, Falta, Leyenda } from './piezas'

const DE_ENTRADA = 'bg-acento'
const TRAS_AJUSTE = 'bg-calor-2 dark:bg-calor-3'
const DIA: Record<string, { titulo: string; caso: string }> = {
  'apt29-day1': { titulo: 'APT29, día 1', caso: 'dia1' },
  'apt29-day2': { titulo: 'APT29, día 2', caso: 'dia2' },
}

export function Rutas({ evaluacion: e }: { evaluacion: Evaluacion }) {
  const total = e.razonador.reduce((n, r) => n + r.total, 0)
  const antes = e.razonador.reduce((n, r) => n + r.antes, 0)
  const equivocados = e.razonador.reduce((n, r) => n + r.conPatronEquivocado, 0)
  return (
    <>
      <Hallazgo titulo={`Explica ${antes} de los ${total} incidentes con mapa de la red`}>
        Explicar un incidente es reconstruir, paso a paso y con pruebas, cómo pudo llegar el atacante hasta ahí. Solo se puede hacer donde se conoce la red: los dos días de APT29.
      </Hallazgo>

      <Lamina titulo="Con las reglas originales y tras ajustarlas">
        <ul className="grid gap-5">
          {e.razonador.map((r) => (
            <li key={r.escenario} className="grid items-center gap-x-6 gap-y-2 sm:grid-cols-[9rem_auto_minmax(0,1fr)]">
              <Link to={`/incidentes?caso=${DIA[r.escenario]?.caso}`} className={cn(ENLACE, 'justify-self-start')}>
                {DIA[r.escenario]?.titulo ?? r.escenario}
              </Link>
              <span aria-hidden className="flex gap-1.5">
                {Array.from({ length: r.total }, (_, i) => (
                  <span key={i} className={cn('size-9 rounded-lg', i < r.antes ? DE_ENTRADA : i < r.ahora ? TRAS_AJUSTE : 'border border-borde-fuerte')} />
                ))}
              </span>
              <span className="text-texto-suave">
                <strong className="cifra font-semibold text-texto">
                  {r.antes} de {r.total}
                </strong>
                {r.ahora > r.antes ? `, y ${r.ahora} tras ajustar las reglas` : ', con y sin el ajuste'}
              </span>
            </li>
          ))}
        </ul>
        <Leyenda
          className="mt-5"
          claves={[
            { texto: 'Explicado con las reglas originales', clase: DE_ENTRADA },
            { texto: 'Solo tras el ajuste', clase: TRAS_AJUSTE },
          ]}
        />
        <p className="mt-3 max-w-[72ch] text-texto-suave">Las reglas se escribieron mirando el primer día y se ajustaron mirando el segundo. Por eso la cifra que vale es la primera del segundo día: era la única que el sistema no había visto.</p>
      </Lamina>

      <Datos>
        <li>
          <strong>En {e.siguiente.aciertos} de {e.siguiente.total} ocasiones</strong> el paso que dio después el atacante estaba entre los que el sistema daba por posibles en ese momento. En las otras dos volvió a robar una cuenta que ya tenía.
        </li>
        {equivocados > 0 && (
          <li>
            {equivocados === 1 ? 'Uno de los explicados tiene' : `${equivocados} de los explicados tienen`} mal el tipo de ataque: <strong>que una ruta sea posible no demuestra que ocurriera</strong>.
          </li>
        )}
        <li>
          Cada ruta, con sus pasos y sus pruebas, está en el{' '}
          <Link to="/ataque" className={ENLACE}>
            grafo de ataque
          </Link>
          .
        </li>
      </Datos>

      <Plegable titulo="Cómo se ha medido">
        <p className="max-w-[72ch] text-texto-suave">
          Las reglas dicen qué necesita cada paso (una cuenta, un permiso, un equipo ya tomado) y qué consigue. Un incidente está explicado si se llega a él encadenando pasos que cumplen sus requisitos, en orden y desde la entrada.
        </p>
      </Plegable>
      <Falta>Probarlo en una red y con un ataque que no se conocieran al escribir las reglas.</Falta>
    </>
  )
}
