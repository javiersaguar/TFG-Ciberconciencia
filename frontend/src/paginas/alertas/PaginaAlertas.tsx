/**
 * Lista de alertas (F8, paso 5d de `scoring/mejoras.md`): qué mirar primero.
 *
 * Una fila junta las alertas de la misma regla en el mismo equipo. Se abre por captura y por variedad, con la severidad
 * como segundo orden y como filtro: la variedad dice qué equipo y qué momento mirar, y entre las filas de un mismo
 * equipo casi empata. Al elegir una fila se ve por qué está en su puesto.
 */
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'

import { esNivel, FILAS_POR_PAGINA, NIVELES, useAlertas, useCapturas, type FilaAlertas, type OrdenAlertas } from '@/api/alertas'
import { useIncidentesPriorizados } from '@/api/prioridad'
import type { NivelRegla } from '@/api/tipos'
import { ChipNivel } from '@/componentes/datos/Chips'
import { horaUtc, tramo } from '@/componentes/datos/fechas'
import { formatearDecimal, formatearEntero, pluralizar } from '@/componentes/datos/formato'
import { Fuente } from '@/componentes/datos/Fuente'
import { useEstadoSesion } from '@/componentes/datos/useEstadoSesion'
import { EncabezadoPagina, EstadoError } from '@/componentes/shell'
import { Skeleton } from '@/componentes/ui/skeleton'
import { cn } from '@/lib/utils'

import { casiEmpatan, elegirCaptura, esFiltros, FILTROS_INICIALES, leerIncidente, TODAS, type Filtros } from './vista'

const ORDENES: { id: OrdenAlertas; titulo: string }[] = [
  { id: 'variedad', titulo: 'Variedad' },
  { id: 'severidad', titulo: 'Severidad' },
]
const TEXTO_NIVEL: Record<NivelRegla, string> = { critical: 'Crítico', high: 'Alto', medium: 'Medio', low: 'Bajo', informational: 'Informativo' }
const SELECTOR = 'rounded-md border border-borde bg-superficie px-1.5 py-1 text-xs text-texto'
const BOTON_PAGINA = 'inline-flex items-center gap-1 rounded-md border border-borde bg-superficie px-2 py-1 text-texto enabled:hover:border-acento disabled:opacity-50'

/** Enlace a un incidente por su patrón y sus equipos; mientras no se sepan, por «Incidente». */
function EnlaceIncidente({ id }: { id: string }) {
  const i = useIncidentesPriorizados().data?.incidentes.find((x) => x.id === id)
  return <Link to={`/incidentes?id=${encodeURIComponent(id)}`} className="font-medium text-acento hover:underline">{i ? `${i.patron} · ${i.equipos.join(i.patron === 'P2' ? ' → ' : ', ')}` : 'Incidente'}</Link>
}

function Dato({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="rounded-lg bg-superficie-alterna p-2">
      <dt className="text-texto-suave">{titulo}</dt>
      <dd className="text-lg font-semibold text-texto tabular-nums">{children}</dd>
    </div>
  )
}

function Detalle({ fila, captura }: { fila: FilaAlertas | undefined; captura?: string }) {
  if (!fila) {
    return <p className="rounded-2xl border border-dashed border-borde-discontinuo p-4 text-xs text-texto-suave">Elige una fila para ver por qué está en ese puesto.</p>
  }
  const t = tramo(fila.desde, fila.hasta)
  const otras = fila.cercanasTotal
  return (
    <section aria-label="Detalle de la fila" className="space-y-3 rounded-2xl border border-borde bg-superficie p-4">
      <header className="space-y-1.5">
        <ChipNivel nivel={fila.nivel} />
        <h2 className="text-base break-words">{fila.regla}</h2>
        <p className="text-[11.5px] break-words text-texto-suave">
          <span className="font-mono text-texto">{fila.equipo}</span> · {captura ?? fila.captura}
        </p>
      </header>
      <dl className="grid grid-cols-2 gap-2 text-xs">
        <Dato titulo="Variedad">{formatearDecimal(fila.variedad, 1)}</Dato>
        <Dato titulo="Alertas agrupadas">{formatearEntero(fila.alertas)}</Dato>
        <div className="col-span-2 rounded-lg bg-superficie-alterna p-2">
          <dt className="text-texto-suave">Cuándo (UTC, {t.dia})</dt>
          <dd className="font-mono text-texto tabular-nums">{t.horas}</dd>
        </div>
      </dl>
      <section aria-label="Por qué está en este puesto" className="space-y-1.5 text-xs">
        <h3 className="text-[11.5px] font-semibold text-texto">Por qué está en este puesto</h3>
        {otras === 0 ? (
          <p className="text-texto-suave">Ninguna otra regla saltó en este equipo a menos de 30 minutos.</p>
        ) : (
          <>
            <p className="text-texto-suave">
              {otras === 1 ? 'Otra regla saltó' : `Otras ${formatearEntero(otras)} reglas saltaron`} en este equipo a menos de 30 minutos de las{' '}
              <span className="font-mono text-texto">{horaUtc(fila.pico)}</span>
              {otras > fila.cercanas.length ? '. Las más cercanas:' : ':'}
            </p>
            <ul className="space-y-1">
              {fila.cercanas.map((r) => (
                <li key={r} className="rounded-lg border border-borde px-2 py-1.5 break-words text-texto">{r}</li>
              ))}
            </ul>
          </>
        )}
      </section>
      {fila.tecnicas.length > 0 && (
        <ul className="flex flex-wrap gap-1" aria-label="Técnicas ATT&CK">
          {fila.tecnicas.map((x) => <li key={x} className="rounded-md bg-superficie-alterna px-1.5 py-0.5 font-mono text-[11px] text-texto">{x}</li>)}
        </ul>
      )}
      <div className="border-t border-borde pt-2 text-xs text-texto-suave">
        <p>{fila.incidentes.length === 0 ? 'Ninguna de sus alertas es evidencia de un incidente.' : `Alguna de sus alertas es evidencia de ${pluralizar(fila.incidentes.length, 'incidente')}:`}</p>
        {fila.incidentes.length > 0 && <ul aria-label="Incidentes" className="mt-1 space-y-1">{fila.incidentes.map((id) => <li key={id}><EnlaceIncidente id={id} /></li>)}</ul>}
      </div>
    </section>
  )
}

export default function PaginaAlertas() {
  const fuente = useCapturas()
  const [parametros, setParametros] = useSearchParams()
  const [filtros, setFiltros] = useEstadoSesion('alertas:filtros', FILTROS_INICIALES, esFiltros)
  const [pagina, setPagina] = useState(0)

  const capturas = fuente.data?.capturas ?? []
  const captura = elegirCaptura(capturas, parametros.get('captura'), filtros.captura)
  const todas = captura === TODAS
  const incidente = leerIncidente(parametros.get('incidente'))
  const consulta = useAlertas(fuente.data?.origen, { orden: filtros.orden, captura: todas ? undefined : captura, nivel: filtros.nivel ?? undefined, incidente }, pagina)

  const filas = consulta.data?.filas ?? []
  const total = consulta.data?.total ?? 0
  const elegida = filas.find((f) => f.id === parametros.get('fila'))
  const tituloDe = (id: string) => capturas.find((c) => c.id === id)?.titulo ?? id
  const primera = pagina * FILAS_POR_PAGINA

  /** Cambiar lo que se lista vuelve al principio y suelta la fila elegida. Un incidente es de una sola captura. */
  const cambiar = (cambio: Partial<Filtros>) => {
    setFiltros((f) => ({ ...f, captura, ...cambio }))
    setPagina(0)
    setParametros((p) => { const n = new URLSearchParams(p); n.delete('captura'); n.delete('fila'); if (cambio.captura) n.delete('incidente'); return n }, { replace: true })
  }
  // La captura va también en la URL: sin ella, el enlace a una fila se abriría en otra lista.
  const elegir = (fila: FilaAlertas) => setParametros((p) => { const n = new URLSearchParams(p); n.set('captura', captura); n.set('fila', fila.id); return n }, { replace: true })
  /** Vuelve a elegir la fuente y, con ella, a pedir las filas. */
  const reintentar = () => void fuente.refetch().then(() => consulta.refetch())

  const error = fuente.error ?? consulta.error
  return (
    <>
      <EncabezadoPagina
        titulo="Alertas"
        descripcion="Qué mirar primero: cada fila junta las alertas de una misma regla en un mismo equipo."
        acciones={fuente.data && <Fuente datos={fuente.data} alReintentar={reintentar} reintentando={fuente.isFetching} />}
        comoLeer={
          <>
            <p>La variedad cuenta cuántas reglas distintas saltaron en el mismo equipo a menos de 30 minutos. Cada una suma más cuanto más cerca está.</p>
            <p>Sirve para saber qué equipo y qué momento mirar. Entre las filas de un mismo equipo casi empata: ahí ayuda más el nivel de la regla, que también vale como orden y como filtro.</p>
            <p>La variedad ordenó mejor que la severidad, alerta a alerta, en siete escenarios de Linux. En Windows y por filas, como aquí, solo hay una exploración.</p>
            <p>Si pasa más de una hora entre dos alertas de la misma regla, van en filas distintas. Las horas son UTC, al segundo.</p>
          </>
        }
      />
      {error ? (
        <EstadoError error={error} alReintentar={reintentar} reintentando={fuente.isFetching || consulta.isFetching} />
      ) : !fuente.data || !consulta.data ? (
        <div role="status" aria-label="Cargando las alertas"><Skeleton className="h-96 rounded-2xl" /></div>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_21rem] 2xl:grid-cols-[minmax(0,1fr)_25rem]">
          <section aria-label="Lista de alertas" className="min-w-0 rounded-2xl border border-borde bg-superficie p-3">
            <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-texto-suave">
              <label className="flex min-w-0 items-center gap-1.5">
                Captura
                <select value={captura} onChange={(e) => cambiar({ captura: e.target.value })} className={cn(SELECTOR, 'w-72 min-w-0 truncate')}>
                  {capturas.map((c) => <option key={c.id} value={c.id}>{c.titulo} · {pluralizar(c.filas, 'fila')}</option>)}
                  <option value={TODAS}>Todas las capturas</option>
                </select>
              </label>
              <label className="flex items-center gap-1.5">
                Nivel
                <select value={filtros.nivel ?? ''} onChange={(e) => cambiar({ nivel: esNivel(e.target.value) ? e.target.value : null })} className={SELECTOR}>
                  <option value="">Todos</option>
                  {NIVELES.map((n) => <option key={n} value={n}>{TEXTO_NIVEL[n]}</option>)}
                </select>
              </label>
              <span role="group" aria-label="Ordenar por" className="flex items-center gap-1.5">
                <span aria-hidden>Ordenar por</span>
                <span className="flex rounded-md border border-borde">
                  {ORDENES.map((o) => (
                    <button key={o.id} type="button" aria-pressed={filtros.orden === o.id} onClick={() => cambiar({ orden: o.id })} className={cn('rounded-[5px] px-2 py-1 font-medium', filtros.orden === o.id ? 'bg-acento text-sobre-intenso' : 'bg-superficie text-texto hover:bg-superficie-alterna')}>
                      {o.titulo}
                    </button>
                  ))}
                </span>
              </span>
              <p role="status" className="ml-auto tabular-nums">{pluralizar(total, 'fila')}</p>
            </div>
            {incidente && (
              <p className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-texto-suave">
                <span>Solo filas con evidencia del incidente <EnlaceIncidente id={incidente} /></span>
                <button type="button" onClick={() => cambiar({ captura })} className="inline-flex items-center gap-1 rounded-md border border-borde px-1.5 py-0.5 text-texto hover:border-acento"><X className="size-3" aria-hidden />Ver todas</button>
              </p>
            )}
            {filtros.orden === 'variedad' && casiEmpatan(filas) && (
              <p className="mb-2 text-xs text-texto-suave">
                Las primeras filas son de <span className="font-mono text-texto">{filas[0].equipo}</span> y casi empatan en variedad: para elegir entre ellas, fíjate en el nivel.
              </p>
            )}
            <div data-contenedor-tabla className={cn('overflow-x-auto rounded-lg border border-borde/70', consulta.isPlaceholderData && 'opacity-60')} aria-busy={consulta.isPlaceholderData}>
              <table className="w-full border-collapse text-xs">
                <thead className="bg-superficie-alterna text-left text-texto-suave">
                  <tr>
                    <th scope="col" className="px-2 py-2 font-semibold">Regla y equipo</th>
                    <th scope="col" aria-sort={filtros.orden === 'severidad' ? 'descending' : 'none'} className="px-2 py-2 font-semibold">Nivel</th>
                    <th scope="col" aria-sort={filtros.orden === 'variedad' ? 'descending' : 'none'} className="px-2 py-2 text-right font-semibold">Variedad</th>
                    <th scope="col" className="px-2 py-2 text-right font-semibold">Alertas</th>
                    <th scope="col" className="px-2 py-2 font-semibold">Cuándo (UTC)</th>
                  </tr>
                </thead>
                <tbody>
                  {filas.length === 0 && <tr><td colSpan={5} className="px-2.5 py-6 text-center text-texto-suave">Ninguna alerta con estos filtros.</td></tr>}
                  {filas.map((f) => {
                    const t = tramo(f.desde, f.hasta)
                    return (
                      <tr key={f.id} aria-selected={f.id === elegida?.id} className={cn('border-t border-borde/60', f.id === elegida?.id ? 'bg-acento-suave/60' : 'hover:bg-superficie-alterna/60')}>
                        <td className="px-2 py-1.5">
                          <button type="button" onClick={() => elegir(f)} aria-label={`Ver ${f.regla} en ${f.equipo}`} className="text-left font-medium break-words text-texto hover:text-acento hover:underline">{f.regla}</button>
                          {todas && <span className="line-clamp-1 text-[11px] wrap-anywhere text-texto-suave" title={tituloDe(f.captura)}>{tituloDe(f.captura)}</span>}
                          <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-[11px] text-texto-suave">
                            <span className="font-mono">{f.equipo}</span>
                            {f.incidentes.length === 1 && <Link to={`/incidentes?id=${encodeURIComponent(f.incidentes[0])}`} aria-label={`en un incidente: verlo (${f.regla}, ${f.equipo})`} className="rounded-full border border-borde px-1.5 text-[10.5px] text-acento hover:border-acento">en un incidente</Link>}
                            {f.incidentes.length > 1 && <span className="rounded-full border border-borde px-1.5 text-[10.5px] text-texto">en {f.incidentes.length} incidentes</span>}
                          </span>
                        </td>
                        <td className="px-2 py-1.5 whitespace-nowrap"><ChipNivel nivel={f.nivel} /></td>
                        <td className="px-2 py-1.5 text-right text-texto tabular-nums">{formatearDecimal(f.variedad, 1)}</td>
                        <td className="px-2 py-1.5 text-right text-texto tabular-nums">{formatearEntero(f.alertas)}</td>
                        <td className="px-2 py-1.5 font-mono text-[11px] whitespace-nowrap text-texto tabular-nums">
                          <span className="block text-[10.5px] text-texto-suave">{t.dia}</span>
                          {t.horas}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {total > FILAS_POR_PAGINA && (
              <nav aria-label="Páginas de la lista" className="mt-2 flex items-center justify-end gap-2 text-[11.5px] text-texto-suave">
                <span className="tabular-nums">{formatearEntero(primera + 1)}–{formatearEntero(Math.min(primera + FILAS_POR_PAGINA, total))} de {formatearEntero(total)}</span>
                <button type="button" onClick={() => setPagina((p) => p - 1)} disabled={pagina === 0} className={BOTON_PAGINA}><ChevronLeft className="size-3" aria-hidden />Anterior</button>
                <button type="button" onClick={() => setPagina((p) => p + 1)} disabled={primera + FILAS_POR_PAGINA >= total} className={BOTON_PAGINA}>Siguiente<ChevronRight className="size-3" aria-hidden /></button>
              </nav>
            )}
          </section>
          <aside aria-label="Fila elegida" className="lg:sticky lg:top-4">
            <Detalle fila={elegida} captura={elegida && tituloDe(elegida.captura)} />
          </aside>
        </div>
      )}
    </>
  )
}
