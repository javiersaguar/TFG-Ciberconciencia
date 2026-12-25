import { useState } from 'react'
import { Link } from 'react-router'

import { useCatalogo } from '@/api/cobertura'
import { ENLACE } from '@/componentes/clases'
import { Hallazgo } from '@/componentes/Hallazgo'
import { Lamina } from '@/componentes/Lamina'
import { Plegable } from '@/componentes/Plegable'
import { TACTICA_ES } from '@/dominio/cobertura'
import { cadena, type Eslabon, type Evaluacion } from '@/dominio/evaluacion'
import { porciento } from '@/dominio/texto'

import { Cadena } from './Cadena'
import { MapaAcciones } from './MapaAcciones'
import { Cuadros, Datos, Falta } from './piezas'

export function Deteccion({ evaluacion: e }: { evaluacion: Evaluacion }) {
  const catalogo = useCatalogo()
  const [clave, setClave] = useState<Eslabon['clave']>()
  const eslabones = cadena(e.acciones.pasos)
  const elegido = eslabones.find((x) => x.clave === clave)
  const [, prueba, , alerta] = eslabones
  const { tecnicas: t } = e
  return (
    <>
      <Hallazgo titulo={`Avisa de ${alerta.cuantas} de las ${prueba.cuantas} acciones que dejan prueba`}>
        El ejercicio de APT29 de MITRE tiene {e.acciones.pasos.length} acciones en dos días. Se ha mirado una a una si queda en los registros, si salta alguna alerta con ella y si acaba en un incidente.
      </Hallazgo>

      <Lamina titulo="Dónde se pierde cada acción">
        <Cadena eslabones={eslabones} elegido={elegido} alElegir={setClave} />
        <div className="mt-5 border-t border-borde pt-5">
          <MapaAcciones acciones={e.acciones.pasos} catalogo={catalogo.data} llega={elegido?.llega} />
        </div>
      </Lamina>

      <Lamina
        titulo={`La misma prueba con otras ${t.capturas} capturas`}
        detalle={`De ${t.esperadas} veces que se usa una técnica conocida, salta una regla que la nombra en ${t.vistas}: el ${porciento(t.cobertura.valor)}, con un margen del ${porciento(t.cobertura.ic![0])} al ${porciento(t.cobertura.ic![1])}.`}
      >
        <Tacticas tacticas={t.porTactica} catalogo={catalogo.data} />
      </Lamina>

      <Datos>
        <li>
          Algunas reglas públicas se escribieron a partir de este mismo ejercicio. <strong>Sin ellas, las acciones con alerta siguen siendo {e.acciones.sinReglasPropias}.</strong>
        </li>
        <li>
          Hay varias formas de robar las contraseñas que Windows guarda en memoria. En una colección aparte, <strong>reconoce {t.lsass.vistas} de {t.lsass.total}</strong>.
        </li>
        <li>
          Qué técnicas se han visto alguna vez, y cuáles tienen regla pero nunca han saltado, está en la{' '}
          <Link to="/attack" className={ENLACE}>
            matriz de ATT&CK
          </Link>
          .
        </li>
      </Datos>

      <Plegable titulo="Cómo se ha medido">
        <p className="max-w-[72ch] text-texto-suave">
          Primero se escribió qué registro demostraría cada acción, con su equipo y su hora, y después se cruzó con las alertas. Cuenta como vista si salta una alerta sobre ese mismo registro. En las otras capturas la prueba es más amplia: vale cualquier alerta que nombre la técnica.
        </p>
      </Plegable>
      <Falta>Repetirlo con un ataque que no se haya usado para escribir ni ajustar nada. Hay otro ejercicio, el de APT3, reservado para eso.</Falta>
    </>
  )
}

function Tacticas({ tacticas, catalogo }: { tacticas: Evaluacion['tecnicas']['porTactica']; catalogo: ReturnType<typeof useCatalogo>['data'] }) {
  const orden = [...tacticas].sort((a, b) => b.esperadas - a.esperadas)
  return (
    <ul className="grid gap-y-2">
      {orden.map((t) => {
        const clave = catalogo?.tacticas.find((x) => x.id === t.tactica)?.clave
        return (
          <li key={t.tactica} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 sm:grid-cols-[11rem_minmax(0,1fr)_auto]">
            <span>{clave ? TACTICA_ES[clave] : t.tactica}</span>
            <span className="max-sm:order-last max-sm:col-span-full">
              <Cuadros grupos={[{ cuantos: t.vistas, clase: 'bg-acento' }, { cuantos: t.esperadas - t.vistas, clase: 'border border-borde-fuerte' }]} />
            </span>
            <span className="cifra text-sm text-texto-suave">
              <strong className="text-base font-semibold text-texto">{t.vistas}</strong> de {t.esperadas}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
