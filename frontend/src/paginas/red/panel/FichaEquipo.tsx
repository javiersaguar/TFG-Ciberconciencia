/** Lo que se sabe de un equipo: cómo llegó el atacante o cómo podría llegar, sus alertas, con quién habla y qué probar. */
import { ArrowRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { Boton } from '@/componentes/Boton'
import { ENLACE } from '@/componentes/clases'
import { Filas } from '@/componentes/Filas'
import { aspecto, describir, papel } from '@/componentes/mapa/estados'
import { Nivel } from '@/componentes/Nivel'
import { Pasos } from '@/componentes/Pasos'
import { Plegable } from '@/componentes/Plegable'
import type { PorNivel } from '@/dominio/actividad'
import { ejecuta, type Escenario } from '@/dominio/escenario'
import { NIVELES } from '@/dominio/incidente'
import { proteger, type Resultado } from '@/dominio/plan'
import { camino, mismaMedida, type Medida, type Punto } from '@/dominio/razonador'
import { comoLlego, conexionesDe, llamar, type EquipoSituado } from '@/dominio/situacion'
import { hora, miles } from '@/dominio/texto'
import { useEnlace } from '@/estado/useCaso'
import { cn } from '@/lib/utils'

import { ICONO_NODO } from '../iconos'
import { totalDe, type Nodo } from '../vista'
import { Bloque } from './piezas'

interface Props {
  x: EquipoSituado
  nodo: Nodo
  e: Escenario
  punto: Punto
  actual: Resultado
  elegidas: readonly Medida[]
  /** Abre las medidas con estas puestas. */
  alProbar: (medidas: readonly Medida[]) => void
  alSuponer: (equipo: string) => void
}

export function FichaEquipo({ x, nodo, e, punto, actual, elegidas, alProbar, alSuponer }: Props) {
  const { nombre, ips, interno, vigilado } = x.equipo
  const Icono = ICONO_NODO[nodo.tipo]
  const direccion = ips.filter((ip) => ip !== nombre).join(', ')
  const aislar: Medida = { tipo: 'aislar', valor: nombre }

  let recorrido: ReactNode = null
  let accion: { texto: string; hacer: () => void } | undefined
  if (x.aislado) {
    accion = { texto: 'Dejar de aislarlo', hacer: () => alProbar(elegidas.filter((m) => !mismaMedida(m, aislar))) }
  } else if (x.estado === 'tomado') {
    accion = { texto: 'Probar a aislarlo', hacer: () => alProbar([aislar]) }
  } else if (x.estado === 'alcanzable') {
    const plan = proteger(e, punto, nombre)
    if (plan) accion = { texto: 'Cómo protegerlo', hacer: () => alProbar(plan.medidas) }
  } else if (interno) {
    accion = { texto: 'Suponer que cae', hacer: () => alSuponer(nombre) }
  }
  if (x.estado === 'tomado') {
    const pasos = comoLlego(punto, nombre)
    if (pasos.length > 0) recorrido = <Pasos pasos={pasos} momento={punto.momento} />
  } else if (x.estado === 'alcanzable') {
    recorrido = <Pasos pasos={camino(actual.alcance, ejecuta(nombre, 'user'))} momento={punto.momento} posibles />
  }

  return (
    <>
      <div className="flex items-center gap-3">
        <Icono className={cn('size-6 shrink-0', aspecto(x).tinta)} strokeWidth={1.8} aria-hidden />
        <div className="min-w-0">
          <h2 className="truncate text-lg">{nombre}</h2>
          <p className="text-sm text-texto-suave">
            {papel(x)}
            {direccion && `, ${direccion}`}
          </p>
        </div>
      </div>
      <p className="mt-3 text-pretty">{describir(x)}</p>
      {accion && (
        <Boton onClick={accion.hacer} className="mt-3 w-full">
          {accion.texto}
        </Boton>
      )}
      {recorrido && <Bloque titulo={x.estado === 'tomado' ? 'Cómo llegó' : 'Cómo podría llegar'}>{recorrido}</Bloque>}
      {vigilado && interno && nodo.alertas && <Alertas equipo={nombre} alertas={nodo.alertas} momento={punto.momento} />}
      <Resto e={e} nombre={nombre} momento={punto.momento} />
    </>
  )
}

function Alertas({ equipo, alertas, momento }: { equipo: string; alertas: PorNivel; momento: number }) {
  const enlace = useEnlace()
  const total = totalDe(alertas)
  return (
    <Bloque
      titulo="Alertas"
      accion={
        total > 0 && (
          <Link to={enlace('/cronologia', { equipo })} className={cn(ENLACE, 'inline-flex items-center gap-1 text-sm')}>
            Verlas
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        )
      }
    >
      {total === 0 ? (
        <p className="text-texto-suave">Ninguna hasta las {hora(momento)}.</p>
      ) : (
        <>
          <p>
            <span className="cifra font-semibold">{miles(total)}</span> hasta las {hora(momento)}
          </p>
          <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
            {NIVELES.filter((n) => alertas[n] > 0).map((n) => (
              <li key={n} className="flex items-baseline gap-1.5">
                <Nivel nivel={n} />
                <span className="cifra text-sm">{miles(alertas[n])}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Bloque>
  )
}

/** Con quién habla y lo que se le asignó para el proyecto. */
function Resto({ e, nombre, momento }: { e: Escenario; nombre: string; momento: number }) {
  const conexiones = conexionesDe(e, nombre, momento)
  const activos = e.activos.filter((a) => a.equipo === nombre)
  const fallos = e.vulnerabilidades.filter((v) => v.equipo === nombre)
  return (
    <div className="mt-6 grid gap-2">
      {conexiones.length > 0 && (
        <Plegable titulo="Con quién habla">
          <Filas filas={conexiones.map((c) => [`${c.entrante ? 'Desde' : 'Hacia'} ${llamar(e, c.con)}`, c.servicios.join(', ')])} />
        </Plegable>
      )}
      {activos.length + fallos.length > 0 && (
        <Plegable titulo="Qué guarda y qué fallos tiene">
          <Filas filas={[...activos.map((a) => [a.nombre, `Criticidad ${a.criticidad} de 10`] as const), ...fallos.map((v) => [v.nombre, v.cve] as const)]} />
          <p className="mt-2 text-sm text-texto-suave">Asignado para el proyecto: no sale de los datos.</p>
        </Plegable>
      )}
    </div>
  )
}
