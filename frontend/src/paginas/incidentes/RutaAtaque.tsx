/**
 * Las rutas de ataque en el detalle de un incidente: qué pasos llevan a cada activo, cuáles ha confirmado una detección
 * (y de qué incidente) y cuáles solo son posibles. Las rutas son del ataque entero y la pantalla lo dice.
 */
import { Check } from 'lucide-react'
import { Link } from 'react-router'

import type { OrigenDatos } from '@/api/copia'
import type { IncidentePriorizado } from '@/api/prioridad'
import { useRutas, type PasoRuta, type RutaAtaque as Ruta } from '@/api/rutas'
import { EstadoError } from '@/componentes/shell'
import { Skeleton } from '@/componentes/ui/skeleton'
import { cn } from '@/lib/utils'

import { detallePaso, POSIBLE, tituloPaso } from './textosRuta'
import { equiposDe } from './vista'

/** Quién confirma el paso: este incidente, otros del mismo ataque o el primer contacto con el adversario. */
function Confirma({ paso, actual, todos }: { paso: PasoRuta; actual: string; todos: readonly IncidentePriorizado[] }) {
  if (paso.confirmadoPor.includes(actual)) return <span className="font-medium text-texto">Lo confirma este incidente.</span>
  if (paso.regla === 'acceso_inicial_usuario') return <>Confirmado por el primer contacto con el atacante, {paso.confirmadoPor.join(', ')}.</>
  const otros = todos.filter((i) => paso.confirmadoPor.includes(i.id))
  if (otros.length === 0) return <>Confirmado por otra detección.</>
  return (
    <>
      Lo confirma{otros.length > 1 && 'n'}{' '}
      {otros.map((i, n) => (
        <span key={i.id}>
          {n > 0 && ' y '}
          <Link to={`/incidentes?id=${encodeURIComponent(i.id)}`} className="font-medium text-acento hover:underline">{i.patron} de {equiposDe(i)}, puesto {i.puesto}</Link>
        </span>
      ))}
      .
    </>
  )
}

function Pasos({ ruta, actual, todos }: { ruta: Ruta; actual: string; todos: readonly IncidentePriorizado[] }) {
  return (
    <ol className="mt-2 space-y-2.5">
      {ruta.pasos.map((p, n) => (
        <li key={n} className="flex gap-2">
          <span aria-hidden className={cn('mt-px flex size-5 shrink-0 items-center justify-center rounded-full text-[10.5px] font-semibold tabular-nums', p.confirmado ? 'bg-ok text-sobre-intenso' : 'border border-dashed border-borde-discontinuo text-texto-suave')}>
            {p.confirmado ? <Check className="size-3" /> : n + 1}
          </span>
          <span className="min-w-0 flex-1 text-texto-suave">
            <span className="block font-medium break-words text-texto">{tituloPaso(p)}</span>
            {detallePaso(p) && <span className="block break-words">{detallePaso(p)}</span>}
            <span className="block">{p.confirmado ? <Confirma paso={p} actual={actual} todos={todos} /> : POSIBLE[p.base]}</span>
          </span>
        </li>
      ))}
    </ol>
  )
}

/** Si un activo tiene dos rutas, en qué se distinguen. */
const distincion = (r: Ruta, todas: readonly Ruta[]) =>
  todas.some((x) => x !== r && x.activo === r.activo) ? (r.criterios[0] === 'corta' ? 'La más corta' : 'La que tiene más evidencia') : undefined

export function RutaAtaque({ incidente, origen, todos }: { incidente: IncidentePriorizado; origen: OrigenDatos; todos: readonly IncidentePriorizado[] }) {
  const consulta = useRutas(origen, incidente)
  const rutas = consulta.data?.rutas ?? []
  const abierta = rutas.find((r) => r.confirmaEste) ?? rutas[0]
  return (
    <section aria-label="Rutas de ataque" className="space-y-2 text-xs">
      <h3 className="text-[11.5px] font-semibold text-texto">Hasta dónde puede llegar el ataque</h3>
      {incidente.ataque === null ? (
        <p className="text-texto-suave">Esta captura no tiene grafo de ataque, así que no hay rutas que enseñar.</p>
      ) : consulta.isError ? (
        <EstadoError error={consulta.error} alReintentar={() => void consulta.refetch()} reintentando={consulta.isFetching} />
      ) : !consulta.data ? (
        <div role="status" aria-label="Cargando las rutas"><Skeleton className="h-24 rounded-lg" /></div>
      ) : rutas.length === 0 ? (
        <p className="text-texto-suave">El grafo no encuentra ninguna ruta hasta un activo.</p>
      ) : (
        <>
          <p className="text-texto-suave">
            Rutas de todo el ataque, no solo de este incidente. Primero, las del activo más crítico.
            {!rutas.some((r) => r.confirmaEste) && ' Este incidente no confirma ningún paso.'}
          </p>
          {consulta.data.origen !== origen && (
            <p role="note" className="text-aviso">El grafo no responde. Estas rutas son de la copia {consulta.data.fechaCopia ? `del ${consulta.data.fechaCopia}` : 'local'}.</p>
          )}
          <ul className="space-y-1.5">
            {rutas.map((r) => (
              <li key={r.id}>
                <details name="ruta" open={r === abierta} className="rounded-lg border border-borde p-2">
                  <summary className="cursor-pointer">
                    <span className="font-medium break-words text-texto">{r.activo}</span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-texto-suave">
                      <span className="tabular-nums">{r.confirmados} de {r.pasos.length} {r.pasos.length === 1 ? 'paso confirmado' : 'pasos confirmados'}</span>
                      {r.usaSintetico && <span className="rounded-full bg-aviso/10 px-1.5 py-px text-[10.5px] font-semibold text-aviso">usa datos sintéticos</span>}
                      {distincion(r, rutas) && <span>{distincion(r, rutas)}</span>}
                    </span>
                  </summary>
                  <Pasos ruta={r} actual={incidente.id} todos={todos} />
                </details>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
