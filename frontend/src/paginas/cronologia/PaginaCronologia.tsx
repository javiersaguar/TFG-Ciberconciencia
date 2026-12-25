/**
 * ¿En qué orden pasó? Todas las alertas de un ataque real en el tiempo, por equipo, con sus incidentes y los saltos de
 * un equipo a otro. Se amplía un tramo arrastrando sobre el gráfico, moviendo la ventana de abajo o eligiendo un
 * incidente; la lista y el resumen siguen al tramo.
 */
import { ChevronLeft, ChevronRight, SearchX, ZoomIn, ZoomOut } from 'lucide-react'
import { useMemo, useState } from 'react'

import { useActividad } from '@/api/actividad'
import { Aviso, Fallo } from '@/componentes/Aviso'
import { Boton } from '@/componentes/Boton'
import { Buscador } from '@/componentes/Buscador'
import { Huecos } from '@/componentes/Cargando'
import { RELLENO_NIVEL } from '@/componentes/clases'
import { Desplegable } from '@/componentes/Desplegable'
import { Nivel } from '@/componentes/Nivel'
import { SelectorCaso } from '@/componentes/shell/SelectorCaso'
import type { Actividad, AlertaSuelta } from '@/dominio/actividad'
import { TACTICA_ES } from '@/dominio/cobertura'
import type { Escenario } from '@/dominio/escenario'
import { NIVELES, NOMBRE_NIVEL, type NivelRegla } from '@/dominio/incidente'
import { tituloIncidente } from '@/dominio/patrones'
import { hora, miles, sinTildes } from '@/dominio/texto'
import { CASOS } from '@/estado/caso'
import { leerMomento } from '@/estado/momento'
import { useCaso, useParametros } from '@/estado/useCaso'
import { useEscenario } from '@/estado/useEscenario'
import { cn } from '@/lib/utils'

import { Carriles } from './Carriles'
import { Contexto } from './Contexto'
import { DetalleConexion, DetalleIncidente, DetalleRacha, ResumenTramo } from './Lateral'
import { acercar, alrededorDe, dentro, escribirRango, leerConexion, leerRango, mismoRango, mover, ordenDeEquipos, rachas, type Rango } from './linea'

const ADMITIDOS = ['dia2', 'dia1'] as const
const PAGINA = 60

export default function PaginaCronologia() {
  const caso = useCaso(ADMITIDOS)
  const [, cambiar] = useParametros()
  const { escenario, error, refetch } = useEscenario(caso)
  const actividad = useActividad(CASOS[caso].escenario)
  const fallo = error ?? actividad.error
  return (
    <>
      <SelectorCaso
        opciones={ADMITIDOS.map((id) => CASOS[id])}
        valor={caso}
        alElegir={(id) => cambiar({ caso: id, sel: undefined, incidente: undefined, desde: undefined, hasta: undefined, equipo: undefined, t: undefined })}
      />
      {fallo ? (
        <Fallo error={fallo} reintentar={() => void (error ? refetch() : actividad.refetch())} />
      ) : !escenario || !actividad.data ? (
        <>
          <Huecos alturas={[36]} className="max-w-3xl" />
          <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <Huecos alturas={[430, 260]} />
            <Huecos alturas={[420]} className="max-lg:hidden" />
          </div>
        </>
      ) : (
        <Linea key={caso} e={escenario} actividad={actividad.data} />
      )}
    </>
  )
}

function Linea({ e, actividad }: { e: Escenario; actividad: Actividad }) {
  const [params, cambiar] = useParametros()
  const total: Rango = useMemo(() => ({ desde: e.inicio, hasta: e.fin }), [e])
  const orden = useMemo(() => ordenDeEquipos(e), [e])
  const [niveles, setNiveles] = useState<readonly NivelRegla[]>(NIVELES)
  const [hasta, setHasta] = useState(PAGINA)

  /* Qué se ve: el tramo de la URL o, si se llega desde un incidente, el suyo. Mientras se arrastra, el de la mano. */
  const incidente = e.incidentes.find((i) => i.id === params.get('incidente'))
  const guardado = useMemo(() => leerRango(params, total) ?? (incidente ? alrededorDe(incidente, total) : total), [params, total, incidente])
  const [enMano, setEnMano] = useState<Rango>()
  const rango = enMano ?? guardado
  const entero = mismoRango(rango, total)
  const fijar = (r: Rango) => {
    setEnMano(undefined)
    setHasta(PAGINA)
    // Con un incidente elegido, «entero» también se escribe: sin tramo en la URL se vería el del incidente.
    cambiar(mismoRango(r, total) && !incidente ? { desde: undefined, hasta: undefined } : escribirRango(r))
  }

  /* Filtros. */
  const texto = params.get('buscar') ?? ''
  const pedidos = params.get('equipo')?.split(',') ?? []
  const elegidos = orden.filter((x) => pedidos.includes(x))
  const equipos = elegidos.length ? elegidos : orden
  const alternarEquipo = (equipo: string) => {
    const nuevos = equipos.includes(equipo) ? equipos.filter((x) => x !== equipo) : orden.filter((x) => equipos.includes(x) || x === equipo)
    cambiar({ equipo: nuevos.length === 0 || nuevos.length === orden.length ? undefined : nuevos.join(',') })
  }
  const visibles = useMemo(() => {
    const palabras = sinTildes(texto).split(/\s+/).filter(Boolean)
    return actividad.alertas.filter((a) => niveles.includes(a.nivel) && (palabras.length === 0 || palabras.every((p) => donde(a).includes(p))))
  }, [actividad, niveles, texto])
  const enTramo = visibles.filter((a) => a.en >= rango.desde && a.en <= rango.hasta && equipos.includes(a.equipo))
  const filas = rachas(enTramo)

  /* Lo elegido. */
  const sel = params.get('sel')
  const elegida = actividad.alertas.find((a) => a.id === sel)
  const racha = elegida && (filas.find((r) => r.alertas.includes(elegida)) ?? { primera: elegida, alertas: [elegida] })
  const conexion = actividad.conexiones[leerConexion(sel) ?? -1]
  const elegir = (a: AlertaSuelta) => cambiar({ sel: a.id })
  const soltar = () => cambiar({ sel: undefined })
  const verIncidente = (id: string) => cambiar({ incidente: id, sel: undefined, ...escribirRango(rango) })
  const nivelesPresentes = NIVELES.filter((n) => actividad.alertas.some((a) => a.nivel === n))

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <Buscador etiqueta="Buscar en la cronología" placeholder="Regla, programa, cuenta o táctica" valor={texto} alEscribir={(t) => cambiar({ buscar: t })} className="w-full sm:w-72" />
        <Desplegable
          etiqueta="Ir a un incidente"
          valor={incidente && !entero ? incidente.id : 'todo'}
          alElegir={(id) => cambiar({ incidente: id === 'todo' ? undefined : id, desde: undefined, hasta: undefined, sel: undefined })}
          opciones={[['todo', 'Todo el ataque'], ...e.incidentes.toSorted((a, b) => a.desde - b.desde).map((i) => [i.id, tituloIncidente({ patron: i.patron, equipos: i.equipos.map((x) => x.nombre) })] as const)]}
          className="max-w-80 truncate"
        />
        <div className="flex items-center gap-1 sm:ml-auto">
          <p role="status" className="cifra mr-2 text-sm text-texto-suave">
            {hora(rango.desde)} a {hora(rango.hasta)}
          </p>
          <Boton tono="neutro" tamano="icono" aria-label="Tramo anterior" title="Tramo anterior" disabled={rango.desde <= total.desde} onClick={() => fijar(mover(rango, -0.8, total))}>
            <ChevronLeft aria-hidden />
          </Boton>
          <Boton tono="neutro" tamano="icono" aria-label="Acercar" title="Acercar" onClick={() => fijar(acercar(rango, 0.5, total))}>
            <ZoomIn aria-hidden />
          </Boton>
          <Boton tono="neutro" tamano="icono" aria-label="Alejar" title="Alejar" disabled={entero} onClick={() => fijar(acercar(rango, 2, total))}>
            <ZoomOut aria-hidden />
          </Boton>
          <Boton tono="neutro" tamano="icono" aria-label="Tramo siguiente" title="Tramo siguiente" disabled={rango.hasta >= total.hasta} onClick={() => fijar(mover(rango, 0.8, total))}>
            <ChevronRight aria-hidden />
          </Boton>
        </div>
      </div>

      <div className="mt-5 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_21rem] 2xl:grid-cols-[minmax(0,1fr)_25rem]">
        <div className="min-w-0">
          <section aria-label="Carriles por equipo" className="rounded-2xl border border-borde bg-superficie p-4 shadow-tarjeta">
            <Carriles
              escenario={e}
              alertas={visibles}
              conexiones={actividad.conexiones}
              rango={rango}
              total={total}
              equipos={equipos}
              momento={params.has('t') ? leerMomento(params.get('t'), e) : undefined}
              elegida={elegida}
              conexionElegida={conexion}
              incidenteElegido={sel ? undefined : incidente?.id}
              suave={!enMano}
              alCambiarTramo={fijar}
              alElegirAlerta={elegir}
              alElegirConexion={(c) => cambiar({ sel: `con-${actividad.conexiones.indexOf(c)}` })}
              alElegirIncidente={verIncidente}
              alAlternarEquipo={alternarEquipo}
            />
            <div className="mt-2 sm:pl-[116px]">
              <Contexto alertas={visibles} rango={rango} total={total} alMover={setEnMano} alFijar={() => enMano && fijar(dentro(enMano, total))} />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-1 gap-y-1 text-sm sm:pl-[108px]">
              {nivelesPresentes.map((n) => {
                const activo = niveles.includes(n)
                return (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={activo}
                    title={activo ? 'Ocultar' : 'Mostrar'}
                    onClick={() => setNiveles(activo ? niveles.filter((x) => x !== n) : NIVELES.filter((x) => x === n || niveles.includes(x)))}
                    className={cn('flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 transition-colors duration-150 hover:bg-superficie-alterna', !activo && 'text-texto-suave line-through')}
                  >
                    <svg width="6" height="13" aria-hidden className={cn(!activo && 'opacity-35')}>
                      <rect width="5" height="13" rx="1.5" className={RELLENO_NIVEL[n]} />
                    </svg>
                    {NOMBRE_NIVEL[n]}
                  </button>
                )
              })}
              <span className="ml-1 flex items-center gap-1.5 px-1 text-texto-suave">
                <svg width="8" height="15" aria-hidden className="fill-acento stroke-acento">
                  <line x1="4" x2="4" y1="0" y2="10" strokeWidth="1.6" />
                  <path d="M0.5 9h7L4 15z" stroke="none" />
                </svg>
                Salto a otro equipo
              </span>
            </div>
          </section>

          {filas.length === 0 ? (
            <Aviso icono={SearchX} titulo="Nada en este tramo">
              <Boton
                onClick={() => {
                  setNiveles(NIVELES)
                  cambiar({ buscar: undefined, equipo: undefined, desde: undefined, hasta: undefined, incidente: undefined })
                }}
              >
                Verlo todo
              </Boton>
            </Aviso>
          ) : (
            <section aria-label="Alertas del tramo" className="mt-6">
              <table className="w-full border-collapse text-left">
                <thead className="text-sm text-texto-suave">
                  <tr>
                    <th scope="col" className="py-2 pr-3 pl-3 font-medium">Hora</th>
                    <th scope="col" className="px-3 py-2 font-medium max-sm:hidden">Equipo</th>
                    <th scope="col" className="px-3 py-2 font-medium">Regla</th>
                    <th scope="col" className="px-3 py-2 font-medium max-md:hidden">Nivel</th>
                    <th scope="col" className="py-2 pr-3 pl-3 text-right font-medium max-sm:hidden">Veces</th>
                  </tr>
                </thead>
                <tbody>
                  {filas.slice(0, hasta).map((r) => {
                    const { primera: a } = r
                    const abierta = racha !== undefined && r === racha
                    return (
                      <tr key={a.id} onClick={() => elegir(a)} className={cn('cursor-pointer align-top transition-colors duration-150', abierta ? 'bg-acento-suave' : 'hover:bg-superficie')}>
                        <td className="cifra rounded-l-lg py-1.5 pr-3 pl-3 text-texto-suave">{hora(a.en)}</td>
                        <td className="px-3 py-1.5 max-sm:hidden">{a.equipo}</td>
                        <td className="px-3 py-1.5">
                          <button type="button" aria-current={abierta || undefined} className="cursor-pointer text-left break-words">
                            {a.regla}
                          </button>
                          <span className="block text-sm text-texto-suave sm:hidden">{a.equipo}</span>
                        </td>
                        <td className="px-3 py-1.5 max-md:hidden">
                          <Nivel nivel={a.nivel} />
                        </td>
                        <td className="cifra rounded-r-lg py-1.5 pr-3 pl-3 text-right text-texto-suave max-sm:hidden">{r.alertas.length > 1 && miles(r.alertas.length)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              {filas.length > hasta && (
                <Boton className="mx-auto mt-4 flex" onClick={() => setHasta(hasta + PAGINA)}>
                  Ver más ({miles(filas.length - hasta)})
                </Boton>
              )}
            </section>
          )}
        </div>

        <aside
          aria-label="Detalle"
          // En una columna, lo elegido va arriba para verlo sin buscarlo; el resumen, debajo del gráfico.
          className={cn('min-w-0 lg:sticky lg:top-[4.5rem] lg:max-h-[calc(100dvh-5.5rem)] lg:overflow-y-auto lg:rounded-2xl', (elegida ?? conexion ?? incidente) && 'max-lg:order-first')}
        >
          {elegida && racha ? (
            <DetalleRacha key={racha.primera.id} e={e} racha={racha} elegida={elegida} alElegir={elegir} alSoltar={soltar} />
          ) : conexion ? (
            <DetalleConexion key={sel} e={e} conexion={conexion} iguales={actividad.conexiones.filter((c) => c.origen === conexion.origen && c.destino === conexion.destino)} alSoltar={soltar} />
          ) : incidente ? (
            <DetalleIncidente
              key={incidente.id}
              e={e}
              incidente={incidente}
              alertas={actividad.alertas.filter((a) => a.incidentes.includes(incidente.id)).length}
              alAcercar={() => fijar(alrededorDe(incidente, total))}
              alSoltar={() => cambiar({ incidente: undefined, ...(entero ? { desde: undefined, hasta: undefined } : escribirRango(rango)) })}
            />
          ) : (
            <ResumenTramo e={e} rango={rango} alertas={enTramo} alElegirIncidente={verIncidente} alBuscar={(regla) => cambiar({ buscar: regla })} />
          )}
        </aside>
      </div>
    </>
  )
}

/** Dónde se busca: la regla, quién, con qué y su técnica. */
const donde = (a: AlertaSuelta) => sinTildes([a.regla, a.equipo, a.proceso, a.usuario, ...a.tecnicas, ...a.tacticas.map((t) => TACTICA_ES[t])].join(' '))
