import { Link } from 'react-router'

import { ENLACE } from '@/componentes/clases'
import { Hallazgo } from '@/componentes/Hallazgo'
import { Lamina } from '@/componentes/Lamina'
import { Plegable } from '@/componentes/Plegable'
import type { Campanas, Evaluacion } from '@/dominio/evaluacion'
import { NOMBRE_PATRON, PATRONES } from '@/dominio/patrones'
import { miles, porciento } from '@/dominio/texto'

import { Cuadros, Datos, Falta, Intervalos, Leyenda } from './piezas'

const BIEN = 'bg-acento'
const OTRO = 'bg-calor-3 dark:bg-calor-4'
const NADA = 'border border-borde-fuerte'

export function Incidentes({ evaluacion: e }: { evaluacion: Evaluacion }) {
  const { total, patrones, comparacion: c, contraste, normal } = e.campanas
  return (
    <>
      <Hallazgo titulo={`De ${total.campanas} incidentes, ${total.correctas} dicen bien lo que pasó`}>
        Otros {total.otroPatron} avisan de un ataque de verdad, pero de otro tipo, y {total.ruido} son ruido. Es decir, {total.correctas + total.otroPatron} de los {total.campanas} apuntan a algo malicioso.
      </Hallazgo>

      <Lamina titulo="Lo que da y lo que se le escapa" detalle="Cada cuadro es un incidente.">
        <div className="grid gap-y-5">
          <p aria-hidden className="grid grid-cols-2 gap-x-8 font-medium text-texto-suave max-md:hidden">
            <span>Los que ha dado</span>
            <span>Los que tenía que dar</span>
          </p>
          {PATRONES.map((p) => (
            <Patron key={p} nombre={NOMBRE_PATRON[p]} c={patrones[p]} />
          ))}
        </div>
        <Leyenda
          className="mt-5"
          claves={[
            { texto: 'Correcto', clase: BIEN },
            { texto: 'Malicioso, de otro tipo', clase: OTRO },
            { texto: 'Ruido o sin detectar', clase: NADA },
          ]}
        />
      </Lamina>

      <Lamina titulo="Antes y ahora" detalle={`Las mismas ${c.capturas} capturas, con la primera versión de la correlación y con la de ahora.`}>
        <Intervalos
          titulo="Antes y después de revisar la correlación"
          comoTexto={porciento}
          filas={[
            { nombre: 'Aciertos, antes', medida: c.antes.precision },
            { nombre: 'Aciertos, ahora', medida: c.ahora.precision, elegida: true },
            { nombre: 'Encontrados, antes', medida: c.antes.cobertura },
            { nombre: 'Encontrados, ahora', medida: c.ahora.cobertura, elegida: true },
          ]}
        />
        <p className="mt-3 max-w-[72ch] text-pretty text-texto-suave">
          Acierta {puntos(c.diferencia.precision.valor)} puntos más (entre {puntos(c.diferencia.precision.ic![0])} y {puntos(c.diferencia.precision.ic![1])}) y encuentra {puntos(c.diferencia.cobertura.valor)} puntos más (entre{' '}
          {puntos(c.diferencia.cobertura.ic![0])} y {puntos(c.diferencia.cobertura.ic![1])}). La versión nueva se ajustó con estas capturas, así que con otras la mejora puede ser menor.
        </p>
      </Lamina>

      <Datos>
        <li>
          <strong>{miles(total.enCampanas)} alertas se quedan en {total.campanas} incidentes.</strong> Las otras {miles(total.alertas - total.enCampanas)} no encajan en ningún patrón y se ven, agrupadas, en{' '}
          <Link to="/alertas" className={ENLACE}>
            Alertas
          </Link>
          .
        </li>
        <li>
          Con {normal.equipos} equipos en uso normal durante {Math.round(normal.horas)} horas saltaron {normal.alertas} alertas y <strong>{normal.campanas === 0 ? 'ningún incidente' : `${normal.campanas} incidentes`}</strong>.
        </li>
        <li>
          Al volver a mirar los registros, <strong>{contraste.compatibles} incidentes tienen una prueba clara</strong>, {contraste.otroPatron} apuntan a otro tipo y en {contraste.dudosos} los registros no bastan para decidirlo.
        </li>
      </Datos>

      <Plegable titulo="Cómo se ha medido">
        <p className="max-w-[72ch] text-texto-suave">
          Cada captura pública dice qué ataque contiene. Un incidente es correcto si su tipo coincide con ese ataque. Los márgenes salen de repetir la cuenta 10.000 veces quitando y repitiendo capturas enteras al azar.
        </p>
      </Plegable>
      <Falta>Que dos personas revisen los mismos casos sin saber qué dijo el sistema. Por ahora, si un incidente es correcto lo ha decidido el autor del trabajo.</Falta>
    </>
  )
}

const puntos = (v: number) => (v * 100).toLocaleString('es-ES', { maximumFractionDigits: 1 })

function Patron({ nombre, c }: { nombre: string; c: Campanas }) {
  return (
    <section aria-label={nombre} className="grid gap-x-8 gap-y-2 md:grid-cols-2">
      <h4 className="font-semibold md:col-span-2">{nombre}</h4>
      <div>
        <Cuadros grupos={[{ cuantos: c.correctas, clase: BIEN }, { cuantos: c.otroPatron, clase: OTRO }, { cuantos: c.ruido, clase: NADA }]} />
        <p className="cifra mt-1.5 text-sm text-texto-suave">
          <strong className="text-base font-semibold text-texto">{c.correctas}</strong> de {c.campanas} correctos
          {c.precision.ic && `, entre el ${porciento(c.precision.ic[0])} y el ${porciento(c.precision.ic[1])}`}
        </p>
      </div>
      <div>
        <Cuadros grupos={[{ cuantos: c.cubiertos, clase: BIEN }, { cuantos: c.esperados - c.cubiertos, clase: NADA }]} />
        <p className="cifra mt-1.5 text-sm text-texto-suave">
          <strong className="text-base font-semibold text-texto">{c.cubiertos}</strong> de {c.esperados} encontrados
          {c.cobertura.ic && `, entre el ${porciento(c.cobertura.ic[0])} y el ${porciento(c.cobertura.ic[1])}`}
        </p>
      </div>
    </section>
  )
}
