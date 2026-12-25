/**
 * Un incidente entero: qué pasó, qué hace pensar que es un ataque, por qué tiene esa prioridad y hasta dónde llega.
 * Cada pregunta tiene su pestaña (`?vista=`), así que solo se ve una respuesta a la vez.
 */
import { ArrowLeft, Boxes, ChartNoAxesGantt, LifeBuoy, Siren, Waypoints } from 'lucide-react'
import { useMemo } from 'react'

import { useNombreCaptura } from '@/api/alertas'
import { useEscenarios } from '@/api/escenarios'
import { useDetalle, useEvidencia } from '@/api/incidentes'
import { Fallo } from '@/componentes/Aviso'
import { BotonEnlace } from '@/componentes/Boton'
import { BotonCopiar } from '@/componentes/BotonCopiar'
import { Huecos } from '@/componentes/Cargando'
import { Nivel } from '@/componentes/Nivel'
import { Segmentos } from '@/componentes/Segmentos'
import { BotonPreguntar } from '@/copiloto/BotonPreguntar'
import { contar } from '@/dominio/historia'
import { nivelDeSeveridad, type Incidente } from '@/dominio/incidente'
import { informeIncidente } from '@/dominio/informe'
import { juzgar } from '@/dominio/juicio'
import { tituloIncidente } from '@/dominio/patrones'
import { dia, tramo } from '@/dominio/texto'
import { casoDeCaptura } from '@/estado/caso'
import { escribirMomento } from '@/estado/momento'
import { useDecisiones } from '@/estado/triaje'
import { useEnlace, useParametros } from '@/estado/useCaso'

import { HastaDonde } from './HastaDonde'
import { Historia } from './Historia'
import { Indicios } from './Indicios'
import { Prioridad } from './Prioridad'
import { Nota, Revision } from './Revision'
import { RutaAtaque } from './RutaAtaque'

const VISTAS = [
  { valor: 'historia', texto: 'Qué pasó' },
  { valor: 'indicios', texto: 'Indicios' },
  { valor: 'prioridad', texto: 'Prioridad' },
  { valor: 'rutas', texto: 'Hasta dónde llega' },
] as const
type Vista = (typeof VISTAS)[number]['valor']

interface Props {
  incidente: Incidente
  /** Los de su misma captura, él incluido. */
  vecinos: readonly Incidente[]
  /** Cuántos hay con su misma cobertura: el puesto se lee sobre ellos. */
  comparables: number
}

export function Detalle({ incidente: i, vecinos, comparables }: Props) {
  const enlace = useEnlace()
  const [params, cambiar] = useParametros()
  const nombre = useNombreCaptura()
  const escenarios = useEscenarios()
  const detalle = useDetalle(i.id)
  const evidencia = useEvidencia(i.id)
  const triaje = useDecisiones()[i.id]

  const caso = casoDeCaptura(i.captura)
  const escenario = escenarios.data?.escenarios.find((e) => e.captura === i.captura)
  const vistas = VISTAS.filter((v) => v.valor !== 'rutas' || i.ataque !== null)
  const vista: Vista = vistas.find((v) => v.valor === params.get('vista'))?.valor ?? 'historia'

  const momentos = useMemo(() => evidencia.data && contar(evidencia.data.hechos), [evidencia.data])
  const juicio = useMemo(
    () => evidencia.data && detalle.data && juzgar(i, evidencia.data, { vecinos, sinDato: detalle.data.sinDato, conGrafo: i.ataque !== null }),
    [evidencia.data, detalle.data, i, vecinos],
  )
  const aqui = { caso, t: escenario && escribirMomento(i.hasta, escenario) }
  const fallo = detalle.error ?? evidencia.error

  return (
    <article aria-labelledby="titulo-incidente" className="rounded-2xl border border-borde bg-superficie shadow-tarjeta">
      <header className="px-4 pt-4 sm:px-6 sm:pt-5">
        <BotonEnlace tono="neutro" tamano="menor" to={enlace('/incidentes', { id: undefined })} className="-ml-2.5 mb-2 lg:hidden">
          <ArrowLeft aria-hidden />
          Incidentes
        </BotonEnlace>
        <div className="flex items-start justify-between gap-5">
          <div className="min-w-0">
            <h2 id="titulo-incidente" className="text-xl break-words">{tituloIncidente(i)}</h2>
            <p className="cifra mt-1 text-sm text-texto-suave">
              {dia(i.desde)}, {tramo(i.desde, i.hasta)}. {nombre(i.captura)}.
            </p>
            <Nivel nivel={nivelDeSeveridad(i.severidad)} className="mt-1.5 inline-block" />
          </div>
          <p className="cifra shrink-0 text-right">
            <span className="block text-3xl font-semibold">{Math.round(i.puntuacion * 100)}</span>
            <span className="block text-xs text-texto-suave">prioridad</span>
          </p>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Revision id={i.id} triaje={triaje} />
          <BotonEnlace tono="principal" to={enlace('/respuesta', { caso, id: i.id })}>
            <LifeBuoy aria-hidden />
            Plan de respuesta
          </BotonEnlace>
        </div>
        {triaje && <Nota id={i.id} triaje={triaje} />}
        <nav aria-label="Ver este incidente en" className="-mx-2.5 mt-2 flex flex-wrap items-center">
          <BotonEnlace tono="sutil" tamano="menor" to={enlace('/alertas', { caso: caso ?? i.captura, incidente: i.id })}>
            <Siren aria-hidden />
            Alertas
          </BotonEnlace>
          {caso && (
            <>
              <BotonEnlace tono="sutil" tamano="menor" to={enlace('/conciencia', aqui)}>
                <Boxes aria-hidden />
                Red en 3D
              </BotonEnlace>
              <BotonEnlace tono="sutil" tamano="menor" to={enlace('/ataque', { ...aqui, sel: `camp-${i.id}` })}>
                <Waypoints aria-hidden />
                Grafo
              </BotonEnlace>
              <BotonEnlace tono="sutil" tamano="menor" to={enlace('/cronologia', { ...aqui, incidente: i.id })}>
                <ChartNoAxesGantt aria-hidden />
                Cronología
              </BotonEnlace>
            </>
          )}
          <BotonPreguntar pregunta="Explícame este incidente" seleccion={{ tipo: 'incidente', id: i.id, etiqueta: tituloIncidente(i) }} caso={caso} />
          {momentos && juicio && evidencia.data && (
            <BotonCopiar tono="sutil" tamano="menor" texto={() => informeIncidente({ incidente: i, captura: nombre(i.captura), momentos, reglas: evidencia.data!.reglas, juicio, triaje })}>
              Copiar informe
            </BotonCopiar>
          )}
        </nav>
        <Segmentos etiqueta="Qué se quiere saber" opciones={vistas} valor={vista} alElegir={(v) => cambiar({ id: i.id, vista: v === 'historia' ? undefined : v })} className="mt-3" />
      </header>
      <div key={vista} className="entrada-pieza px-4 pt-5 pb-6 sm:px-6">
        {fallo ? (
          <Fallo error={fallo} reintentar={() => void (detalle.error ? detalle.refetch() : evidencia.refetch())} />
        ) : vista === 'historia' ? (
          momentos && evidencia.data ? <Historia momentos={momentos} reglas={evidencia.data.reglas} tecnicas={i.tecnicas} variosEquipos={i.equipos.length > 1} /> : <Huecos alturas={[64, 64, 64, 64]} />
        ) : vista === 'indicios' ? (
          juicio ? <Indicios juicio={juicio} /> : <Huecos alturas={[120, 120]} />
        ) : vista === 'prioridad' ? (
          detalle.data ? <Prioridad detalle={detalle.data} comparables={comparables} /> : <Huecos alturas={[48, 48, 48, 48, 48]} />
        ) : (
          <div className="grid gap-7">
            {escenario && <HastaDonde incidente={i} escenario={escenario} />}
            <RutaAtaque incidente={i} vecinos={vecinos} />
          </div>
        )}
      </div>
    </article>
  )
}
