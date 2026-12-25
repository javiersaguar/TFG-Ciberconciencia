/**
 * ¿Detectaríamos lo que describe este informe? A la izquierda, los informes públicos que ha leído el modelo; a la
 * derecha, el elegido, técnica a técnica.
 *
 *   ?id=MS-2021-03-04  ?buscar=phishing  ?ver=con_huecos|cubiertos
 */
import { ArrowLeft, SearchX } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router'

import { useAmenazas } from '@/api/amenazas'
import { useCatalogo, useCobertura } from '@/api/cobertura'
import { Aviso, Fallo } from '@/componentes/Aviso'
import { Boton } from '@/componentes/Boton'
import { Buscador } from '@/componentes/Buscador'
import { Huecos } from '@/componentes/Cargando'
import { Grupo } from '@/componentes/Grupo'
import { Segmentos } from '@/componentes/Segmentos'
import { usoDe } from '@/dominio/amenazas'
import { diaCorto } from '@/dominio/texto'
import { useEnlace, useParametros } from '@/estado/useCaso'
import { cn } from '@/lib/utils'

import { disponer, type Rueda } from '../inteligencia/rueda'
import { Detalle } from './Detalle'
import { Huella } from './Huella'
import { deSituacion, filtrar, leerInformes, porGrupo, tieneHuecos, vistaInforme, type Cuales, type InformeLeido } from './informes'

const CUALES: readonly Cuales[] = ['todos', 'con_huecos', 'cubiertos']

export default function PaginaInformes() {
  const consultas = [useAmenazas(), useCatalogo(), useCobertura()] as const
  const [{ data: amenazas }, { data: catalogo }, { data: cobertura }] = consultas
  const [params, cambiar] = useParametros()
  const texto = params.get('buscar') ?? ''
  const cuales = CUALES.find((c) => c === params.get('ver')) ?? 'todos'
  const pedido = params.get('id')

  const informes = useMemo(() => amenazas && catalogo && cobertura && leerInformes(amenazas, catalogo, cobertura), [amenazas, catalogo, cobertura])
  const rueda = useMemo(() => amenazas && catalogo && disponer(catalogo, usoDe(amenazas.grupos)), [amenazas, catalogo])
  const fallo = consultas.find((c) => c.error)?.error
  if (fallo) {
    return (
      <Fallo
        error={fallo}
        reintentar={() => {
          for (const c of consultas) if (c.error) void c.refetch()
        }}
      />
    )
  }
  if (!informes || !rueda || !cobertura) return <Cargando />

  const visibles = filtrar(informes, { texto, cuales })
  const elegido = informes.find((i) => i.id === pedido) ?? visibles[0]
  const conHuecos = informes.filter(tieneHuecos).length

  return (
    <>
      <div className={cn('flex flex-wrap items-center gap-3', pedido && 'max-lg:hidden')}>
        <Buscador etiqueta="Buscar informes" placeholder="Título, grupo o técnica" valor={texto} alEscribir={(t) => cambiar({ buscar: t, id: undefined })} className="w-full sm:w-80" />
        <Segmentos
          etiqueta="Qué informes ver"
          valor={cuales}
          alElegir={(v) => cambiar({ ver: v === 'todos' ? undefined : v, id: undefined })}
          opciones={[
            { valor: 'todos', texto: 'Todos', cuenta: informes.length },
            { valor: 'con_huecos', texto: 'Con huecos', cuenta: conHuecos },
            { valor: 'cubiertos', texto: 'Cubiertos', cuenta: informes.length - conHuecos },
          ]}
          className="max-sm:w-full"
        />
      </div>
      <div className={cn('grid items-start gap-6 lg:mt-5 lg:grid-cols-[21rem_minmax(0,1fr)] xl:grid-cols-[25rem_minmax(0,1fr)]', !pedido && 'mt-5')}>
        <div className={cn('grid min-w-0 gap-7', pedido && 'max-lg:hidden')}>
          {visibles.length === 0 && (
            <Aviso icono={SearchX} titulo="Ningún informe coincide">
              <Boton onClick={() => cambiar({ buscar: undefined, ver: undefined })}>Quitar filtros</Boton>
            </Aviso>
          )}
          {porGrupo(visibles).map((g) => (
            <Grupo key={g.titulo} titulo={g.titulo} cuenta={g.informes.length}>
              <ul className="-mx-2 grid gap-0.5">
                {g.informes.map((i) => (
                  <Fila key={i.id} i={i} rueda={rueda} abierto={i.id === elegido?.id} conGrupo={i.hermanos === 1} />
                ))}
              </ul>
            </Grupo>
          ))}
        </div>
        {elegido && (
          <div className={cn('min-w-0 lg:sticky lg:top-[4.5rem] lg:max-h-[calc(100dvh-5.5rem)] lg:overflow-y-auto lg:rounded-2xl', !pedido && 'max-lg:hidden')}>
            <Boton tono="sutil" className="mb-3 -ml-2 lg:hidden" onClick={() => cambiar({ id: undefined })}>
              <ArrowLeft aria-hidden />
              Volver
            </Boton>
            <Detalle key={elegido.id} i={elegido} rueda={rueda} maximo={Math.max(1, ...cobertura.familias.map((f) => f.alertas))} />
          </div>
        )}
      </div>
    </>
  )
}

function Fila({ i, rueda, abierto, conGrupo }: { i: InformeLeido; rueda: Rueda; abierto: boolean; conGrupo: boolean }) {
  const enlace = useEnlace()
  const [params] = useParametros()
  const conservar = Object.fromEntries(['buscar', 'ver'].map((k) => [k, params.get(k) ?? undefined]))
  const huecos = deSituacion(i, 'hueco').length
  return (
    <li>
      <Link
        to={enlace('/informes', { ...conservar, id: i.id })}
        replace={abierto}
        preventScrollReset
        aria-current={abierto || undefined}
        className={cn(
          'grid grid-cols-[3.25rem_minmax(0,1fr)_auto] items-center gap-x-3 rounded-xl border px-2.5 py-2 transition-[background-color,border-color] duration-150',
          abierto ? 'border-borde bg-superficie shadow-tarjeta' : 'border-transparent hover:bg-superficie/70',
        )}
      >
        <Huella rueda={rueda} vista={vistaInforme(i)} className="size-13" />
        <span className="min-w-0">
          <span lang="en" className="line-clamp-2 leading-snug font-medium text-pretty">
            {i.titulo}
          </span>
          <span className="block truncate text-sm text-texto-suave">
            {conGrupo && i.deQuien && `${i.deQuien.nombre}, `}
            {diaCorto(Date.parse(i.fecha))}
          </span>
        </span>
        <span className="cifra text-sm whitespace-nowrap text-texto-suave">{huecos ? `${huecos} sin regla` : `${i.leidas.length} técnicas`}</span>
      </Link>
    </li>
  )
}

function Cargando() {
  return (
    <>
      <Huecos alturas={[36]} className="max-w-2xl" />
      <div className="mt-5 grid gap-6 lg:grid-cols-[21rem_minmax(0,1fr)] xl:grid-cols-[25rem_minmax(0,1fr)]">
        <Huecos alturas={[68, 68, 68, 68, 68, 68]} />
        <Huecos alturas={[560]} className="max-lg:hidden" />
      </div>
    </>
  )
}
