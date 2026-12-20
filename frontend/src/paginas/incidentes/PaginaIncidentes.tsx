/**
 * Incidentes por prioridad (F8; Pilar C, `scoring/model.md`), en maestro-detalle.
 *
 * Dos listas, una por cobertura, porque la puntuación solo se compara entre incidentes con los mismos datos. Al elegir
 * uno se ve cuánto suma cada factor, con qué evidencia y de dónde sale, qué factores no tienen dato y las rutas de ataque.
 */
import { ArrowRight, Search } from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import { Link, useSearchParams } from 'react-router'

import { useCapturas } from '@/api/alertas'
import type { OrigenDatos } from '@/api/copia'
import { useIncidentes } from '@/api/incidentes'
import { PATRONES, useDesglose, useIncidentesPriorizados, type Desglose, type IncidentePriorizado, type OrigenFactor, type Patron } from '@/api/prioridad'
import { ChipSeveridad } from '@/componentes/datos/Chips'
import { tramo } from '@/componentes/datos/fechas'
import { formatearDecimal, formatearEntero, formatearPorcentaje, pluralizar } from '@/componentes/datos/formato'
import { Fuente } from '@/componentes/datos/Fuente'
import { useEstadoSesion } from '@/componentes/datos/useEstadoSesion'
import { EncabezadoPagina, EstadoError } from '@/componentes/shell'
import { Skeleton } from '@/componentes/ui/skeleton'
import { BotonPreguntar } from '@/copiloto/BotonPreguntar'
import { cn } from '@/lib/utils'

import { RutaAtaque } from './RutaAtaque'
import { equiposDe, esFiltros, filtrar, FILTROS_INICIALES, idDeOctubre, leerIncidente, porCobertura, SIN_EQUIVALENTE } from './vista'

const PATRON: Record<Patron, { texto: string; clase: string }> = {
  P1: { texto: 'P1 · credenciales', clase: 'bg-fam-violeta-fondo text-fam-violeta-texto' },
  P2: { texto: 'P2 · lateral', clase: 'bg-fam-coral-fondo text-fam-coral-texto' },
  P3: { texto: 'P3 · privilegios', clase: 'bg-fam-cian-fondo text-fam-cian-texto' },
}

const FACTOR: Record<string, string> = {
  confidence: 'Confianza de la detección',
  tactic_progress: 'Avance táctico',
  asset_criticality: 'Criticidad del activo',
  path_proximity: 'Cercanía al activo crítico',
  exploitability: 'Explotabilidad',
  cti_match: 'Inteligencia de amenazas',
  anomaly: 'Anomalía',
}
const nombreFactor = (n: string) => FACTOR[n] ?? n

const ORIGEN: Record<OrigenFactor, { texto: string; clase: string }> = {
  observado: { texto: 'observado', clase: 'bg-ok/12 text-ok' },
  derivado: { texto: 'derivado', clase: 'bg-fam-azul-fondo text-fam-azul-texto' },
  sintetico: { texto: 'sintético', clase: 'bg-aviso/10 text-aviso' },
}

/** Tres decimales. Con `toFixed`, 0,8955 se quedaría en 0,895. */
const puntos = (v: number) => v.toLocaleString('es-ES', { minimumFractionDigits: 3, maximumFractionDigits: 3 })

function Factores({ desglose }: { desglose: Desglose }) {
  return (
    <>
      <section aria-label="Por qué tiene esa prioridad" className="space-y-2 text-xs">
        <h3 className="text-[11.5px] font-semibold text-texto">Por qué tiene esa prioridad</h3>
        <ul className="space-y-2">
          {desglose.factores.map((f) => (
            <li key={f.nombre} className="rounded-lg border border-borde p-2">
              <span className="flex items-center gap-1.5">
                <span className="min-w-0 flex-1 font-medium text-texto">{nombreFactor(f.nombre)}</span>
                <span className={cn('rounded-full px-1.5 py-px text-[10.5px] font-semibold', ORIGEN[f.origen].clase)}>{ORIGEN[f.origen].texto}</span>
                <span className="font-semibold text-texto tabular-nums">+{puntos(f.aporta)}</span>
              </span>
              {/* La barra repite el valor, que va escrito debajo. */}
              <span className="my-1.5 block h-1.5 rounded-full bg-superficie-hundida" aria-hidden>
                <span className="block h-full rounded-full bg-acento" style={{ width: `${f.valor * 100}%` }} />
              </span>
              <span className="block break-words text-texto-suave">
                {f.evidencia} <span className="whitespace-nowrap tabular-nums">({formatearDecimal(f.valor, 2)} × {formatearDecimal(f.peso, 2)})</span>
              </span>
            </li>
          ))}
        </ul>
      </section>
      {desglose.sinDato.length > 0 && (
        <section aria-label="Sin dato" className="space-y-1 text-xs">
          <h3 className="text-[11.5px] font-semibold text-texto">Sin dato: no cuentan</h3>
          <ul className="space-y-1 text-texto-suave">
            {desglose.sinDato.map((f) => <li key={f.nombre}><span className="text-texto">{nombreFactor(f.nombre)}</span>: {f.motivo}.</li>)}
          </ul>
        </section>
      )}
      <details className="text-xs">
        <summary className="cursor-pointer font-medium text-acento">Resumen en texto</summary>
        <p className="mt-1.5 break-words text-texto-suave">{desglose.resumen}</p>
      </details>
    </>
  )
}

const ENLACE = 'inline-flex items-center gap-1 font-medium text-acento hover:underline'

function Detalle({ incidente, todos, deSuGrupo, titulo, origen, volverAElegirFuente }: { incidente: IncidentePriorizado | undefined; todos: readonly IncidentePriorizado[]; deSuGrupo: number; titulo: string; origen: OrigenDatos; volverAElegirFuente: () => Promise<unknown> }) {
  const consulta = useDesglose(origen, incidente?.id)
  const octubre = useIncidentes()
  if (!incidente) {
    return <p className="rounded-2xl border border-dashed border-borde-discontinuo p-4 text-xs text-texto-suave">Elige un incidente para ver por qué tiene esa prioridad.</p>
  }
  const i = incidente
  const t = tramo(i.desde, i.hasta)
  const viejo = octubre.data?.find((x) => x.id === idDeOctubre(i.id))
  return (
    <section aria-label="Detalle del incidente" className="space-y-3 rounded-2xl border border-borde bg-superficie p-4">
      <header className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', PATRON[i.patron].clase)}>{PATRON[i.patron].texto}</span>
          <ChipSeveridad severidad={i.severidad} />
        </div>
        <h2 className="text-base break-words">{equiposDe(i)}</h2>
        <p className="text-[11.5px] break-words text-texto-suave">{titulo} · <span className="whitespace-nowrap">cobertura {formatearPorcentaje(i.cobertura * 100, 0)}</span></p>
      </header>
      <dl className="grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-lg bg-superficie-alterna p-2">
          <dt className="text-texto-suave">Puntuación</dt>
          <dd className="text-lg font-semibold text-texto tabular-nums">{puntos(i.puntuacion)}</dd>
        </div>
        <div className="rounded-lg bg-superficie-alterna p-2">
          <dt className="text-texto-suave">Puesto</dt>
          <dd className="text-lg font-semibold text-texto tabular-nums">{i.puesto} <span className="text-xs font-normal text-texto-suave">de {deSuGrupo}</span></dd>
        </div>
        <div className="col-span-2 rounded-lg bg-superficie-alterna p-2">
          <dt className="text-texto-suave">Cuándo (UTC, {t.dia})</dt>
          <dd className="font-mono text-texto tabular-nums">{t.horas}</dd>
        </div>
      </dl>
      {consulta.isError ? (
        <EstadoError error={consulta.error} alReintentar={() => void volverAElegirFuente().then(() => consulta.refetch())} reintentando={consulta.isFetching} />
      ) : !consulta.data ? (
        <div role="status" aria-label="Cargando el desglose"><Skeleton className="h-48 rounded-lg" /></div>
      ) : (
        <Factores desglose={consulta.data} />
      )}
      <RutaAtaque key={i.id} incidente={i} origen={origen} todos={todos} />
      {i.tecnicas.length > 0 && (
        <ul className="flex flex-wrap gap-1" aria-label="Técnicas ATT&CK">{i.tecnicas.map((x) => <li key={x} className="rounded-md bg-superficie-alterna px-1.5 py-0.5 font-mono text-[11px] text-texto">{x}</li>)}</ul>
      )}
      <nav aria-label="Ir a" className="flex flex-wrap gap-x-3 gap-y-1 border-t border-borde pt-2 text-xs">
        <Link to={`/alertas?captura=${encodeURIComponent(i.captura)}&incidente=${encodeURIComponent(i.id)}`} className={ENLACE}>Sus alertas <ArrowRight className="size-3" aria-hidden /></Link>
        {viejo && (
          <>
            <span className="w-full text-texto-suave">En las pantallas con la detección de octubre:</span>
            {viejo.nodoGrafo && <Link to={`/ataque?sel=${encodeURIComponent(viejo.nodoGrafo)}`} className={ENLACE}>Grafo de ataque <ArrowRight className="size-3" aria-hidden /></Link>}
            {viejo.eventoCronologia && <Link to={`/cronologia?sel=${encodeURIComponent(viejo.eventoCronologia)}`} className={ENLACE}>Línea temporal <ArrowRight className="size-3" aria-hidden /></Link>}
            <Link to={`/respuesta?caso=${encodeURIComponent(viejo.id)}`} className={ENLACE}>Asistente de respuesta <ArrowRight className="size-3" aria-hidden /></Link>
            {viejo.nodoGrafo && <BotonPreguntar pregunta="Explícame esta campaña" seleccion={{ tipo: 'incidente', id: viejo.id, etiqueta: `${viejo.patron} · ${viejo.hosts.join(' → ')}` }} />}
          </>
        )}
      </nav>
    </section>
  )
}

export default function PaginaIncidentes() {
  const consulta = useIncidentesPriorizados()
  const capturas = useCapturas()
  const [parametros, setParametros] = useSearchParams()
  const [filtros, setFiltros] = useEstadoSesion('incidentes:filtros', FILTROS_INICIALES, esFiltros)
  const titulos = useMemo(() => new Map(capturas.data?.capturas.map((c) => [c.id, c.titulo])), [capturas.data])
  const tituloDe = (id: string) => titulos.get(id) ?? id

  const todos = consulta.data?.incidentes ?? []
  const visibles = filtrar(todos, filtros, tituloDe)
  const grupos = porCobertura(todos, visibles)
  const id = parametros.get('id')
  const elegido = leerIncidente(id, todos)
  const elegir = (nuevo: string) => setParametros((p) => { const n = new URLSearchParams(p); n.set('id', nuevo); return n }, { replace: true })
  const panel = useRef<HTMLElement>(null)
  const anterior = useRef(elegido?.id)
  useEffect(() => {
    if (anterior.current === elegido?.id) return
    const habia = anterior.current !== undefined
    anterior.current = elegido?.id
    if (!panel.current) return
    panel.current.scrollTop = 0
    // Al seguir un enlace de las rutas, el propio enlace desaparece: el foco pasa al panel en vez de perderse.
    if (habia && document.activeElement === document.body) panel.current.focus({ preventScroll: true })
  }, [elegido?.id])
  const alternar = (p: Patron) => setFiltros((f) => ({ ...f, patrones: f.patrones.includes(p) ? f.patrones.filter((x) => x !== p) : [...f.patrones, p] }))

  return (
    <>
      <EncabezadoPagina
        titulo="Incidentes"
        descripcion="Cada campaña detectada es un incidente. Primero, los de mayor prioridad."
        acciones={consulta.data && <Fuente datos={consulta.data} alReintentar={() => void consulta.refetch()} reintentando={consulta.isFetching} />}
        comoLeer={
          <>
            <p>La puntuación suma cinco factores con el mismo peso. Si falta un dato, ese factor no cuenta y su peso se reparte entre los demás. La cobertura dice qué parte del peso tenía dato, y solo se comparan incidentes con la misma: por eso hay dos listas. Otros dos factores, la inteligencia de amenazas y la anomalía, no tienen dato en ninguno y quedan fuera.</p>
            <p>La criticidad del activo y la explotabilidad son sintéticas: salen de un inventario creado para el proyecto, no de la telemetría.</p>
            <p>No está demostrado que este orden sea mejor que el de la severidad. En la revisión manual del 20-12-2026, 16 de los 69 incidentes son falsos, casi siempre un ataque real con el patrón equivocado. La lista no los marca, porque un analista no lo sabría de antemano.</p>
            <p>Los diez incidentes con cobertura completa son dos ataques, los dos días de APT29. Los empates comparten puesto.</p>
            <p>Las rutas de ataque salen del grafo y solo las tienen esos diez incidentes. Un paso está confirmado si una detección lo respalda; si no, es solo posible. Las que usan datos sintéticos dependen de una vulnerabilidad asignada a un equipo para el proyecto, que no sale de la telemetría.</p>
            <p>Situación, la página del grafo, la línea temporal, el asistente, el buscador y el Copiloto siguen con las 12 campañas de la detección de octubre.</p>
          </>
        }
      />
      {consulta.isError ? (
        <EstadoError error={consulta.error} alReintentar={() => void consulta.refetch()} reintentando={consulta.isFetching} />
      ) : !consulta.data ? (
        <div role="status" aria-label="Cargando los incidentes"><Skeleton className="h-96 rounded-2xl" /></div>
      ) : (
        <>
          {id === SIN_EQUIVALENTE && (
            <p role="note" className="mb-3 rounded-lg border border-borde bg-superficie px-3 py-2 text-xs text-texto">
              Esa campaña, la segunda de SCRANTON, es de la detección de octubre y la actual ya no la da.{' '}
              <Link to={`/ataque?sel=camp-${SIN_EQUIVALENTE}`} className={ENLACE}>Verla en el grafo de ataque <ArrowRight className="size-3" aria-hidden /></Link>
            </p>
          )}
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_21rem] 2xl:grid-cols-[minmax(0,1fr)_25rem]">
            <section aria-label="Lista de incidentes" className="min-w-0 rounded-2xl border border-borde bg-superficie p-3">
              <div role="search" className="mb-3 flex flex-wrap items-center gap-3">
                <label className="relative flex min-w-48 flex-1 items-center">
                  <span className="sr-only">Buscar incidentes</span>
                  <Search className="pointer-events-none absolute left-2 size-3.5 text-texto-suave" aria-hidden />
                  <input
                    type="search"
                    value={filtros.texto}
                    maxLength={80}
                    onChange={(e) => setFiltros((f) => ({ ...f, texto: e.target.value }))}
                    placeholder="Equipo, captura, técnica…"
                    className="w-full rounded-lg border border-borde bg-superficie py-1.5 pr-2 pl-7 text-xs text-texto placeholder:text-texto-suave"
                  />
                </label>
                <span role="group" aria-label="Patrón" className="flex gap-1">
                  {PATRONES.map((p) => (
                    <button key={p} type="button" aria-pressed={filtros.patrones.includes(p)} onClick={() => alternar(p)} className={cn('rounded-full border px-2 py-0.5 text-[11.5px] font-medium', filtros.patrones.includes(p) ? 'border-acento bg-acento text-sobre-intenso' : 'border-dashed border-borde-discontinuo text-texto-suave line-through')}>
                      {PATRON[p].texto}
                    </button>
                  ))}
                </span>
                <p role="status" className="text-xs text-texto-suave tabular-nums">{visibles.length} de {todos.length}</p>
              </div>
              <div data-contenedor-tabla className="overflow-x-auto rounded-lg border border-borde/70">
                <table className="w-full border-collapse text-xs">
                  <thead className="bg-superficie-alterna text-left text-texto-suave">
                    <tr>
                      <th scope="col" aria-sort="ascending" className="px-2 py-2 text-right font-semibold">Puesto</th>
                      <th scope="col" className="px-2 py-2 font-semibold">Equipos y captura</th>
                      <th scope="col" className="px-2 py-2 text-right font-semibold">Puntuación</th>
                      <th scope="col" className="px-2 py-2 font-semibold">Severidad</th>
                      <th scope="col" className="px-2 py-2 text-right font-semibold">Evidencias</th>
                      <th scope="col" className="px-2 py-2 font-semibold">Cuándo (UTC)</th>
                    </tr>
                  </thead>
                  {visibles.length === 0 && <tbody><tr><td colSpan={6} className="px-2.5 py-6 text-center text-texto-suave">Ningún incidente con estos filtros.</td></tr></tbody>}
                  {grupos.filter((g) => g.incidentes.length > 0).map((g) => (
                    <tbody key={g.cobertura}>
                      <tr className="border-t border-borde bg-superficie-hundida/60">
                        <th scope="rowgroup" colSpan={6} className="px-2.5 py-1.5 text-left text-[11px] font-semibold text-texto">
                          Cobertura {formatearPorcentaje(g.cobertura * 100, 0)} · {g.incidentes.length < g.total && `${g.incidentes.length} de `}{pluralizar(g.total, 'incidente')}
                          <span className="font-normal text-texto-suave">{g.cobertura === 1 ? ' con los cinco factores' : ' con parte de los factores, en su propio orden'}</span>
                        </th>
                      </tr>
                      {g.incidentes.map((i) => {
                        const t = tramo(i.desde, i.hasta)
                        return (
                          <tr key={i.id} aria-selected={i.id === elegido?.id} className={cn('border-t border-borde/60', i.id === elegido?.id ? 'bg-acento-suave/60' : 'hover:bg-superficie-alterna/60')}>
                            <td className="px-2 py-1.5 text-right font-semibold text-texto tabular-nums">{i.puesto}</td>
                            <td className="px-2 py-1.5">
                              <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                <span title={PATRON[i.patron].texto} className={cn('rounded-full px-1.5 py-px text-[10.5px] font-semibold', PATRON[i.patron].clase)}>{i.patron}</span>
                                <button type="button" onClick={() => elegir(i.id)} aria-label={`Ver el incidente ${i.patron} de ${equiposDe(i)}, puesto ${i.puesto}`} className="text-left font-medium text-texto hover:text-acento hover:underline">{equiposDe(i)}</button>
                              </span>
                              <span className="line-clamp-1 text-[11px] wrap-anywhere text-texto-suave" title={tituloDe(i.captura)}>{tituloDe(i.captura)}</span>
                            </td>
                            <td className="px-2 py-1.5 text-right text-texto tabular-nums">{puntos(i.puntuacion)}</td>
                            <td className="px-2 py-1.5 whitespace-nowrap"><ChipSeveridad severidad={i.severidad} corto /></td>
                            <td className="px-2 py-1.5 text-right text-texto tabular-nums">{formatearEntero(i.evidencias)}</td>
                            <td className="px-2 py-1.5 font-mono text-[11px] whitespace-nowrap text-texto tabular-nums">
                              <span className="block text-[10.5px] text-texto-suave">{t.dia}</span>
                              {t.horas}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  ))}
                </table>
              </div>
            </section>
            {/* El detalle es más alto que la pantalla: se desplaza solo, sin tener que bajar toda la lista. */}
            <aside ref={panel} aria-label="Incidente elegido" tabIndex={0} className="rounded-2xl lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto">
              <Detalle incidente={elegido} todos={todos} deSuGrupo={grupos.find((g) => g.cobertura === elegido?.cobertura)?.total ?? 0} titulo={elegido ? tituloDe(elegido.captura) : ''} origen={consulta.data.origen} volverAElegirFuente={consulta.refetch} />
            </aside>
          </div>
        </>
      )}
    </>
  )
}
