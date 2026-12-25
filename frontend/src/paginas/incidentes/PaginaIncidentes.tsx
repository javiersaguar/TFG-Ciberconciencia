/**
 * ¿Qué investigo primero? A la izquierda, los incidentes por prioridad; a la derecha, el elegido entero.
 *
 * Hay siempre uno abierto: el de la URL (`?id=`) o el primero. En el móvil solo cabe una de las dos cosas, así que la
 * lista da paso al incidente y se vuelve con un botón.
 */
import { SearchX } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router'

import { useNombreCaptura } from '@/api/alertas'
import { useIncidentes } from '@/api/incidentes'
import { Aviso, Fallo } from '@/componentes/Aviso'
import { Boton } from '@/componentes/Boton'
import { Buscador } from '@/componentes/Buscador'
import { Huecos } from '@/componentes/Cargando'
import { EstadoTriaje } from '@/componentes/EstadoTriaje'
import { Grupo } from '@/componentes/Grupo'
import { Nivel } from '@/componentes/Nivel'
import { Segmentos } from '@/componentes/Segmentos'
import { SelectorCaso, type OpcionCaso } from '@/componentes/shell/SelectorCaso'
import { nivelDeSeveridad, type Incidente } from '@/dominio/incidente'
import { PATRONES, tituloIncidente, type Patron } from '@/dominio/patrones'
import { dia, tramo } from '@/dominio/texto'
import type { Triaje } from '@/dominio/triaje'
import { CASOS } from '@/estado/caso'
import { useDecisiones } from '@/estado/triaje'
import { useCaso, useEnlace, useParametros } from '@/estado/useCaso'
import { cn } from '@/lib/utils'

import { Detalle } from './Detalle'
import { filtrarIncidentes, porCobertura } from './filtro'

type Captura = 'todas' | 'dia2' | 'dia1'
const CAPTURAS: readonly OpcionCaso<Captura>[] = [
  { id: 'todas', titulo: 'Todas las capturas', detalle: 'Los incidentes de los laboratorios públicos y del propio' },
  { id: 'dia2', titulo: CASOS.dia2.titulo, detalle: CASOS.dia2.detalle },
  { id: 'dia1', titulo: CASOS.dia1.titulo, detalle: CASOS.dia1.detalle },
]

const CORTO: Record<Patron, string> = { P1: 'Credenciales', P2: 'Movimiento lateral', P3: 'Escalada' }

export default function PaginaIncidentes() {
  const { data, error, refetch } = useIncidentes()
  const nombre = useNombreCaptura()
  const decisiones = useDecisiones()
  const caso = useCaso<Captura>(['todas', 'dia2', 'dia1'])
  const [params, cambiar] = useParametros()
  const texto = params.get('buscar') ?? ''
  const patron = PATRONES.find((p) => p === params.get('tipo'))
  const pedido = params.get('id')

  const captura = caso === 'todas' ? undefined : CASOS[caso].captura
  const suyos = useMemo(() => data?.incidentes.filter((i) => !captura || i.captura === captura), [data, captura])

  if (error) return <Fallo error={error} reintentar={() => void refetch()} />
  if (!suyos) return <Cargando />

  const visibles = filtrarIncidentes(suyos, { texto, patron }, nombre)
  // El de un enlace se abre aunque sea de otra captura o el filtro lo oculte: quien lo abre quiere ver ese.
  const elegido = data?.incidentes.find((i) => i.id === pedido) ?? visibles[0]
  const cuantos = (p: Patron) => suyos.filter((i) => i.patron === p).length

  return (
    <>
      <SelectorCaso etiqueta="Captura" opciones={CAPTURAS} valor={caso} alElegir={(id) => cambiar({ caso: id === 'todas' ? undefined : id, id: undefined })} />
      <div className={cn('flex flex-wrap items-center gap-3', pedido && 'max-lg:hidden')}>
        <Buscador etiqueta="Buscar incidentes" placeholder="Equipo, técnica, captura o prueba" valor={texto} alEscribir={(t) => cambiar({ buscar: t, id: undefined })} className="w-full sm:w-80" />
        <Segmentos
          etiqueta="Tipo de incidente"
          valor={patron ?? 'todos'}
          alElegir={(v) => cambiar({ tipo: v === 'todos' ? undefined : v, id: undefined })}
          opciones={[{ valor: 'todos', texto: 'Todos', cuenta: suyos.length }, ...PATRONES.map((p) => ({ valor: p, texto: CORTO[p], cuenta: cuantos(p) }))]}
          className="max-sm:w-full max-sm:overflow-x-auto"
        />
      </div>
      <div className="mt-5 grid items-start gap-6 lg:grid-cols-[23rem_minmax(0,1fr)] xl:grid-cols-[27rem_minmax(0,1fr)]">
        <div data-contenedor-tabla className={cn('grid min-w-0 gap-7', pedido && 'max-lg:hidden')}>
          {visibles.length === 0 && (
            <Aviso icono={SearchX} titulo="Ningún incidente coincide">
              <Boton onClick={() => cambiar({ buscar: undefined, tipo: undefined })}>Quitar filtros</Boton>
            </Aviso>
          )}
          {porCobertura(visibles).map((g) => (
            <Grupo
              key={g.cobertura}
              titulo={g.cobertura === 1 ? 'Con mapa de la red' : 'Sin mapa de la red'}
              detalle={g.cobertura === 1 ? 'La prioridad tiene en cuenta los cinco factores.' : 'Solo cuentan la detección y el avance. No se comparan con los de arriba.'}
              cuenta={g.incidentes.length}
            >
              <ul className="-mx-2 grid gap-0.5">
                {g.incidentes.map((i) => (
                  <Fila key={i.id} incidente={i} abierto={i.id === elegido?.id} detalle={captura ? tramo(i.desde, i.hasta) : nombre(i.captura)} triaje={decisiones[i.id]} />
                ))}
              </ul>
            </Grupo>
          ))}
        </div>
        {elegido && (
          <div className={cn('min-w-0 lg:sticky lg:top-[4.5rem] lg:max-h-[calc(100dvh-5.5rem)] lg:overflow-y-auto lg:rounded-2xl', !pedido && 'max-lg:hidden')}>
            <Detalle key={elegido.id} incidente={elegido} vecinos={data!.incidentes.filter((i) => i.captura === elegido.captura)} comparables={data!.incidentes.filter((i) => i.cobertura === elegido.cobertura).length} />
          </div>
        )}
      </div>
    </>
  )
}

function Fila({ incidente: i, abierto, detalle, triaje }: { incidente: Incidente; abierto: boolean; detalle: string; triaje: Triaje | undefined }) {
  const enlace = useEnlace()
  const [params] = useParametros()
  const conservar = Object.fromEntries(['buscar', 'tipo', 'vista'].map((k) => [k, params.get(k) ?? undefined]))
  return (
    <li>
      <Link
        to={enlace('/incidentes', { ...conservar, id: i.id })}
        replace={abierto}
        preventScrollReset
        aria-current={abierto || undefined}
        title={dia(i.desde)}
        className={cn(
          'grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-x-3 rounded-xl border px-3 py-2.5 transition-[background-color,border-color] duration-150',
          abierto ? 'border-borde bg-superficie shadow-tarjeta' : 'border-transparent hover:bg-superficie/70',
        )}
      >
        <span className={cn('cifra text-xl font-semibold', triaje && 'text-texto-suave')}>
          <span className="sr-only">Prioridad </span>
          {Math.round(i.puntuacion * 100)}
        </span>
        <span className="min-w-0">
          <span className={cn('block truncate font-medium', triaje && 'text-texto-suave', triaje?.estado === 'descartado' && 'line-through')}>{tituloIncidente(i)}</span>
          <span className="cifra block truncate text-sm text-texto-suave">{detalle}</span>
        </span>
        {triaje ? <EstadoTriaje triaje={triaje} /> : <Nivel nivel={nivelDeSeveridad(i.severidad)} />}
      </Link>
    </li>
  )
}

function Cargando() {
  return (
    <>
      <Huecos alturas={[36]} className="max-w-2xl" />
      <div className="mt-5 grid gap-6 lg:grid-cols-[23rem_minmax(0,1fr)] xl:grid-cols-[27rem_minmax(0,1fr)]">
        <Huecos alturas={[56, 56, 56, 56, 56, 56, 56]} />
        <Huecos alturas={[520]} className="max-lg:hidden" />
      </div>
    </>
  )
}
