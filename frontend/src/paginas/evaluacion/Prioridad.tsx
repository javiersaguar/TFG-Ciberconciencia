import { Link } from 'react-router'

import { ENLACE } from '@/componentes/clases'
import { Hallazgo } from '@/componentes/Hallazgo'
import { Lamina } from '@/componentes/Lamina'
import { Plegable } from '@/componentes/Plegable'
import { conSigno, decimal, type Evaluacion, type OrdenIncidentes } from '@/dominio/evaluacion'
import { mayuscula } from '@/dominio/texto'

import { Datos, Falta, Intervalos, Pesas } from './piezas'

const NOMBRE: Record<OrdenIncidentes, string> = {
  zenit: 'Prioridad de Zenit',
  confianza: 'Solo la confianza',
  avance: 'Solo el avance',
  severidad: 'Solo la severidad',
}
const AZAR = { valor: 0.5, texto: 'al azar' }
const ESCALA = [0.25, 1] as const
const MARCAS = [0.25, 0.75, 1]

export function Prioridad({ evaluacion: e }: { evaluacion: Evaluacion }) {
  const { alertas, primeras, incidentes, diferencia } = e.prioridad
  const de = (orden: OrdenIncidentes) => incidentes.find((o) => o.orden === orden)!
  const [zenit, severidad] = [de('zenit'), de('severidad')]
  const gana = alertas.escenarios.filter((s) => s.variedad > s.severidad).length
  const cortes = primeras.flatMap((d) => d.cortes)
  const ganaNivel = cortes.filter((c) => c.severidad > c.variedad).length
  return (
    <>
      <Hallazgo titulo="La variedad ordena mejor la lista entera. En las primeras filas gana el nivel">
        Una alerta sube por variedad si en su equipo saltan a la vez otras reglas distintas. El nivel lo pone el autor de cada regla. Los dos órdenes están en{' '}
        <Link to="/alertas" className={ENLACE}>
          Alertas
        </Link>
        .
      </Hallazgo>

      <Lamina
        titulo="La lista entera"
        detalle={`En ${gana} de ${alertas.escenarios.length} redes de prueba ajenas al proyecto ordena mejor la variedad: ${decimal(alertas.variedad)} de media frente a ${decimal(alertas.severidad)}. Un 1 es el orden perfecto, con todo lo malicioso arriba.`}
      >
        <Pesas
          titulo="Orden de las alertas en cada red de prueba"
          claves={['Por nivel', 'Por variedad']}
          escala={ESCALA}
          marcas={MARCAS}
          referencia={AZAR}
          filas={alertas.escenarios.map((s) => ({ nombre: mayuscula(s.nombre), valores: [s.severidad, s.variedad] }))}
        />
      </Lamina>

      <Lamina
        titulo="Las primeras filas"
        detalle={`Con poco tiempo solo se miran las primeras. Son los pasos del ataque de APT29 que quedan a la vista: el nivel enseña más en ${ganaNivel} de ${cortes.length} casos.`}
      >
        <div className="grid gap-x-10 gap-y-6 lg:grid-cols-2">
          {primeras.map((d) => (
            <div key={d.dia}>
              <h4 className="mb-2 font-medium">
                Día {d.dia} <span className="font-normal text-texto-suave">{d.pasos} pasos con alerta</span>
              </h4>
              <Pesas
                titulo={`Pasos a la vista el día ${d.dia}`}
                claves={['Por nivel', 'Por variedad']}
                escala={[0, d.pasos]}
                marcas={[0, d.pasos]}
                comoTexto={(v) => decimal(v, 1)}
                comoMarca={String}
                filas={d.cortes.map((c) => ({ nombre: `Primeras ${c.filas}`, valores: [c.severidad, c.variedad] }))}
              />
            </div>
          ))}
        </div>
      </Lamina>

      <Lamina
        titulo="Los incidentes"
        detalle={`La ventaja no está demostrada. La prioridad de Zenit queda por delante, pero la diferencia con usar solo la severidad es de ${conSigno(diferencia.valor)}, con un margen de ${conSigno(diferencia.ic![0])} a ${conSigno(diferencia.ic![1])}: puede ser casualidad.`}
      >
        <Intervalos
          titulo="Orden de los incidentes según el criterio"
          escala={ESCALA}
          marcas={MARCAS}
          referencia={AZAR}
          filas={[...incidentes].sort((a, b) => b.auc.valor - a.auc.valor).map((o) => ({ nombre: NOMBRE[o.orden], medida: o.auc, elegida: o.orden === 'zenit' }))}
        />
      </Lamina>

      <Datos>
        <li>
          Lo que sí cambia es el detalle: <strong>da {zenit.valores} prioridades distintas y la severidad, {severidad.valores}</strong>. Con la severidad, casi todos empatan.
        </li>
        <li>
          Entre los diez primeros incidentes de la lista, la severidad acierta {Math.round(severidad.entre10 * 10)} y <strong>Zenit, {Math.round(zenit.entre10 * 10)}</strong>.
        </li>
        <li>
          De qué está hecha cada prioridad se ve, factor a factor, en{' '}
          <Link to="/incidentes" className={ENLACE}>
            cada incidente
          </Link>
          .
        </li>
      </Datos>

      <Plegable titulo="Cómo se ha medido">
        <p className="max-w-[72ch] text-texto-suave">
          En la lista entera y en los incidentes, la cifra es la probabilidad de que algo malicioso quede por encima de algo que no lo es (el área bajo la curva ROC). Se usan las siete redes simuladas de AIT, que traen marcado qué es ataque, y los 69 incidentes de este proyecto. En las primeras filas, si hay empates se da la media de todas las formas de resolverlos: por eso salen decimales.
        </p>
      </Plegable>
      <Falta>Si un analista encuentra antes el ataque con un orden que con otro.</Falta>
    </>
  )
}
