/** El conjunto: lo que ha encontrado la detección en todo lo que se ha reproducido, no solo en el ataque elegido. */
import { Link } from 'react-router'

import { useResumen } from '@/api/resumen'
import { Fallo } from '@/componentes/Aviso'
import { Barras } from '@/componentes/Barras'
import { Huecos } from '@/componentes/Cargando'
import { ENLACE } from '@/componentes/clases'
import { Lamina } from '@/componentes/Lamina'
import { NOMBRE_PATRON, PATRONES } from '@/dominio/patrones'
import { miles, porciento } from '@/dominio/texto'

export function TodasLasCapturas() {
  const { data: r, error, refetch } = useResumen()
  return (
    <Lamina
      titulo="En todas las capturas"
      accion={
        <Link to="/incidentes?caso=todas" className={ENLACE}>
          Ver los {r ? miles(r.incidentes) : 'incidentes'}
        </Link>
      }
    >
      {error ? (
        <Fallo error={error} reintentar={() => void refetch()} />
      ) : !r ? (
        <Huecos alturas={[64, 120, 48]} />
      ) : (
        <>
          <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-2">
            <Cifra valor={r.eventos} nombre="eventos guardados" detalle="sin contar los de las pruebas de una sola técnica" />
            <Cifra valor={r.alertas} nombre="alertas" detalle={`${miles(r.alertasEnIncidentes)} son prueba de algún incidente, el ${porciento(r.alertasEnIncidentes / r.alertas, 1)}`} />
            <Cifra valor={r.incidentes} nombre="incidentes" detalle={`en ${r.capturas} capturas. ${r.altos + r.criticos} son de nivel alto o crítico`} />
          </dl>
          <h4 className="mt-6 mb-1">Qué son esos incidentes</h4>
          <Barras
            etiqueta="Incidentes de cada tipo"
            filas={PATRONES.map((p) => ({ clave: p, nombre: NOMBRE_PATRON[p], valor: r.porPatron[p], a: `/incidentes?caso=todas&tipo=${p}` })).sort((a, b) => b.valor - a.valor)}
          />
          <p className="mt-4 text-sm text-pretty text-texto-suave">
            Solo los {r.incidentesConGrafo} de los dos días de APT29 tienen mapa de la red, rutas de ataque y todos los datos de la prioridad.
          </p>
        </>
      )}
    </Lamina>
  )
}

function Cifra({ valor, nombre, detalle }: { valor: number; nombre: string; detalle: string }) {
  return (
    <>
      <dt className="sr-only">{nombre}</dt>
      <dd className="cifra text-right text-2xl font-semibold tracking-tight">{miles(valor)}</dd>
      <dd className="min-w-0">
        <span aria-hidden className="font-medium">
          {nombre}
        </span>
        <span className="block text-sm text-texto-suave">{detalle}</span>
      </dd>
    </>
  )
}
