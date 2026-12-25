/** ¿Se puede confiar en lo que se guarda? De dónde viene, qué le falta y qué capturas hay. */
import { useDeferredValue, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'

import { useCalidad } from '@/api/observabilidad'
import { Fallo } from '@/componentes/Aviso'
import { Boton } from '@/componentes/Boton'
import { Buscador } from '@/componentes/Buscador'
import { ENLACE } from '@/componentes/clases'
import { Desplegable } from '@/componentes/Desplegable'
import { Hallazgo } from '@/componentes/Hallazgo'
import { Lamina } from '@/componentes/Lamina'
import { Plegable } from '@/componentes/Plegable'
import { nombreCaptura } from '@/dominio/captura'
import { GRUPOS_CAPTURA, grupoDe, nombreCanal, nombreClase, type Calidad, type CapturaCargada, type GrupoCaptura } from '@/dominio/cuadros'
import { dia, enumerar, horaCorta, miles, porciento, sinTildes, tamano } from '@/dominio/texto'
import { CASOS, casoDeCaptura } from '@/estado/caso'
import { cn } from '@/lib/utils'

import { porCanal, sinProcesoDeSerie, solape } from './cuadros'
import { Espera } from './Espera'

export function CalidadDatos() {
  const { data: c, error, refetch } = useCalidad()
  if (error) return <Fallo error={error} reintentar={() => void refetch()} />
  if (!c) return <Espera />
  const deSerie = sinProcesoDeSerie(c)
  const faltan = [c.sinHora > 0 && `${miles(c.sinHora)} sin hora`, c.sinRegistro > 0 && `${miles(c.sinRegistro)} sin número de registro`].filter((x) => x !== false)
  return (
    <>
      <Hallazgo titulo={faltan.length ? `Hay eventos incompletos: ${enumerar(faltan)}` : 'Todos los eventos traen su hora y su número de registro'}>
        Se guardan {miles(c.eventos)} eventos de {c.capturas} capturas y {c.equipos} equipos, a {tamano(c.bytesMedios)} de media. Al {porciento(c.sinProceso / c.eventos, 1)} le falta
        el programa que lo causó: casi todos son de {deSerie.tipos} tipos de evento que nunca lo traen.
      </Hallazgo>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Canales c={c} />
        <Tramos c={c} />
      </div>
      <Capturas capturas={c.cargadas} />
    </>
  )
}

function Canales({ c }: { c: Calidad }) {
  const canales = porCanal(c.tipos)
  return (
    <Lamina titulo="Qué llega por cada canal" detalle={`${c.tipos.length} tipos de evento distintos. Abre un canal para ver los suyos.`}>
      <div className="grid gap-1">
        {canales.map((k) => (
          <Plegable
            key={k.canal}
            titulo={
              <span className="flex min-w-0 flex-1 items-baseline gap-3">
                <span className="min-w-0 truncate">{nombreCanal(k.canal)}</span>
                <span className="cifra ml-auto text-sm font-medium">{miles(k.eventos)}</span>
              </span>
            }
          >
            <table className="mb-2 w-full text-sm">
              <thead className="sr-only">
                <tr>
                  <th scope="col">Número</th>
                  <th scope="col">Qué cuenta</th>
                  <th scope="col">Eventos</th>
                </tr>
              </thead>
              <tbody>
                {k.tipos.map((t) => (
                  <tr key={t.evento} className="align-top">
                    <td className="cifra w-12 py-1 text-texto-suave">{t.evento || ''}</td>
                    <th scope="row" className="py-1 text-left font-normal">
                      {nombreClase(t.clase)}
                      <span className="ml-2 text-xs whitespace-nowrap text-texto-suave">{t.capturas === 1 ? 'una captura' : `${t.capturas} capturas`}</span>
                    </th>
                    <td className="cifra py-1 pl-3 text-right">{miles(t.eventos)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Plegable>
        ))}
      </div>
    </Lamina>
  )
}

function Tramos({ c }: { c: Calidad }) {
  const capturas = [...new Set(c.tramos.map((t) => t.captura))].sort((a, b) => (casoDeCaptura(b) ?? b).localeCompare(casoDeCaptura(a) ?? a))
  const grupos = capturas.map((id) => {
    const suyos = c.tramos.filter((t) => t.captura === id)
    return { id, tramos: suyos, desde: Math.min(...suyos.map((t) => t.desde)), hasta: Math.max(...suyos.map((t) => t.hasta)) }
  })
  const peor = Math.min(...grupos.map((g) => solape(g.tramos)))
  return (
    <Lamina titulo="Los relojes casan" detalle={`En cada ataque, todos los canales comparten al menos el ${porciento(peor)} del tiempo: se puede ordenar lo de uno con lo de otro.`}>
      <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
        {grupos.map((g) => {
          const caso = casoDeCaptura(g.id)
          const x = (t: number) => `${((t - g.desde) / (g.hasta - g.desde)) * 100}%`
          return (
            <div key={g.id}>
              <p className="text-sm font-medium">
                {caso ? CASOS[caso].titulo : g.id}
                <span className="ml-2 font-normal text-texto-suave">{dia(g.desde)}</span>
              </p>
              <ul className="mt-2 grid gap-2.5 text-sm">
                {g.tramos.map((t, i) => (
                  <li key={t.canal}>
                    <span className="flex justify-between gap-3">
                      <span className="min-w-0 truncate text-texto-suave">{nombreCanal(t.canal)}</span>
                      <span className="cifra shrink-0">
                        {horaCorta(t.desde)} a {horaCorta(t.hasta)}
                      </span>
                    </span>
                    <span aria-hidden className="relative mt-1 block h-2">
                      <span
                        className="barra-ancha absolute inset-y-0 rounded-full bg-calor-3"
                        style={{ left: x(t.desde), right: `calc(100% - ${x(t.hasta)})`, '--i': i } as CSSProperties}
                      />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </div>
    </Lamina>
  )
}

const VERDAD: Record<string, string> = {
  completa: 'Se sabe todo lo que pasó',
  parcial: 'Se sabe una parte',
  etiquetas_reglas_ataque: 'Con ataque, según sus reglas',
  etiquetas_reglas_control: 'Sin ataque, según sus reglas',
  manifiesto_ventanas: 'Se apuntó cada prueba',
  linea_base_benigna: 'Solo uso normal',
  red_sin_etiqueta: 'Sin etiquetas',
  sin_ficha: 'Sin documentar',
}

const DE_UNA_VEZ = 12
const TODAS = 'todas'

function Capturas({ capturas }: { capturas: readonly CapturaCargada[] }) {
  const [texto, setTexto] = useState('')
  const [grupo, setGrupo] = useState<GrupoCaptura | typeof TODAS>(TODAS)
  const [cuantas, setCuantas] = useState(DE_UNA_VEZ)
  const buscado = sinTildes(useDeferredValue(texto).trim())
  const vistas = capturas.filter((c) => (grupo === TODAS || grupoDe(c.origen) === grupo) && (!buscado || sinTildes(`${nombreCaptura(c.titulo)} ${c.titulo} ${c.id}`).includes(buscado)))
  const empezar = () => setCuantas(DE_UNA_VEZ)
  return (
    <Lamina
      titulo="Capturas"
      detalle="Las que ponen «sin guardar» se analizaron al vuelo: quedan sus alertas, no sus eventos."
      accion={<span className="cifra shrink-0 text-sm text-texto-suave">{vistas.length === capturas.length ? miles(capturas.length) : `${vistas.length} de ${capturas.length}`}</span>}
    >
      <div className="mb-3 flex flex-wrap gap-2">
        <Buscador
          etiqueta="Buscar una captura"
          placeholder="Mimikatz, COMISET, SDWIN…"
          valor={texto}
          alEscribir={(t) => {
            setTexto(t)
            empezar()
          }}
          className="min-w-48 flex-1 sm:max-w-80"
        />
        <Desplegable
          etiqueta="Qué capturas"
          valor={grupo}
          opciones={[[TODAS, 'Todas'], ...(Object.keys(GRUPOS_CAPTURA) as GrupoCaptura[]).map((g) => [g, GRUPOS_CAPTURA[g].nombre] as const)]}
          alElegir={(g) => {
            setGrupo(g as GrupoCaptura | typeof TODAS)
            empezar()
          }}
        />
      </div>
      {vistas.length === 0 ? (
        <p className="py-8 text-center text-texto-suave">Ninguna captura coincide.</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-texto-suave">
              <th scope="col" className="pb-2 text-left font-medium">
                Captura
              </th>
              <th scope="col" className="pb-2 pl-4 text-left font-medium max-lg:hidden">
                Qué se sabe
              </th>
              <th scope="col" className="pb-2 pl-4 text-right font-medium max-sm:hidden">
                Eventos
              </th>
              <th scope="col" className="pb-2 pl-4 text-right font-medium max-md:hidden">
                Equipos
              </th>
              <th scope="col" className="pb-2 pl-4 text-right font-medium">
                Alertas
              </th>
              <th scope="col" className="pb-2 pl-4 text-right font-medium">
                Incidentes
              </th>
            </tr>
          </thead>
          <tbody>
            {vistas.slice(0, cuantas).map((c) => (
              <tr key={c.id} className="align-top">
                <th scope="row" className="py-1.5 text-left font-normal [overflow-wrap:anywhere]" title={c.id}>
                  {nombreCaptura(c.titulo)}
                </th>
                <td className="py-1.5 pl-4 text-texto-suave max-lg:hidden">{VERDAD[c.verdad] ?? c.verdad}</td>
                <td className={cn('cifra py-1.5 pl-4 text-right whitespace-nowrap max-sm:hidden', !c.eventos && 'text-texto-suave')}>{c.eventos ? miles(c.eventos) : 'sin guardar'}</td>
                <td className="cifra py-1.5 pl-4 text-right text-texto-suave max-md:hidden">{c.equipos || ''}</td>
                <td className="cifra py-1.5 pl-4 text-right">
                  {c.alertas ? (
                    <Link to={`/alertas?caso=${casoDeCaptura(c.id) ?? encodeURIComponent(c.id)}`} className={ENLACE}>
                      {miles(c.alertas)}
                    </Link>
                  ) : (
                    0
                  )}
                </td>
                <td className="cifra py-1.5 pl-4 text-right">{c.incidentes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {vistas.length > cuantas && (
        <Boton tamano="menor" className="mt-3" onClick={() => setCuantas((n) => n + 24)}>
          Ver más
        </Boton>
      )}
    </Lamina>
  )
}
