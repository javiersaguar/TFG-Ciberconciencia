/**
 * ¿Qué más se ha visto? Las reglas que han saltado: cada fila junta las de una misma regla en un mismo equipo.
 *
 * El orden de partida es la variedad (cuántas reglas distintas saltan alrededor), que es lo que mejor separa un ataque
 * de una alerta suelta. Hay siempre una fila elegida, y a la derecha se explica por qué está en ese puesto.
 */
import { ArrowDown, BellOff, X } from 'lucide-react'
import { useMemo, useState } from 'react'

import { useAlertas, useCapturas, useNombreCaptura } from '@/api/alertas'
import { useIncidentes } from '@/api/incidentes'
import { Aviso, Fallo } from '@/componentes/Aviso'
import { Boton } from '@/componentes/Boton'
import { Buscador } from '@/componentes/Buscador'
import { Huecos } from '@/componentes/Cargando'
import { FONDO_NIVEL } from '@/componentes/clases'
import { Desplegable } from '@/componentes/Desplegable'
import { Nivel } from '@/componentes/Nivel'
import { Segmentos } from '@/componentes/Segmentos'
import { SelectorCaso } from '@/componentes/shell/SelectorCaso'
import { filtrarAlertas, ordenarAlertas, type FilaAlertas, type OrdenAlertas } from '@/dominio/alerta'
import { NIVELES, NOMBRE_NIVEL, type NivelRegla } from '@/dominio/incidente'
import { tituloIncidente } from '@/dominio/patrones'
import { diaCorto, hora, miles } from '@/dominio/texto'
import { useParametros } from '@/estado/useCaso'
import { cn } from '@/lib/utils'

import { casiEmpatan, leerCaptura, opcionesDeCaptura } from './captura'
import { DetalleFila } from './DetalleFila'

/** Las que se enseñan cada vez. */
const PAGINA = 40
type Cuales = 'todas' | 'fuera' | 'dentro'

export default function PaginaAlertas() {
  const [params, cambiar] = useParametros()
  const { valor, captura } = leerCaptura(params)
  const capturas = useCapturas()
  const alertas = useAlertas(captura)
  const opciones = useMemo(() => opcionesDeCaptura(capturas.data?.capturas ?? []), [capturas.data])
  return (
    <>
      <SelectorCaso
        etiqueta="Captura"
        opciones={opciones}
        valor={valor}
        alElegir={(id) => cambiar({ caso: id, captura: undefined, fila: undefined, incidente: undefined })}
      />
      {alertas.error ? (
        <Fallo error={alertas.error} reintentar={() => void alertas.refetch()} />
      ) : !alertas.data ? (
        <>
          <Huecos alturas={[36]} className="max-w-2xl" />
          <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_23rem]">
            <Huecos alturas={[560]} />
            <Huecos alturas={[420]} className="max-lg:hidden" />
          </div>
        </>
      ) : (
        <Lista key={valor} filas={alertas.data.filas} deVarias={!captura} />
      )}
    </>
  )
}

function Lista({ filas, deVarias }: { filas: FilaAlertas[]; deVarias: boolean }) {
  const [params, cambiar] = useParametros()
  const nombre = useNombreCaptura()
  const incidentes = useIncidentes().data?.incidentes
  const [cuales, setCuales] = useState<Cuales>('todas')
  const [nivel, setNivel] = useState<NivelRegla | 'todos'>('todos')
  const [orden, setOrden] = useState<OrdenAlertas>('variedad')
  const [hasta, setHasta] = useState(PAGINA)

  const texto = params.get('buscar') ?? ''
  const incidente = params.get('incidente') ?? undefined
  const suyo = incidentes?.find((i) => i.id === incidente)
  const base = useMemo(() => ordenarAlertas(filas, orden), [filas, orden])
  const visibles = filtrarAlertas(base, { texto, nivel: nivel === 'todos' ? undefined : nivel, sueltas: cuales === 'fuera', incidente }).filter((f) => cuales !== 'dentro' || f.incidentes.length > 0)
  const pedida = params.get('fila')
  const elegida = visibles.find((f) => f.id === pedida) ?? visibles[0]
  const fuera = filas.filter((f) => f.incidentes.length === 0).length
  const niveles = NIVELES.filter((n) => filas.some((f) => f.nivel === n))
  const inicio = Math.min(...filas.map((f) => f.desde))
  const fin = Math.max(...filas.map((f) => f.hasta))

  const quitar = () => {
    setCuales('todas')
    setNivel('todos')
    cambiar({ buscar: undefined, incidente: undefined, fila: undefined })
  }
  return (
    <>
      <div className={cn('flex flex-wrap items-center gap-3', pedida && 'max-lg:hidden')}>
        <Buscador etiqueta="Buscar alertas" placeholder="Regla, equipo o técnica" valor={texto} alEscribir={(t) => cambiar({ buscar: t, fila: undefined })} className="w-full sm:w-72" />
        <Segmentos
          etiqueta="Qué alertas"
          valor={cuales}
          alElegir={setCuales}
          opciones={[
            { valor: 'todas', texto: 'Todas', cuenta: filas.length },
            { valor: 'fuera', texto: 'Sin incidente', cuenta: fuera },
            { valor: 'dentro', texto: 'En un incidente', cuenta: filas.length - fuera },
          ]}
          className="max-sm:w-full"
        />
        <Desplegable etiqueta="Nivel" valor={nivel} alElegir={(v) => setNivel(v as NivelRegla | 'todos')} opciones={[['todos', 'Cualquier nivel'], ...niveles.map((n) => [n, NOMBRE_NIVEL[n]] as const)]} />
        {incidente && (
          <Boton tono="neutro" onClick={() => cambiar({ incidente: undefined, fila: undefined })} title="Quitar este filtro">
            Solo «{suyo ? tituloIncidente(suyo) : 'un incidente'}»
            <X aria-hidden />
          </Boton>
        )}
      </div>
      {!elegida ? (
        <Aviso icono={BellOff} titulo={filas.length ? 'Ninguna alerta coincide' : 'Esta captura no tiene alertas'}>
          {filas.length > 0 && <Boton onClick={quitar}>Quitar filtros</Boton>}
        </Aviso>
      ) : (
        <div className="mt-5 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_23rem] 2xl:grid-cols-[minmax(0,1fr)_27rem]">
          <div className={cn('min-w-0', pedida && 'max-lg:hidden')}>
            {orden === 'variedad' && !incidente && casiEmpatan(visibles) && (
              <p className="mb-3 text-sm text-texto-suave">
                Las primeras son de <strong className="font-semibold text-texto">{visibles[0].equipo}</strong> y casi empatan en variedad: para elegir entre ellas, fíjate en el nivel.
              </p>
            )}
            <div data-contenedor-tabla className="overflow-x-auto rounded-2xl border border-borde bg-superficie shadow-tarjeta">
              <table className="w-full border-collapse text-left">
                <thead className="text-sm text-texto-suave">
                  <tr>
                    <Cabecera activo={orden === 'variedad'} alOrdenar={() => setOrden('variedad')} className="pl-4 sm:pl-5">Variedad</Cabecera>
                    <th scope="col" className="px-3 py-3 font-medium">Regla y equipo</th>
                    <Cabecera activo={orden === 'severidad'} alOrdenar={() => setOrden('severidad')} className="max-sm:hidden">Nivel</Cabecera>
                    <th scope="col" className="px-3 py-3 font-medium max-md:hidden">Cuándo</th>
                    <th scope="col" className="py-3 pr-5 pl-3 text-right font-medium max-sm:hidden">Veces</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-borde">
                  {visibles.slice(0, hasta).map((f) => {
                    const abierta = f.id === elegida.id
                    const elegir = () => cambiar({ fila: f.id })
                    return (
                      <tr key={f.id} onClick={elegir} className={cn('cursor-pointer align-top transition-colors duration-150', abierta ? 'bg-acento-suave/70' : 'hover:bg-superficie-alterna')}>
                        <td className="cifra py-2.5 pr-3 pl-4 text-lg font-semibold sm:pl-5">{f.variedad.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
                        <td className="px-3 py-2.5">
                          <button type="button" aria-current={abierta || undefined} className="cursor-pointer text-left font-medium break-words">
                            {f.regla}
                          </button>
                          <span className="block text-sm text-texto-suave">
                            {f.equipo}
                            {deVarias && `, ${nombre(f.captura)}`}
                            {f.incidentes.length > 0 && `, en ${f.incidentes.length === 1 ? 'un incidente' : `${f.incidentes.length} incidentes`}`}
                          </span>
                          <Nivel nivel={f.nivel} className="sm:hidden" />
                        </td>
                        <td className="px-3 py-2.5 max-sm:hidden"><Nivel nivel={f.nivel} /></td>
                        <td className="px-3 py-2.5 max-md:hidden">
                          <span className="cifra block text-sm whitespace-nowrap">{deVarias ? diaCorto(f.desde) : hora(f.desde)}</span>
                          {!deVarias && <Cuando fila={f} inicio={inicio} fin={fin} />}
                        </td>
                        <td className="cifra py-2.5 pr-5 pl-3 text-right max-sm:hidden">{miles(f.alertas)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {visibles.length > hasta && (
              <Boton className="mx-auto mt-4 flex" onClick={() => setHasta(hasta + PAGINA)}>
                Ver más ({miles(visibles.length - hasta)})
              </Boton>
            )}
          </div>
          <div className={cn('min-w-0 lg:sticky lg:top-[4.5rem] lg:max-h-[calc(100dvh-5.5rem)] lg:overflow-y-auto lg:rounded-2xl', !pedida && 'max-lg:hidden')}>
            <DetalleFila key={elegida.id} fila={elegida} />
          </div>
        </div>
      )}
    </>
  )
}

/** Una columna por la que se puede ordenar. Siempre de más a menos: al revés no sirve para nada. */
function Cabecera({ activo, alOrdenar, className, children }: { activo: boolean; alOrdenar: () => void; className?: string; children: string }) {
  return (
    <th scope="col" aria-sort={activo ? 'descending' : 'none'} className={cn('px-3 py-2', className)}>
      <button type="button" onClick={alOrdenar} title={`Ordenar por ${children.toLowerCase()}`} className={cn('-mx-1.5 inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-1 font-medium hover:bg-superficie-hundida hover:text-texto', activo && 'text-texto')}>
        {children}
        <ArrowDown className={cn('size-3.5 transition-opacity duration-150', !activo && 'opacity-0')} aria-hidden />
      </button>
    </th>
  )
}

/** En qué parte de la captura saltó: dos filas con la marca en el mismo sitio saltaron a la vez. */
function Cuando({ fila: f, inicio, fin }: { fila: FilaAlertas; inicio: number; fin: number }) {
  const largo = Math.max(1, fin - inicio)
  return (
    <span aria-hidden className="relative mt-1 block h-2 w-28">
      <span className="absolute inset-x-0 top-1/2 h-px bg-borde-fuerte" />
      <span className={cn('absolute inset-y-0 min-w-1 rounded-sm', FONDO_NIVEL[f.nivel])} style={{ left: `min(${((f.desde - inicio) / largo) * 100}%, calc(100% - 4px))`, width: `${((f.hasta - f.desde) / largo) * 100}%` }} />
    </span>
  )
}
