/**
 * ¿Qué sabemos detectar y qué huecos quedan? Las técnicas de ATT&CK por táctica: las que se han visto, las que tienen
 * alguna regla y las que no busca ninguna. Con todas las capturas o con un solo ataque.
 */
import { Download, SearchX } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { useActividad } from '@/api/actividad'
import { useCatalogo, useCobertura } from '@/api/cobertura'
import { Aviso, Fallo } from '@/componentes/Aviso'
import { Boton } from '@/componentes/Boton'
import { Buscador } from '@/componentes/Buscador'
import { useMovimientoReducido } from '@/componentes/datos/useMovimientoReducido'
import { Desplegable } from '@/componentes/Desplegable'
import { Segmentos } from '@/componentes/Segmentos'
import { SelectorCaso, type OpcionCaso } from '@/componentes/shell/SelectorCaso'
import { useMedia } from '@/componentes/useMedia'
import type { AlertaSuelta } from '@/dominio/actividad'
import { coberturaDeAtaque, contarTecnicas, matriz, type Catalogo, type Cobertura } from '@/dominio/cobertura'
import { miles } from '@/dominio/texto'
import { CASOS } from '@/estado/caso'
import { useCaso, useParametros } from '@/estado/useCaso'
import { cn } from '@/lib/utils'

import { claseCasilla } from './colores'
import { Acordeon, Columnas } from './Columnas'
import { FichaTecnica } from './FichaTecnica'
import { buscarTecnica, capaDe, capaNavigator, escalones, leerCuales, leerOrden, maximoDe, ORDENES, ver, type Capa } from './logica'
import { MapaTacticas } from './MapaTacticas'

type Captura = 'todas' | 'dia2' | 'dia1'
const CAPTURAS: readonly OpcionCaso<Captura>[] = [
  { id: 'todas', titulo: 'Todas las capturas', detalle: 'Lo que ha saltado en alguna, sea cual sea' },
  { id: 'dia2', titulo: CASOS.dia2.titulo, detalle: CASOS.dia2.detalle },
  { id: 'dia1', titulo: CASOS.dia1.titulo, detalle: CASOS.dia1.detalle },
]

interface Ataque {
  captura: string
  titulo: string
  alertas: readonly AlertaSuelta[]
}

export default function PaginaAttack() {
  const caso = useCaso<Captura>(['todas', 'dia2', 'dia1'])
  const [, cambiar] = useParametros()
  const catalogo = useCatalogo()
  const cobertura = useCobertura()
  const elegido = caso === 'todas' ? undefined : CASOS[caso]
  const actividad = useActividad(elegido?.escenario)
  const ataque = useMemo<Ataque | undefined>(() => elegido && actividad.data && { captura: actividad.data.captura, titulo: elegido.titulo, alertas: actividad.data.alertas }, [elegido, actividad.data])
  const fallida = [catalogo, cobertura, actividad].find((q) => q.error)
  return (
    <>
      <SelectorCaso etiqueta="Captura" opciones={CAPTURAS} valor={caso} alElegir={(id) => cambiar({ caso: id === 'todas' ? undefined : id })} />
      {fallida ? (
        <Fallo error={fallida.error!} reintentar={() => void fallida.refetch()} />
      ) : !catalogo.data || !cobertura.data || (elegido && !ataque) ? (
        <div role="status" className="flex h-full flex-col gap-3 max-md:h-[70dvh]">
          <span className="sr-only">Cargando la matriz</span>
          <div className="hueco h-9 max-w-2xl" />
          <div className="hueco h-28 max-lg:hidden" />
          <div className="hueco flex-1" />
        </div>
      ) : (
        <Matriz catalogo={catalogo.data} cobertura={cobertura.data} ataque={ataque} />
      )}
    </>
  )
}

function Matriz({ catalogo, cobertura: total, ataque }: { catalogo: Catalogo; cobertura: Cobertura; ataque: Ataque | undefined }) {
  const [params, cambiar] = useParametros()
  const ancha = useMedia('(min-width: 64rem)')
  const reducido = useMovimientoReducido()
  const [enVista, setEnVista] = useState<ReadonlySet<string>>(() => new Set())
  const lista = useRef<HTMLDivElement>(null)

  const texto = params.get('buscar') ?? ''
  const cuales = leerCuales(params.get('ver'))
  const orden = leerOrden(params.get('orden'))
  const capa = capaDe(orden)

  const cobertura = useMemo(() => (ataque ? coberturaDeAtaque(total, ataque.alertas) : total), [total, ataque])
  const tacticas = useMemo(() => matriz(catalogo, cobertura), [catalogo, cobertura])
  const cuenta = useMemo(() => contarTecnicas(tacticas), [tacticas])
  const maximo = maximoDe(tacticas, capa)
  const enteras = useMemo(() => ver(tacticas, { cuales: 'todas', texto: '', orden }), [tacticas, orden])
  const visibles = useMemo(() => ver(tacticas, { cuales, texto, orden }), [tacticas, cuales, texto, orden])
  const pasan = useMemo(() => new Set(visibles.flatMap((t) => t.tecnicas.map((x) => x.id))), [visibles])
  const totales = useMemo(() => new Map(tacticas.map((t) => [t.clave, t.tecnicas.length])), [tacticas])

  const elegida = buscarTecnica(tacticas, params.get('tecnica'))
  const id = elegida && (elegida.variante ?? elegida.familia).id
  const elegir = useCallback((tecnica: string | undefined) => cambiar({ tecnica }), [cambiar])

  // Al llegar con un enlace o elegir desde la ficha, la casilla puede estar fuera de la vista.
  useEffect(() => {
    if (id) lista.current?.querySelector(`[data-tecnica="${id}"]`)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [id])
  const ir = useCallback(
    (clave: string) => lista.current?.querySelector(`[data-tactica="${clave}"]`)?.scrollIntoView?.({ block: 'nearest', inline: 'start', behavior: reducido ? 'auto' : 'smooth' }),
    [reducido],
  )

  const comunes = { tacticas: visibles, totales, filtrada: cuales !== 'todas' || texto.trim() !== '', capa, maximo, texto, elegida: id, alElegir: elegir }
  const vacia = pasan.size === 0
  return (
    <div
      className="flex h-full flex-col gap-3 max-lg:overflow-y-auto"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !id || e.defaultPrevented) return
        e.preventDefault()
        elegir(undefined)
      }}
    >
      <div className={cn('flex flex-wrap items-center gap-2', id && 'max-lg:hidden')}>
        <Buscador etiqueta="Buscar técnicas" placeholder="Nombre o código" valor={texto} alEscribir={(t) => cambiar({ buscar: t })} className="w-full sm:w-56" />
        <Segmentos
          etiqueta="Qué técnicas"
          valor={cuales}
          alElegir={(v) => cambiar({ ver: v === 'todas' ? undefined : v })}
          opciones={[
            { valor: 'todas', texto: 'Todas', cuenta: cuenta.vista + cuenta.con_regla + cuenta.sin_regla },
            { valor: 'vista', texto: 'Vistas', cuenta: cuenta.vista },
            { valor: 'con_regla', texto: 'Sin ver', cuenta: cuenta.con_regla },
            { valor: 'sin_regla', texto: 'Sin regla', cuenta: cuenta.sin_regla },
          ]}
          className="max-sm:w-full"
        />
        <Desplegable etiqueta="Color y orden" valor={orden} alElegir={(v) => cambiar({ orden: v === 'alertas' ? undefined : v })} opciones={ORDENES} />
        <Descargar cobertura={cobertura} version={catalogo.version} titulo={ataque?.titulo ?? 'Todas las capturas'} />
      </div>
      {ancha && <MapaTacticas tacticas={enteras} pasan={pasan} capa={capa} maximo={maximo} enVista={enVista} alIr={ir} />}
      <div className="flex min-h-0 gap-3 lg:flex-1">
        <div className={cn('flex min-w-0 flex-1 flex-col rounded-2xl border border-borde bg-superficie shadow-tarjeta lg:overflow-hidden', id && 'max-lg:hidden')}>
          {vacia ? (
            <Aviso icono={SearchX} titulo="Ninguna técnica coincide" className="flex-1 justify-center">
              <Boton onClick={() => cambiar({ buscar: undefined, ver: undefined })}>Quitar filtros</Boton>
            </Aviso>
          ) : ancha ? (
            <Columnas {...comunes} ref={lista} alVer={setEnVista} />
          ) : (
            <Acordeon {...comunes} />
          )}
          <Leyenda capa={capa} maximo={maximo} />
        </div>
        {elegida && (
          <aside aria-label="Ficha de la técnica" className="entrada-panel w-84 shrink-0 overflow-y-auto rounded-2xl border border-borde bg-superficie shadow-tarjeta max-lg:w-full">
            <FichaTecnica {...elegida} tacticas={tacticas} capa={capa} maximo={maximo} capturas={total.capturas} ataque={ataque} alElegir={elegir} />
          </aside>
        )}
      </div>
    </div>
  )
}

function Leyenda({ capa, maximo }: { capa: Capa; maximo: number }) {
  return (
    <div role="group" aria-label="Leyenda" className="flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t border-borde px-3 py-2 text-xs text-texto-suave">
      <span className="flex items-center gap-1.5">
        <span aria-hidden className={cn('size-3 rounded-[3px] border', claseCasilla('sin_regla', 0))} />
        Sin regla
      </span>
      {capa === 'alertas' && (
        <span className="flex items-center gap-1.5">
          <span aria-hidden className={cn('size-3 rounded-[3px] border', claseCasilla('con_regla', 0))} />
          Con regla, sin ver
        </span>
      )}
      <span className="flex items-center gap-1.5">
        {capa === 'alertas' ? 'Alertas desde' : 'Reglas desde'}
        {escalones(maximo).map((desde, n) => (
          <span key={n} className={cn('cifra min-w-7 rounded-[3px] border px-1 text-center', claseCasilla('vista', n + 1))}>
            {miles(desde)}
          </span>
        ))}
      </span>
    </div>
  )
}

/** Las dos capas en el formato de ATT&CK Navigator, para superponerlas allí con las de otros. */
function Descargar({ cobertura, version, titulo }: { cobertura: Cobertura; version: string; titulo: string }) {
  const bajar = (capa: Capa) => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(capaNavigator(cobertura, capa, version, titulo), null, 2)], { type: 'application/json' }))
    const enlace = document.createElement('a')
    enlace.href = url
    enlace.download = `navigator-${capa}.json`
    enlace.click()
    URL.revokeObjectURL(url)
  }
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Boton className="sm:ml-auto">
          <Download aria-hidden />
          Descargar
        </Boton>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className="flota z-30 w-64 origin-(--radix-dropdown-menu-content-transform-origin) rounded-xl border border-borde bg-superficie p-1.5 text-texto shadow-flotante">
          <DropdownMenu.Label className="px-3 pt-1.5 pb-1 text-xs text-texto-suave">Capa para ATT&CK Navigator</DropdownMenu.Label>
          {(['alertas', 'reglas'] as const).map((capa) => (
            <DropdownMenu.Item key={capa} onSelect={() => bajar(capa)} className="cursor-pointer rounded-lg px-3 py-2 text-sm font-medium outline-none data-highlighted:bg-superficie-alterna">
              {capa === 'alertas' ? 'Alertas por técnica' : 'Reglas por técnica'}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
