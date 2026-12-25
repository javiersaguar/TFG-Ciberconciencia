/** Qué hacer ahora, qué tiene el atacante, a dónde puede llegar y en qué se basa todo eso. */
import { ArrowRight, TriangleAlert, UserRoundKey } from 'lucide-react'
import { Link } from 'react-router'

import { Boton } from '@/componentes/Boton'
import { ENLACE } from '@/componentes/clases'
import { ListaMedidas } from '@/componentes/ListaMedidas'
import type { Escenario } from '@/dominio/escenario'
import type { Incidente } from '@/dominio/incidente'
import { tituloIncidente } from '@/dominio/patrones'
import type { Recomendacion } from '@/dominio/plan'
import { cuentasRobadas, llamar, type Situacion as Estado } from '@/dominio/situacion'
import type { Punto } from '@/dominio/razonador'
import { enumerar, hora } from '@/dominio/texto'
import { useEnlace } from '@/estado/useCaso'

import { ICONO_NODO } from '../iconos'
import { Bloque, FilaEquipo } from './piezas'

interface Props {
  e: Escenario
  punto: Punto
  plan: Recomendacion
  situacion: Estado
  incidentes: readonly Incidente[]
  alElegir: (equipo: string) => void
  alProbar: () => void
  alIr: (t: number) => void
}

/** Cuántos incidentes se enseñan antes de mandar a la lista. */
const POCOS = 3

export function Situacion({ e, punto, plan, situacion, incidentes, alElegir, alProbar, alIr }: Props) {
  const enlace = useEnlace()
  const tomados = situacion.equipos.filter((x) => x.estado === 'tomado')
  const alcanzables = situacion.equipos.filter((x) => x.estado === 'alcanzable')
  const cuentas = cuentasRobadas(punto)
  const conocidos = incidentes.filter((i) => punto.conocidos.some((x) => x.id === i.id))
  const desde = (equipo: string) => situacion.enlaces.find((x) => x.tipo === 'posible' && x.destino === equipo)?.origen
  const icono = (equipo: string) => ICONO_NODO[e.equipos.find((x) => x.nombre === equipo)?.papel === 'controlador' ? 'dc' : 'estacion']

  if (punto.conocidos.length === 0) {
    const primero = Math.min(...e.incidentes.map((i) => i.hasta))
    return (
      <Bloque titulo="Nada que contener todavía">
        <p className="text-texto-suave">En este momento de la captura ningún incidente señala a un equipo. El primero se conoce a las {hora(primero)}.</p>
        <Boton className="mt-4" onClick={() => alIr(primero)}>
          Ir al primer aviso
          <ArrowRight aria-hidden />
        </Boton>
      </Bloque>
    )
  }
  return (
    <>
      <QueHacer e={e} plan={plan} alProbar={alProbar} />
      {(tomados.length > 0 || cuentas.length > 0) && (
        <Bloque titulo="Lo que tiene el atacante">
          <ul>
            {tomados.map((x) => (
              <FilaEquipo
                key={x.equipo.nombre}
                icono={icono(x.equipo.nombre)}
                tinta="text-peligro"
                titulo={x.equipo.nombre}
                detalle={`${x.privilegio === 'admin' ? 'Administrador' : 'Usuario'}${x.desde === undefined ? ', supuesto' : ` desde las ${hora(x.desde)}`}`}
                alPulsar={() => alElegir(x.equipo.nombre)}
              />
            ))}
          </ul>
          {cuentas.length > 0 && (
            <p className="flex items-center gap-3 py-1.5">
              <UserRoundKey className="size-[1.125rem] shrink-0 text-peligro" strokeWidth={2} aria-hidden />
              <span>
                {cuentas.length === 1 ? 'La contraseña' : 'Las contraseñas'} de {enumerar(cuentas)}
              </span>
            </p>
          )}
        </Bloque>
      )}
      <Bloque titulo="A dónde puede llegar">
        {alcanzables.length === 0 ? (
          <p className="text-texto-suave">No se conoce ninguna forma de que llegue a más equipos.</p>
        ) : (
          <ul>
            {alcanzables.map((x) => {
              const origen = desde(x.equipo.nombre)
              return (
                <FilaEquipo
                  key={x.equipo.nombre}
                  icono={x.equipo.vigilado ? icono(x.equipo.nombre) : ICONO_NODO.desconocido}
                  tinta="text-aviso"
                  titulo={llamar(e, x.equipo.nombre)}
                  detalle={origen && `Desde ${origen}`}
                  alPulsar={() => alElegir(x.equipo.nombre)}
                />
              )
            })}
          </ul>
        )}
      </Bloque>
      {conocidos.length > 0 && (
        <Bloque
          titulo="En qué se basa"
          accion={
            conocidos.length > POCOS && (
              <Link to={enlace('/incidentes')} className={`${ENLACE} text-sm`}>
                Ver los {conocidos.length}
              </Link>
            )
          }
        >
          <ul>
            {conocidos.slice(0, POCOS).map((i) => (
              <li key={i.id}>
                <Link to={enlace('/incidentes', { id: i.id })} className="group -mx-2 flex items-baseline gap-3 rounded-lg px-2 py-1.5 hover:bg-superficie-alterna">
                  <span className="cifra w-[1.125rem] shrink-0 text-right font-semibold" title="Prioridad, de 0 a 100">
                    <span className="sr-only">Prioridad </span>
                    {Math.round(i.puntuacion * 100)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium break-words group-hover:text-acento">{tituloIncidente(i)}</span>
                    <span className="cifra block text-sm text-texto-suave">A las {hora(i.hasta)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Bloque>
      )}
    </>
  )
}

function QueHacer({ e, plan: { minimo, completo }, alProbar }: { e: Escenario; plan: Recomendacion; alProbar: () => void }) {
  const elegido = minimo.medidas.length > 0 ? minimo : completo
  return (
    <section className="rounded-xl bg-superficie-alterna p-3.5">
      <h2 className="text-base">Qué hacer ahora</h2>
      {elegido ? (
        <>
          <div className="mt-2">
            <ListaMedidas escenario={e} medidas={elegido.medidas} />
          </div>
          <p className="mt-2 text-sm text-texto-suave">
            {elegido.avances.length === 0 ? 'Es lo mínimo para que no pueda avanzar más.' : `Es lo que más lo frena. Aún podría llegar a ${enumerar(elegido.equipos.map((x) => llamar(e, x)))}.`}
          </p>
          {elegido.impacto.sinInicioDeSesion && (
            <p className="mt-2 flex items-start gap-2 text-sm text-aviso">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              Mientras dure, nadie podrá iniciar sesión en el dominio.
            </p>
          )}
          <Boton className="mt-3 w-full" onClick={alProbar}>
            Probar medidas
            <ArrowRight aria-hidden />
          </Boton>
        </>
      ) : (
        <p className="mt-1 text-sm text-texto-suave">Ningún equipo está en manos del atacante: no hay nada que contener.</p>
      )}
    </section>
  )
}
