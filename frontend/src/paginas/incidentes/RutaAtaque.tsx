/**
 * Los caminos hasta cada activo: qué pasos ha confirmado una detección (y de qué incidente) y cuáles solo son posibles.
 * Son del ataque entero, y la pantalla lo dice.
 */
import { Check, ChevronDown } from 'lucide-react'
import { Link } from 'react-router'

import { useRutas, type PasoRuta, type RutaAtaque as Ruta } from '@/api/rutas'
import { Fallo } from '@/componentes/Aviso'
import { Huecos } from '@/componentes/Cargando'
import { ENLACE } from '@/componentes/clases'
import type { Incidente } from '@/dominio/incidente'
import { fraseDetalle, POSIBLE, tituloPaso } from '@/dominio/pasos'
import { incidenteEnFrase } from '@/dominio/patrones'
import { useEnlace } from '@/estado/useCaso'
import { cn } from '@/lib/utils'

interface Props {
  incidente: Incidente
  vecinos: readonly Incidente[]
}

/** Quién confirma el paso: este incidente, otros del mismo ataque o el primer contacto con el atacante. */
function Confirma({ paso, actual, vecinos }: { paso: PasoRuta; actual: string; vecinos: readonly Incidente[] }) {
  const enlace = useEnlace()
  if (paso.confirmadoPor.includes(actual)) return <span className="font-medium text-texto">Lo confirma este incidente.</span>
  if (paso.regla === 'acceso_inicial_usuario') return <>Confirmado por el primer contacto con el atacante, {paso.confirmadoPor.join(', ')}.</>
  const otros = vecinos.filter((i) => paso.confirmadoPor.includes(i.id))
  if (otros.length === 0) return <>Confirmado por otra detección.</>
  return (
    <>
      Lo confirma{otros.length > 1 && 'n'}{' '}
      {otros.map((i, n) => (
        <span key={i.id}>
          {n > 0 && ' y '}
          <Link to={enlace('/incidentes', { id: i.id, vista: 'rutas' })} className={ENLACE}>
            {incidenteEnFrase(i)}
          </Link>
        </span>
      ))}
      .
    </>
  )
}

function Pasos({ ruta, actual, vecinos }: { ruta: Ruta; actual: string; vecinos: readonly Incidente[] }) {
  return (
    <ol className="mt-3 grid gap-3">
      {ruta.pasos.map((p, n) => {
        const detalle = fraseDetalle(p.regla, p.detalle)
        return (
          <li key={n} className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-3">
            <span
              aria-hidden
              className={cn(
                'cifra flex size-6 items-center justify-center rounded-full text-xs font-semibold',
                p.confirmado ? 'bg-peligro text-superficie' : 'border border-dashed border-borde-discontinuo text-texto-suave',
              )}
            >
              {p.confirmado ? <Check className="size-3.5" /> : n + 1}
            </span>
            <div className="min-w-0 text-sm text-texto-suave">
              <p className="text-base font-medium break-words text-texto">{tituloPaso(p)}</p>
              {detalle && <p className="break-words">{detalle}</p>}
              <p>{p.confirmado ? <Confirma paso={p} actual={actual} vecinos={vecinos} /> : POSIBLE[p.base]}</p>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

/** Si un activo tiene dos caminos, en qué se distinguen. */
const distincion = (r: Ruta, todas: readonly Ruta[]) =>
  todas.some((x) => x !== r && x.activo === r.activo) ? (r.criterios[0] === 'corta' ? 'El más corto.' : 'El que tiene más pruebas.') : undefined

export function RutaAtaque({ incidente, vecinos }: Props) {
  const { data, error, refetch } = useRutas(incidente)
  const rutas = data?.rutas ?? []
  const abierta = rutas.find((r) => r.confirmaEste) ?? rutas[0]
  return (
    <section aria-label="Caminos del ataque">
      <h3>Los caminos de todo el ataque</h3>
      {error ? (
        <Fallo error={error} reintentar={() => void refetch()} />
      ) : !data ? (
        <Huecos alturas={[56, 56, 56]} className="mt-3" />
      ) : rutas.length === 0 ? (
        <p className="mt-1.5 text-texto-suave">El grafo no encuentra ningún camino hasta un activo.</p>
      ) : (
        <>
          <p className="mt-1.5 max-w-[65ch] text-texto-suave">
            Primero, los que llegan a lo más crítico.{!rutas.some((r) => r.confirmaEste) && ' Este incidente no confirma ningún paso.'}
          </p>
          <ul className="mt-3 grid gap-2">
            {rutas.map((r) => (
              <li key={r.id}>
                <details name="camino" open={r === abierta} className="group rounded-xl border border-borde px-4 py-3 open:bg-superficie-alterna/60">
                  <summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] gap-x-3 [&::-webkit-details-marker]:hidden">
                    <span className="font-medium break-words">{r.activo}</span>
                    <ChevronDown className="row-span-2 size-4 self-center text-texto-suave transition-transform duration-150 ease-suave group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
                    <span className="cifra text-sm text-texto-suave">
                      {r.confirmados} de {r.pasos.length} {r.pasos.length === 1 ? 'paso confirmado' : 'pasos confirmados'}. {distincion(r, rutas)}
                      {r.usaSintetico && ' Usa alguna vulnerabilidad asignada para el proyecto.'}
                    </span>
                  </summary>
                  <Pasos ruta={r} actual={incidente.id} vecinos={vecinos} />
                </details>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
