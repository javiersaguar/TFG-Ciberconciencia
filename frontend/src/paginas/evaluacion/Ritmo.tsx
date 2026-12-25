import { Link } from 'react-router'

import { ENLACE } from '@/componentes/clases'
import { Hallazgo } from '@/componentes/Hallazgo'
import { Lamina } from '@/componentes/Lamina'
import { decimal, type Evaluacion } from '@/dominio/evaluacion'

import { Espera } from './Espera'
import { Datos, Falta, Intervalos } from './piezas'

const segundos = (ms: number) => decimal(ms / 1000, 1)

export function Ritmo({ evaluacion: e }: { evaluacion: Evaluacion }) {
  const { dias, capacidad, consultas } = e.ritmo
  const [dia1, dia2] = dias
  const [resumen, resto] = [consultas.find((c) => c.consulta === 'resumen')!, consultas.filter((c) => c.consulta !== 'resumen')]
  return (
    <>
      <Hallazgo titulo={`Una alerta se puede ver a los ${segundos(dia2.visible.p50)} segundos`}>
        Es lo habitual. Cuando llegan muchos eventos juntos se forma cola, y una de cada cien tarda más de {segundos(dia2.visible.p99)}. Los dos días de APT29 se han reproducido {dia2.repeticiones} veces cada uno a su
        velocidad real, sin pérdidas.
      </Hallazgo>

      <Espera dias={dias} />

      <Lamina
        titulo="Por qué se forma la cola"
        detalle={`Eventos por segundo. En el peor minuto llegan más de los que admiten las reglas. Las demás etapas van sobradas: normalizar y guardar pasan de ${Math.floor(Math.min(capacidad.normalizar, capacidad.guardarEventos) / 1000)}.000.`}
      >
        <Intervalos
          titulo="Eventos por segundo"
          escala={[0, 1400]}
          marcas={[0, 400, 800, 1200]}
          comoTexto={(v) => String(Math.round(v))}
          filas={[
            { nombre: 'Admiten seis detectores', medida: { valor: capacidad.seisDetectores, ic: null }, elegida: true },
            { nombre: 'Admite uno solo', medida: { valor: capacidad.unDetector, ic: null } },
            { nombre: 'Llegan en el peor minuto', medida: { valor: dia2.minutoPico, ic: null } },
            { nombre: 'Llegan de media', medida: { valor: dia2.porSegundo, ic: null } },
          ]}
        />
      </Lamina>

      <Datos>
        <li>
          El primer día va más tranquilo: llegan <strong>{Math.round(dia1.porSegundo)}</strong> eventos por segundo de media, y la mitad de las alertas se ve a los <strong>{segundos(dia1.visible.p50)} s</strong>.
        </li>
        <li>
          El portal suele contestar en menos de <strong>{Math.ceil(Math.max(...resto.map((c) => c.p50)))} ms</strong> a casi todo. Lo más lento es el resumen, con <strong>{Math.round(resumen.p50)} ms</strong>.
        </li>
        <li>
          Las piezas por las que pasa cada evento, y el estado de cada una, están en el{' '}
          <Link to="/grafo" className={ENLACE}>
            flujo de datos
          </Link>
          .
        </li>
      </Datos>
      <Falta>Cuánto se tarda en formar un incidente, que hoy se calcula al terminar la captura, y qué pasa con más equipos o con mucha carga durante horas.</Falta>
    </>
  )
}
