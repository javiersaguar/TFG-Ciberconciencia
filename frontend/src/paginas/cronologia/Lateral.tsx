/** Lo que hay a la derecha de la cronología: lo elegido o, si no hay nada elegido, un resumen del tramo que se ve. */
import { Box, Focus, Search, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { Boton, BotonEnlace } from '@/componentes/Boton'
import { ENLACE } from '@/componentes/clases'
import { Nivel } from '@/componentes/Nivel'
import { Plegable } from '@/componentes/Plegable'
import { BotonPreguntar } from '@/copiloto/BotonPreguntar'
import type { AlertaSuelta, ConexionVista } from '@/dominio/actividad'
import { repartoPorNivel, saltoDe } from '@/dominio/actividad'
import type { Escenario, IncidenteEscenario } from '@/dominio/escenario'
import { nombreFichero, nombreUsuario } from '@/dominio/historia'
import { QUE_ES, tituloIncidente } from '@/dominio/patrones'
import { dia, duracion, hora, horaCorta, miles } from '@/dominio/texto'
import { escribirMomento } from '@/estado/momento'
import { useEnlace } from '@/estado/useCaso'

import { reglasMasVistas, type Racha, type Rango } from './linea'

const titulo = (i: IncidenteEscenario) => tituloIncidente({ patron: i.patron, equipos: i.equipos.map((x) => x.nombre) })

/** El marco de lo elegido, con su botón para soltarlo. */
function Ficha({ alSoltar, children }: { alSoltar: () => void; children: ReactNode }) {
  return (
    <article aria-label="Lo elegido" className="entrada-pieza relative rounded-2xl border border-borde bg-superficie p-4 shadow-tarjeta sm:p-5">
      <Boton tono="neutro" tamano="icono" aria-label="Soltar lo elegido" title="Soltar lo elegido" onClick={alSoltar} className="absolute top-2.5 right-2.5 size-8">
        <X aria-hidden />
      </Boton>
      {children}
    </article>
  )
}

function Datos({ filas }: { filas: [string, ReactNode][] }) {
  return (
    <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
      {filas.map(([nombre, valor]) => (
        <div key={nombre} className="contents">
          <dt className="text-texto-suave">{nombre}</dt>
          <dd className="break-words">{valor}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Las dos salidas de cualquier momento: cómo estaba la red y qué más pasó. */
function Salidas({ e, en, sel, equipo, etiqueta, id }: { e: Escenario; en: number; sel: string; equipo: string; etiqueta: string; id: string }) {
  const enlace = useEnlace()
  const quitar = { desde: undefined, hasta: undefined, incidente: undefined }
  return (
    <div className="mt-5 flex flex-wrap gap-2">
      <BotonEnlace to={enlace('/conciencia', { t: escribirMomento(en, e) })}>
        <Box aria-hidden />
        La red entonces
      </BotonEnlace>
      <BotonEnlace to={enlace('/ataque', { ...quitar, sel })}>Grafo</BotonEnlace>
      <BotonPreguntar
        tono="neutro"
        pregunta={`¿Qué pasó en ${equipo} entre ${horaCorta(Math.max(e.inicio, en - 60_000))} y ${horaCorta(Math.min(e.fin, en + 60_000))}?`}
        seleccion={{ tipo: 'evento', id, etiqueta }}
      />
    </div>
  )
}

function DeIncidentes({ e, ids }: { e: Escenario; ids: readonly string[] }) {
  const enlace = useEnlace()
  const suyos = e.incidentes.filter((i) => ids.includes(i.id))
  if (suyos.length === 0) return <p className="mt-4 text-sm text-texto-suave">No está en ningún incidente.</p>
  return (
    <p className="mt-4 text-sm">
      Es prueba de{' '}
      {suyos.map((i, n) => (
        <span key={i.id}>
          {n > 0 && ' y '}
          <Link to={enlace('/incidentes', { id: i.id, caso: undefined })} className={ENLACE}>
            {titulo(i)}
          </Link>
        </span>
      ))}
      .
    </p>
  )
}

const TOPE = 30

export function DetalleRacha({ e, racha: { primera: a, alertas }, elegida, alElegir, alSoltar }: { e: Escenario; racha: Racha; elegida: AlertaSuelta; alElegir: (a: AlertaSuelta) => void; alSoltar: () => void }) {
  const enlace = useEnlace()
  const ultima = alertas[alertas.length - 1]
  const incidentes = [...new Set(alertas.flatMap((x) => x.incidentes))]
  return (
    <Ficha alSoltar={alSoltar}>
      <Nivel nivel={a.nivel} />
      <h2 className="mt-1 pr-6 text-lg break-words">{a.regla}</h2>
      <p className="cifra mt-1 text-sm text-texto-suave">
        {a.equipo}, {alertas.length === 1 ? `a las ${hora(a.en)}` : `${miles(alertas.length)} veces, de ${hora(a.en)} a ${hora(ultima.en)}`}
      </p>
      <Datos
        filas={[
          ['Programa', elegida.proceso ? <span title={elegida.proceso}>{nombreFichero(elegida.proceso)}</span> : 'Sin dato'],
          ['Cuenta', elegida.usuario ? nombreUsuario(elegida.usuario) : 'Sin dato'],
          [
            a.tecnicas.length === 1 ? 'Técnica' : 'Técnicas',
            a.tecnicas.length
              ? a.tecnicas.map((t, n) => (
                  <span key={t}>
                    {n > 0 && ', '}
                    <Link to={enlace('/attack', { tecnica: t })} className={ENLACE}>
                      {t}
                    </Link>
                  </span>
                ))
              : 'Ninguna',
          ],
          ['Registro', `Evento ${elegida.evento} de Windows${elegida.aproximada ? '. Su hora solo llega al segundo' : ''}`],
        ]}
      />
      <DeIncidentes e={e} ids={incidentes} />
      {alertas.length > 1 && (
        <Plegable titulo="Una a una" className="mt-4">
          <ol className="grid gap-0.5 text-sm">
            {alertas.slice(0, TOPE).map((x) => (
              <li key={x.id}>
                <button type="button" aria-current={x === elegida || undefined} onClick={() => alElegir(x)} className="grid w-full cursor-pointer grid-cols-[4.25rem_minmax(0,1fr)] gap-x-2 rounded-md px-1.5 py-1 text-left hover:bg-superficie-alterna aria-current:bg-acento-suave">
                  <span className="cifra text-texto-suave">{hora(x.en)}</span>
                  <span className="truncate">{x.proceso ? nombreFichero(x.proceso) : 'Sin programa'}</span>
                </button>
              </li>
            ))}
          </ol>
          {alertas.length > TOPE && <p className="mt-2 text-sm text-texto-suave">Y {miles(alertas.length - TOPE)} más.</p>}
        </Plegable>
      )}
      <Salidas e={e} en={elegida.en} sel={incidentes[0] ? `camp-${incidentes[0]}` : `host-${a.equipo.toLowerCase()}`} equipo={a.equipo} etiqueta={a.regla} id={elegida.id} />
    </Ficha>
  )
}

export function DetalleConexion({ e, conexion: c, iguales, alSoltar }: { e: Escenario; conexion: ConexionVista; iguales: readonly ConexionVista[]; alSoltar: () => void }) {
  const salto = saltoDe(c, e.incidentes)
  return (
    <Ficha alSoltar={alSoltar}>
      <h2 className="pr-6 text-lg">
        {c.origen} se conecta a {c.destino}
      </h2>
      <p className="cifra mt-1 text-sm text-texto-suave">
        A las {hora(c.en)}, por {c.servicio}
      </p>
      <Datos
        filas={[
          ['Puerto', <span className="cifra">{c.puerto}</span>],
          ['Programa', c.proceso ? <span title={c.proceso}>{nombreFichero(c.proceso)}</span> : 'Sin dato'],
          ['Cuenta', c.usuario ? nombreUsuario(c.usuario) : 'Sin dato'],
          ['En total', `${miles(iguales.length)} ${iguales.length === 1 ? 'conexión' : 'conexiones'} entre los dos en la captura`],
        ]}
      />
      {salto ? <DeIncidentes e={e} ids={[salto.id]} /> : <p className="mt-4 text-sm text-texto-suave">Ningún incidente la usa. Entre equipos de un mismo dominio este tráfico es corriente.</p>}
      <Salidas e={e} en={c.en} sel={salto ? `camp-${salto.id}` : `host-${c.destino.toLowerCase()}`} equipo={c.destino} etiqueta={`${c.origen} a ${c.destino}`} id={`con-${c.en}`} />
    </Ficha>
  )
}

export function DetalleIncidente({ e, incidente: i, alertas, alAcercar, alSoltar }: { e: Escenario; incidente: IncidenteEscenario; alertas: number; alAcercar: () => void; alSoltar: () => void }) {
  const enlace = useEnlace()
  return (
    <Ficha alSoltar={alSoltar}>
      <h2 className="pr-6 text-lg break-words">{titulo(i)}</h2>
      <p className="cifra mt-1 text-sm text-texto-suave">
        De {hora(i.desde)} a {hora(i.hasta)}, {duracion(i.hasta - i.desde)}
      </p>
      <p className="mt-3">{QUE_ES[i.patron]}</p>
      <p className="mt-2 text-sm text-texto-suave">
        {alertas === 0 ? 'Se apoya en eventos sin alerta.' : `${miles(alertas)} ${alertas === 1 ? 'alerta es prueba suya: es la que sigue' : 'alertas son prueba suya: son las que siguen'} a todo color en el gráfico.`}
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        <BotonEnlace tono="principal" to={enlace('/incidentes', { id: i.id, caso: undefined, desde: undefined, hasta: undefined })}>
          <Search aria-hidden />
          Ver el incidente
        </BotonEnlace>
        <Boton onClick={alAcercar}>
          <Focus aria-hidden />
          Acercar
        </Boton>
        <BotonEnlace to={enlace('/conciencia', { t: escribirMomento(i.hasta, e) })}>
          <Box aria-hidden />
          La red entonces
        </BotonEnlace>
      </div>
    </Ficha>
  )
}

interface PropsTramo {
  e: Escenario
  rango: Rango
  alertas: readonly AlertaSuelta[]
  alElegirIncidente: (id: string) => void
  alBuscar: (regla: string) => void
}

export function ResumenTramo({ e, rango, alertas, alElegirIncidente, alBuscar }: PropsTramo) {
  const incidentes = e.incidentes.filter((i) => i.hasta >= rango.desde && i.desde <= rango.hasta).toSorted((a, b) => a.desde - b.desde)
  const reglas = reglasMasVistas(alertas, 5)
  return (
    <section aria-label="Lo que se ve" className="rounded-2xl border border-borde bg-superficie p-4 shadow-tarjeta sm:p-5">
      <h2 className="text-lg">
        {alertas.length === 0 ? 'Ninguna alerta' : `${miles(alertas.length)} ${alertas.length === 1 ? 'alerta' : 'alertas'}`} en {duracion(rango.hasta - rango.desde)}
      </h2>
      <p className="cifra mt-1 text-sm text-texto-suave">{dia(rango.desde)}, hora UTC</p>
      {alertas.length > 0 && (
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
          {repartoPorNivel(alertas).map(({ nivel, alertas: n }) => (
            <span key={nivel} className="cifra whitespace-nowrap">
              <span className="font-semibold">{miles(n)}</span> <Nivel nivel={nivel} />
            </span>
          ))}
        </p>
      )}
      {incidentes.length > 0 && (
        <>
          <h3 className="mt-5">Incidentes, por orden</h3>
          <ol className="mt-1.5 -mx-2 grid">
            {incidentes.map((i) => (
              <li key={i.id}>
                <button type="button" onClick={() => alElegirIncidente(i.id)} className="grid w-full cursor-pointer grid-cols-[4.25rem_minmax(0,1fr)] gap-x-2 rounded-lg px-2 py-1.5 text-left transition-colors duration-150 hover:bg-superficie-alterna">
                  <span className="cifra text-texto-suave">{hora(i.desde)}</span>
                  <span className="font-medium">{titulo(i)}</span>
                </button>
              </li>
            ))}
          </ol>
        </>
      )}
      {reglas.length > 0 && (
        <>
          <h3 className="mt-5">Reglas que más saltan</h3>
          <ul className="mt-1.5 -mx-2 grid">
            {reglas.map((r) => (
              <li key={r.regla}>
                <button type="button" title="Ver solo esta regla" onClick={() => alBuscar(r.regla)} className="grid w-full cursor-pointer grid-cols-[2.25rem_minmax(0,1fr)] gap-x-2 rounded-lg px-2 py-1.5 text-left transition-colors duration-150 hover:bg-superficie-alterna">
                  <span className="cifra text-right text-texto-suave">{miles(r.veces)}</span>
                  <span className="break-words">{r.regla}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
