/** Quién se conecta con quién dentro de la red, por qué servicio y con qué programa. */
import { useId, useState } from 'react'
import { Link } from 'react-router'

import { useActividad } from '@/api/actividad'
import { Fallo } from '@/componentes/Aviso'
import { Barras } from '@/componentes/Barras'
import { ENLACE } from '@/componentes/clases'
import { Filas } from '@/componentes/Filas'
import { Hallazgo } from '@/componentes/Hallazgo'
import { Lamina } from '@/componentes/Lamina'
import type { Actividad } from '@/dominio/actividad'
import type { Escenario } from '@/dominio/escenario'
import { nombreUsuario } from '@/dominio/historia'
import { hora, horaCorta, tramo } from '@/dominio/texto'
import type { IdCaso } from '@/estado/caso'
import { useEnlace } from '@/estado/useCaso'
import { useEscenario } from '@/estado/useEscenario'
import { cn } from '@/lib/utils'

import { caudales, repartirCaudal, trazoCinta, type Bloque, type Caudal } from './cuadros'
import { Espera } from './Espera'

/** Un color por servicio, siempre el mismo. */
const SERVICIOS = ['WinRM', 'SMB', 'RPC/DCOM', 'RDP', 'VNC', 'SSH'] as const
const color = (servicio: string) => `var(--chart-${Math.max(0, SERVICIOS.indexOf(servicio as (typeof SERVICIOS)[number])) + 1})`

export function Conexiones({ caso }: { caso: IdCaso }) {
  const { escenario, error: errorEscenario, refetch: otraVezEscenario } = useEscenario(caso)
  const { data: actividad, error, refetch } = useActividad(escenario?.id)
  const fallo = errorEscenario ?? error
  if (fallo) return <Fallo error={fallo} reintentar={() => void (errorEscenario ? otraVezEscenario() : refetch())} />
  if (!escenario || !actividad) return <Espera />
  return <Contenido escenario={escenario} actividad={actividad} />
}

function Contenido({ escenario: e, actividad: a }: { escenario: Escenario; actividad: Actividad }) {
  const enlace = useEnlace()
  const grupos = caudales(a.conexiones)
  const contar = (de: (c: Actividad['conexiones'][number]) => string) => {
    const n = new Map<string, number>()
    for (const c of a.conexiones) n.set(de(c), (n.get(de(c)) ?? 0) + 1)
    return [...n].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))
  }
  const [[primero, suyas] = ['', 0]] = contar((c) => c.origen)
  const vigilados = e.equipos.filter((x) => x.vigilado)
  return (
    <>
      <Hallazgo titulo={`${primero} abre ${suyas} de las ${a.conexiones.length} conexiones entre equipos`}>
        Son las de administración remota. Que las abra el propio Windows es lo normal; si las abre PowerShell o PsExec, conviene mirar quién y para qué.
      </Hallazgo>
      <Lamina titulo="Origen, servicio y destino" detalle="El grosor es el número de conexiones. Pasa por encima de un nombre para seguir las suyas.">
        <Dibujo grupos={grupos} />
      </Lamina>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Lamina titulo="Con qué programa y qué cuenta">
          <Tabla grupos={grupos} />
          <p className="mt-3 text-sm text-texto-suave">
            Una a una y con sus horas, en la{' '}
            <Link to={enlace('/cronologia')} className={ENLACE}>
              cronología
            </Link>
            .
          </p>
        </Lamina>
        <div className="grid gap-4">
          <Lamina titulo="Quién las abre">
            <Barras
              etiqueta="Conexiones de cada programa"
              filas={contar((c) => c.proceso ?? 'sin identificar').map(([proceso, n]) => ({ clave: proceso, nombre: proceso === 'System' ? 'El propio Windows' : proceso, valor: n }))}
            />
          </Lamina>
          <Lamina titulo="La dirección de cada equipo" detalle="Se saca de los propios registros: es la de las conexiones que abre.">
            <Filas filas={vigilados.map((x) => [x.nombre, x.ips.join(', ')] as const)} />
          </Lamina>
        </div>
      </div>
    </>
  )
}

const ALTO = 280
const HUECO = 14
const COLUMNA = ['Origen', 'Servicio', 'Destino'] as const

function Dibujo({ grupos }: { grupos: readonly Caudal[] }) {
  const id = useId()
  const [mirado, setMirado] = useState<{ columna: number; nombre: string }>()
  const { columnas, cintas } = repartirCaudal(grupos, ALTO, HUECO)
  const suya = (g: Caudal) => mirado !== undefined && [g.origen, g.servicio, g.destino][mirado.columna] === mirado.nombre
  return (
    <figure aria-describedby={id} className="@container">
      <div className="caudal relative" style={{ height: ALTO }} data-mirado={mirado !== undefined}>
        <svg viewBox={`0 0 100 ${ALTO}`} preserveAspectRatio="none" className="linea-descubre absolute inset-0 size-full" aria-hidden>
          {cintas.map((c, i) => (
            <g key={c.clave} className="cinta" data-suya={suya(grupos[i])} style={{ fill: color(c.servicio) }}>
              <path d={trazoCinta(c.en[0], c.en[1], 1, 49.5)} />
              <path d={trazoCinta(c.en[1], c.en[2], 50.5, 99)} />
            </g>
          ))}
        </svg>
        {columnas.map((bloques, i) => (
          <ul key={COLUMNA[i]} aria-label={COLUMNA[i]}>
            {bloques.map((b) => (
              <Etiqueta key={b.nombre} bloque={b} columna={i} alMirar={(si) => setMirado(si ? { columna: i, nombre: b.nombre } : undefined)} />
            ))}
          </ul>
        ))}
      </div>
      <figcaption id={id} className="sr-only">
        Las mismas cifras están en la tabla de abajo.
      </figcaption>
    </figure>
  )
}

function Etiqueta({ bloque: b, columna, alMirar }: { bloque: Bloque; columna: number; alMirar: (si: boolean) => void }) {
  return (
    <li className={cn('absolute flex items-center', columna === 0 ? 'left-0' : columna === 1 ? 'left-1/2 -translate-x-1/2' : 'right-0 flex-row-reverse')} style={{ top: b.arriba, height: b.alto }}>
      <span aria-hidden className="h-full w-2 shrink-0 rounded-sm bg-texto" style={columna === 1 ? { background: color(b.nombre) } : undefined} />
      <button
        type="button"
        onPointerEnter={() => alMirar(true)}
        onPointerLeave={() => alMirar(false)}
        onFocus={() => alMirar(true)}
        onBlur={() => alMirar(false)}
        className={cn(
          'mx-1.5 cursor-default rounded-md bg-superficie/85 px-1.5 py-0.5 text-xs whitespace-nowrap @lg:mx-2 @lg:px-2 @lg:text-sm',
          // En estrecho, el servicio va centrado en su barra para no pisar el destino.
          columna === 1 && 'absolute left-1/2 mx-0 -translate-x-1/2 @lg:left-4 @lg:mx-0 @lg:translate-x-0',
        )}
      >
        <span className="font-medium">{b.nombre}</span> <span className="cifra text-texto-suave">{b.cuantas}</span>
      </button>
    </li>
  )
}

function Tabla({ grupos }: { grupos: readonly Caudal[] }) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-xs text-texto-suave">
          <th scope="col" className="pb-2 text-left font-medium">
            De dónde a dónde
          </th>
          <th scope="col" className="pb-2 pl-4 text-left font-medium max-sm:hidden">
            Programa y cuenta
          </th>
          <th scope="col" className="pb-2 pl-4 text-right font-medium max-md:hidden">
            Cuándo
          </th>
          <th scope="col" className="pb-2 pl-4 text-right font-medium">
            Veces
          </th>
        </tr>
      </thead>
      <tbody>
        {grupos.map((g) => {
          const quien = [...new Set(g.conexiones.map((c) => `${c.proceso ?? 'sin identificar'}, ${c.usuario ? nombreUsuario(c.usuario) : 'sin cuenta'}`))]
          const horas = g.conexiones.map((c) => c.en)
          return (
            <tr key={g.clave} className="align-top">
              <th scope="row" className="py-1.5 text-left font-normal">
                {g.origen} a {g.destino}
                <span className="block text-xs text-texto-suave">
                  {g.servicio}, puerto {[...new Set(g.conexiones.map((c) => c.puerto))].join(' y ')}
                </span>
              </th>
              <td className="py-1.5 pl-4 max-sm:hidden">
                {quien.map((q) => (
                  <span key={q} className="block [overflow-wrap:anywhere]">
                    {q}
                  </span>
                ))}
              </td>
              <td className="cifra py-1.5 pl-4 text-right whitespace-nowrap text-texto-suave max-md:hidden">
                {g.conexiones.length === 1 ? hora(horas[0]) : tramo(Math.min(...horas), Math.max(...horas), horaCorta)}
              </td>
              <td className="cifra py-1.5 pl-4 text-right font-medium">{g.conexiones.length}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
