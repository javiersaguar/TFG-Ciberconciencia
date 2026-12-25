/** Una fila de la lista: por qué está en ese puesto, qué saltó a la vez y con qué incidentes tiene que ver. */
import { ArrowLeft, ChartNoAxesGantt } from 'lucide-react'
import { Link } from 'react-router'

import { useActividad } from '@/api/actividad'
import { useNombreCaptura } from '@/api/alertas'
import { useIncidentes } from '@/api/incidentes'
import { BotonEnlace } from '@/componentes/Boton'
import { ENLACE } from '@/componentes/clases'
import { Nivel } from '@/componentes/Nivel'
import { Plegable } from '@/componentes/Plegable'
import type { FilaAlertas } from '@/dominio/alerta'
import { nombreFichero, nombreUsuario } from '@/dominio/historia'
import { tituloIncidente } from '@/dominio/patrones'
import { dia, hora, miles } from '@/dominio/texto'
import { CASOS, casoDeCaptura } from '@/estado/caso'
import { useEnlace } from '@/estado/useCaso'

const decimal = (n: number) => n.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

export function DetalleFila({ fila: f }: { fila: FilaAlertas }) {
  const enlace = useEnlace()
  const nombre = useNombreCaptura()
  const incidentes = useIncidentes().data?.incidentes
  const caso = casoDeCaptura(f.captura)
  return (
    <article aria-labelledby="titulo-fila" className="entrada-pieza rounded-2xl border border-borde bg-superficie p-4 shadow-tarjeta sm:p-5">
      <BotonEnlace tono="neutro" tamano="menor" to={enlace('/alertas', { fila: undefined })} className="mb-2 -ml-2.5 lg:hidden">
        <ArrowLeft aria-hidden />
        Alertas
      </BotonEnlace>
      <Nivel nivel={f.nivel} />
      <h2 id="titulo-fila" className="mt-1 text-lg break-words">{f.regla}</h2>
      <p className="cifra mt-1 text-sm text-texto-suave">
        {f.equipo}, {dia(f.desde)}, de {hora(f.desde)} a {hora(f.hasta)}. {nombre(f.captura)}.
      </p>

      <dl className="cifra mt-4 grid grid-cols-2 gap-4">
        <div>
          <dt className="text-sm text-texto-suave">Variedad</dt>
          <dd className="text-2xl font-semibold">{decimal(f.variedad)}</dd>
        </div>
        <div>
          <dt className="text-sm text-texto-suave">{f.alertas === 1 ? 'Vez que saltó' : 'Veces que saltó'}</dt>
          <dd className="text-2xl font-semibold">{miles(f.alertas)}</dd>
        </div>
      </dl>

      <section className="mt-5">
        <h3>Por qué está en este puesto</h3>
        {f.cercanasTotal === 0 ? (
          <p className="mt-1 text-texto-suave">Ninguna otra regla saltó en este equipo a menos de 30 minutos.</p>
        ) : (
          <>
            <p className="mt-1 text-texto-suave">
              {f.cercanasTotal === 1 ? 'Otra regla saltó' : `Otras ${miles(f.cercanasTotal)} reglas saltaron`} en {f.equipo} a menos de 30 minutos de las <span className="cifra">{hora(f.pico)}</span>.
              {f.cercanasTotal > f.cercanas.length && ' Las más cercanas:'}
            </p>
            <ul className="mt-2 grid gap-1.5">
              {f.cercanas.map((r) => (
                <li key={r} className="rounded-lg bg-superficie-alterna px-3 py-2 text-sm break-words">
                  {r}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="mt-5">
        <h3>{f.incidentes.length ? 'Es prueba de' : 'No está en ningún incidente'}</h3>
        {f.incidentes.length > 0 ? (
          <ul className="mt-1 grid gap-1">
            {f.incidentes.map((id) => {
              const i = incidentes?.find((x) => x.id === id)
              return (
                <li key={id}>
                  <Link to={enlace('/incidentes', { id, caso: undefined, fila: undefined })} className={ENLACE}>
                    {i ? tituloIncidente(i) : 'Un incidente'}
                  </Link>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="mt-1 text-texto-suave">Ningún patrón de correlación la usa. Si se repite o se sale de lo normal, conviene mirarla.</p>
        )}
      </section>

      {f.tecnicas.length > 0 && (
        <p className="cifra mt-5 text-sm text-texto-suave">
          {f.tecnicas.length === 1 ? 'Técnica' : 'Técnicas'}:{' '}
          {f.tecnicas.map((t, n) => (
            <span key={t}>
              {n > 0 && ', '}
              <Link to={enlace('/attack', { tecnica: t, fila: undefined })} className={ENLACE}>{t}</Link>
            </span>
          ))}
        </p>
      )}
      {caso && (
        <>
          <UnaAUna fila={f} escenario={CASOS[caso].escenario!} />
          <BotonEnlace className="mt-4 w-full" to={enlace('/cronologia', { caso, equipo: f.equipo })}>
            <ChartNoAxesGantt aria-hidden />
            Ver en la cronología
          </BotonEnlace>
        </>
      )}
    </article>
  )
}

/** Las que se enseñan de una en una, como mucho. */
const TOPE = 25

/** Cada vez que saltó, con quién y qué programa. Solo hay detalle de los dos días de APT29. */
function UnaAUna({ fila: f, escenario }: { fila: FilaAlertas; escenario: string }) {
  const { data } = useActividad(escenario)
  const suyas = (data?.alertas ?? []).filter((a) => a.regla === f.regla && a.equipo === f.equipo && a.en >= f.desde - 1000 && a.en <= f.hasta + 1000)
  if (suyas.length === 0) return null
  return (
    <Plegable titulo="Una a una" className="mt-4">
      <ol className="grid gap-1.5 text-sm">
        {suyas.slice(0, TOPE).map((a) => (
          <li key={a.id} className="grid grid-cols-[4.25rem_minmax(0,1fr)] gap-x-3">
            <span className="cifra text-texto-suave">{hora(a.en)}</span>
            <span className="break-words">
              {a.proceso ? nombreFichero(a.proceso) : 'Sin programa'}
              {a.usuario && <span className="text-texto-suave">, {nombreUsuario(a.usuario)}</span>}
            </span>
          </li>
        ))}
      </ol>
      {suyas.length > TOPE && <p className="mt-2 text-sm text-texto-suave">Y {miles(suyas.length - TOPE)} más.</p>}
    </Plegable>
  )
}
