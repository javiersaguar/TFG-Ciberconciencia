/** Los incidentes del ataque sin revisar, por prioridad, con lo más grave que pasó en cada uno. */
import type { CSSProperties } from 'react'
import { Link } from 'react-router'

import { ENLACE } from '@/componentes/clases'
import { Lamina } from '@/componentes/Lamina'
import { Nivel } from '@/componentes/Nivel'
import { nivelDeSeveridad, type Evidencia, type Incidente } from '@/dominio/incidente'
import { tituloIncidente } from '@/dominio/patrones'
import { hora } from '@/dominio/texto'
import { useDecisiones } from '@/estado/triaje'
import { useEnlace } from '@/estado/useCaso'

import { hechosClave } from './cola'

/** Los que caben sin tener que elegir entre demasiados. */
const CUANTOS = 5

interface Props {
  incidentes: readonly Incidente[]
  evidencias: ReadonlyMap<string, Evidencia> | undefined
  sinPruebas: boolean
  caso: string
}

export function Cola({ incidentes, evidencias, sinPruebas, caso }: Props) {
  const enlace = useEnlace()
  const decisiones = useDecisiones()
  const pendientes = incidentes.filter((i) => !decisiones[i.id])
  const revisados = incidentes.length - pendientes.length
  const primeros = pendientes.slice(0, CUANTOS)
  const hechos = evidencias && hechosClave(primeros, evidencias)
  return (
    <Lamina
      titulo="Por dónde empezar"
      accion={
        <Link to={enlace('/incidentes', { caso })} className={ENLACE}>
          Ver los {incidentes.length}
        </Link>
      }
    >
      {pendientes.length === 0 ? (
        <p className="text-texto-suave">Has revisado todos los incidentes de este ataque.</p>
      ) : (
        <ul className="entrada-escalonada -mx-2 -my-1 grid gap-0.5">
          {primeros.map((i, orden) => {
            const hecho = hechos?.get(i.id)
            return (
              <li key={i.id} style={{ '--i': orden } as CSSProperties}>
                <Link to={enlace('/incidentes', { caso, id: i.id })} className="group grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-baseline gap-x-2 rounded-lg px-2 py-2 transition-colors duration-150 hover:bg-superficie-alterna">
                  <span className="cifra text-xl font-semibold" title="Prioridad, de 0 a 100">
                    <span className="sr-only">Prioridad </span>
                    {Math.round(i.puntuacion * 100)}
                  </span>
                  <span className="min-w-0">
                    <span className="block font-medium group-hover:text-acento sm:truncate">{tituloIncidente(i)}</span>
                    {hecho ? (
                      <span className="block text-sm text-texto-suave sm:truncate">
                        <span className="cifra">{hora(hecho.desde)}</span> {hecho.frase}
                      </span>
                    ) : (
                      <span className="cifra block text-sm text-texto-suave">{sinPruebas || hechos ? hora(i.hasta) : <span className="hueco inline-block h-3 w-48 max-w-full" />}</span>
                    )}
                  </span>
                  <Nivel nivel={nivelDeSeveridad(i.severidad)} />
                </Link>
              </li>
            )
          })}
        </ul>
      )}
      {revisados > 0 && pendientes.length > 0 && <p className="mt-3 text-sm text-texto-suave">{revisados === 1 ? 'Has revisado uno.' : `Has revisado ${revisados}.`}</p>}
    </Lamina>
  )
}
