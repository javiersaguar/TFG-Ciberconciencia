/** Qué hace saltar a la detección, y qué reglas pueden ser ruido. */
import { useState, type CSSProperties } from 'react'
import { Link } from 'react-router'

import { useCatalogo } from '@/api/cobertura'
import { useDeteccion } from '@/api/observabilidad'
import { Fallo } from '@/componentes/Aviso'
import { Barras } from '@/componentes/Barras'
import { Boton } from '@/componentes/Boton'
import { ENLACE, FONDO_NIVEL } from '@/componentes/clases'
import { Hallazgo } from '@/componentes/Hallazgo'
import { Lamina } from '@/componentes/Lamina'
import { nombreClase, NOMBRE_SENAL, type Deteccion, type Senal } from '@/dominio/cuadros'
import { NIVELES, NOMBRE_NIVEL } from '@/dominio/incidente'
import { miles, porciento } from '@/dominio/texto'
import { cn } from '@/lib/utils'

import { Espera } from './Espera'

const PRIMERAS = 10

export function Detecciones() {
  const { data: d, error, refetch } = useDeteccion()
  if (error) return <Fallo error={error} reintentar={() => void refetch()} />
  if (!d) return <Espera />
  const [primera] = d.reglas
  return (
    <>
      <Hallazgo titulo={`${miles(d.reglasVistas)} reglas han saltado ${miles(d.alertas)} veces`}>
        {primera && (
          <>
            Una sola, «{primera.titulo}», suma el {porciento(primera.alertas / d.alertas)}.{' '}
          </>
        )}
        Que una regla salte en muchas capturas distintas suele indicar ruido, no un ataque.
      </Hallazgo>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <Reglas d={d} />
        <div className="grid gap-4">
          <Niveles d={d} />
          <Lamina titulo="Señales al recibir" detalle="Se marcan al traducir el evento, antes de que lo mire ninguna regla.">
            <Barras
              etiqueta="Eventos con cada señal"
              filas={(Object.keys(NOMBRE_SENAL) as Senal[]).map((s) => ({ clave: s, nombre: NOMBRE_SENAL[s], valor: d.senales[s] })).sort((a, b) => b.valor - a.valor)}
            />
          </Lamina>
        </div>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <Tecnicas d={d} />
        <Lamina titulo="Qué cuentan los eventos" detalle="Las diez clases más frecuentes.">
          <Barras etiqueta="Eventos de cada clase" filas={d.clases.slice(0, 10).map((c) => ({ clave: c.nombre, nombre: nombreClase(c.nombre), valor: c.cuantos }))} />
        </Lamina>
        <Lamina titulo="Quién los causa" detalle="Los diez programas con más eventos.">
          <Barras etiqueta="Eventos de cada programa" filas={d.procesos.slice(0, 10).map((x) => ({ clave: x.nombre, nombre: x.nombre, valor: x.cuantos }))} />
        </Lamina>
      </div>
    </>
  )
}

function Reglas({ d }: { d: Deteccion }) {
  const [todas, setTodas] = useState(false)
  const mayor = d.reglas[0]?.alertas ?? 1
  return (
    <Lamina titulo="Las reglas que más saltan" detalle="Cada una lleva a sus alertas.">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs text-texto-suave">
            <th scope="col" className="pb-2 text-left font-medium">
              Regla
            </th>
            <td className="w-1/4 max-md:hidden" />
            <th scope="col" className="pb-2 pl-4 text-right font-medium">
              Alertas
            </th>
            <th scope="col" className="pb-2 pl-4 text-right font-medium max-sm:hidden">
              Equipos
            </th>
            <th scope="col" className="pb-2 pl-4 text-right font-medium max-sm:hidden">
              Capturas
            </th>
          </tr>
        </thead>
        <tbody>
          {(todas ? d.reglas : d.reglas.slice(0, PRIMERAS)).map((r, i) => (
            <tr key={r.id} className="align-top">
              <th scope="row" className="py-1.5 text-left font-normal">
                <Link to={`/alertas?caso=todas&buscar=${encodeURIComponent(r.titulo)}`} className={cn(ENLACE, 'font-normal text-texto decoration-borde-fuerte/60')}>
                  {r.titulo}
                </Link>
                <span className="ml-2 text-xs whitespace-nowrap text-texto-suave">{NOMBRE_NIVEL[r.nivel]}</span>
              </th>
              <td className="pt-3 pl-4 max-md:hidden" aria-hidden>
                <span className={cn('barra-ancha block h-2 min-w-0.5 rounded-full', FONDO_NIVEL[r.nivel])} style={{ width: `${(r.alertas / mayor) * 100}%`, '--i': Math.min(i, 8) } as CSSProperties} />
              </td>
              <td className="cifra py-1.5 pl-4 text-right font-medium">{miles(r.alertas)}</td>
              <td className="cifra py-1.5 pl-4 text-right text-texto-suave max-sm:hidden">{r.equipos}</td>
              <td className="cifra py-1.5 pl-4 text-right text-texto-suave max-sm:hidden">{r.capturas}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!todas && d.reglas.length > PRIMERAS && (
        <Boton tamano="menor" className="mt-3" onClick={() => setTodas(true)}>
          Ver las {d.reglas.length}
        </Boton>
      )}
    </Lamina>
  )
}

function Niveles({ d }: { d: Deteccion }) {
  const niveles = NIVELES.flatMap((n) => d.niveles.filter((x) => x.nivel === n))
  return (
    <Lamina titulo="Nivel de las alertas" detalle="Lo pone el autor de cada regla.">
      <div aria-hidden className="flex h-3 gap-0.5 overflow-hidden rounded-full">
        {niveles.map((n) => (
          <span key={n.nivel} className={cn('min-w-1', FONDO_NIVEL[n.nivel])} style={{ flexGrow: n.alertas }} />
        ))}
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
        {niveles.map((n) => (
          <li key={n.nivel} className="flex items-center gap-2">
            <span aria-hidden className={cn('size-3 shrink-0 rounded-[3px]', FONDO_NIVEL[n.nivel])} />
            {NOMBRE_NIVEL[n.nivel]}
            <span className="cifra ml-auto font-medium">{miles(n.alertas)}</span>
          </li>
        ))}
      </ul>
    </Lamina>
  )
}

function Tecnicas({ d }: { d: Deteccion }) {
  const { data: catalogo } = useCatalogo()
  return (
    <Lamina titulo="Técnicas con más alertas" detalle="Una alerta puede llevar varias.">
      <Barras
        etiqueta="Alertas de cada técnica"
        filas={d.tecnicas.slice(0, PRIMERAS).map((t) => ({
          clave: t.id,
          nombre: catalogo?.tecnicas[t.id]?.nombre ?? t.id,
          valor: t.alertas,
          a: `/attack?tecnica=${t.id}`,
        }))}
      />
    </Lamina>
  )
}
