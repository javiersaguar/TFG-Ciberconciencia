/**
 * ¿Cómo encaja todo? Un ataque real como un solo dibujo: un carril por equipo, el tiempo de izquierda a derecha, qué
 * hizo el atacante en cada uno y por dónde saltó. Se puede reproducir paso a paso o pulsar cualquier pieza para ver en
 * qué se basa.
 */
import { ReactFlowProvider } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { useMemo, useState } from 'react'

import { useActividad } from '@/api/actividad'
import { useEvidencias } from '@/api/incidentes'
import { Fallo } from '@/componentes/Aviso'
import { Boton } from '@/componentes/Boton'
import { Casillas } from '@/componentes/Casillas'
import { Desplegable } from '@/componentes/Desplegable'
import { Segmentos } from '@/componentes/Segmentos'
import { SelectorCaso } from '@/componentes/shell/SelectorCaso'
import type { Actividad } from '@/dominio/actividad'
import type { Escenario } from '@/dominio/escenario'
import type { Evidencia } from '@/dominio/incidente'
import { tituloIncidente } from '@/dominio/patrones'
import { CASOS, type IdCaso } from '@/estado/caso'
import { leerMomento } from '@/estado/momento'
import { useCaso, useParametros } from '@/estado/useCaso'
import { useEscenario } from '@/estado/useEscenario'

import { DetalleElemento } from './DetalleElemento'
import type { Eje } from './disposicion'
import { construirGrafo } from './grafo'
import { Lienzo } from './Lienzo'
import { alternar, buscarElemento, filtrarGrafo, FILTROS_INICIALES, FUNDAMENTOS, hitosDe, NOMBRE_RELACION, pasoEn, RELACIONES } from './logica'
import { PanelAtaque, type VistaPanel } from './PanelAtaque'
import { useReproduccion } from './reproduccion'

const ADMITIDOS = ['dia2', 'dia1'] as const

export default function PaginaAtaque() {
  const caso = useCaso(ADMITIDOS)
  const [, cambiar] = useParametros()
  const { escenario, error, refetch } = useEscenario(caso)
  const actividad = useActividad(CASOS[caso].escenario)
  const pruebas = useEvidencias(escenario?.incidentes.map((i) => i.id) ?? [])
  const fallo = error ?? actividad.error ?? pruebas.error
  return (
    <>
      <SelectorCaso opciones={ADMITIDOS.map((id) => CASOS[id])} valor={caso} alElegir={(id) => cambiar({ caso: id, sel: undefined, incidente: undefined, t: undefined })} />
      {fallo ? (
        <Fallo error={fallo} reintentar={() => void (error ? refetch() : actividad.error ? actividad.refetch() : pruebas.refetch())} />
      ) : !escenario || !actividad.data || !pruebas.evidencias ? (
        <div role="status" className="flex h-full gap-3 max-md:h-[70dvh]">
          <span className="sr-only">Cargando el grafo</span>
          <div className="hueco flex-1" />
          <div className="hueco w-84 max-lg:hidden" />
        </div>
      ) : (
        // El orden de las capas lo pone la disposición, también en la primera pintada.
        <ReactFlowProvider key={caso} zIndexMode="manual">
          <Explorador caso={caso} e={escenario} actividad={actividad.data} evidencias={pruebas.evidencias} />
        </ReactFlowProvider>
      )}
    </>
  )
}

function Explorador({ caso, e, actividad, evidencias }: { caso: IdCaso; e: Escenario; actividad: Actividad; evidencias: ReadonlyMap<string, Evidencia> }) {
  const [params, cambiar] = useParametros()
  const grafo = useMemo(() => construirGrafo(e, actividad, evidencias), [e, actividad, evidencias])
  const incidente = e.incidentes.find((i) => i.id === params.get('incidente'))?.id ?? null
  const [filtros, setFiltros] = useState(FILTROS_INICIALES)
  const [eje, setEje] = useState<Eje>('orden')
  const [sigue, setSigue] = useState(true)
  const [vista, setVista] = useState<VistaPanel>('pasos')
  const [ultima, setUltima] = useState<string | null>(null)
  const visibles = useMemo(() => filtrarGrafo(grafo, { incidente, ...filtros }), [grafo, incidente, filtros])
  const hitos = useMemo(() => hitosDe(grafo, incidente), [grafo, incidente])

  // Al llegar desde otra página en un momento concreto, el grafo empieza en ese paso.
  const [alEntrar] = useState(() => (params.has('t') ? pasoEn(hitos, leerMomento(params.get('t'), e)) : null))
  const reproduccion = useReproduccion(hitos.length, alEntrar)
  const verParte = (id: string | undefined) => {
    reproduccion.accion({ tipo: 'verTodo' })
    cambiar({ incidente: id, sel: undefined })
  }

  const elemento = buscarElemento(grafo, params.get('sel'))
  const elegir = (id: string | null) => {
    if (id) setUltima(id)
    cambiar({ sel: id ?? undefined })
  }
  const equipos = grafo.nodos.filter((n) => n.tipo === 'equipo').map((n) => n.titulo)
  const tocado = filtros !== FILTROS_INICIALES || incidente !== null || eje !== 'orden'

  return (
    <div
      className="flex h-full flex-col gap-3"
      onKeyDown={(ev) => {
        if (ev.key !== 'Escape' || !elemento || ev.defaultPrevented) return
        ev.preventDefault()
        elegir(null)
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Desplegable
          etiqueta="Qué parte del ataque"
          valor={incidente ?? 'todo'}
          alElegir={(id) => verParte(id === 'todo' ? undefined : id)}
          opciones={[['todo', 'Todo el ataque'], ...e.incidentes.toSorted((a, b) => a.desde - b.desde).map((i) => [i.id, tituloIncidente({ patron: i.patron, equipos: i.equipos.map((x) => x.nombre) })] as const)]}
          className="max-w-76 truncate"
        />
        <Segmentos
          etiqueta="Eje del tiempo"
          opciones={[
            { valor: 'orden', texto: 'Por orden' },
            { valor: 'escala', texto: 'Tiempo real' },
          ]}
          valor={eje}
          alElegir={setEje}
        />
        <Casillas
          etiqueta="Equipos"
          opciones={equipos.map((x) => ({ valor: x, texto: x }))}
          elegidas={filtros.equipos.length ? filtros.equipos : equipos}
          alAlternar={(x) => {
            const nuevos = alternar(filtros.equipos.length ? filtros.equipos : equipos, x)
            setFiltros({ ...filtros, equipos: nuevos.length === equipos.length ? [] : nuevos })
          }}
        />
        <Casillas
          etiqueta="Relaciones"
          opciones={RELACIONES.map((r) => ({ valor: r, texto: NOMBRE_RELACION[r] }))}
          elegidas={filtros.relaciones}
          alAlternar={(r) => setFiltros({ ...filtros, relaciones: alternar(filtros.relaciones, r) })}
        />
        {tocado && (
          <Boton
            tono="sutil"
            onClick={() => {
              setFiltros(FILTROS_INICIALES)
              setEje('orden')
              verParte(undefined)
            }}
          >
            Restablecer
          </Boton>
        )}
      </div>
      <div className="flex min-h-0 flex-1 gap-3 max-lg:flex-col">
        <Lienzo
          grafo={grafo}
          hitos={hitos}
          visibles={visibles}
          eje={eje}
          paso={reproduccion.paso}
          sigue={sigue}
          elegido={elemento?.id ?? null}
          alElegir={elegir}
          fundamentos={filtros.fundamentos}
          alAlternarFundamento={(f) => setFiltros({ ...filtros, fundamentos: FUNDAMENTOS.filter((x) => alternar(filtros.fundamentos, f).includes(x)) })}
        />
        <aside aria-label="Panel del ataque" className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-borde bg-superficie md:max-lg:flex-[2] lg:w-84 2xl:w-96">
          {elemento ? (
            <DetalleElemento key={elemento.id} grafo={grafo} elemento={elemento} e={e} actividad={actividad} evidencias={evidencias} caso={caso} alElegir={elegir} />
          ) : (
            <PanelAtaque grafo={grafo} hitos={hitos} vista={vista} alCambiarVista={setVista} ultima={ultima} visibles={visibles} reproduccion={reproduccion} sigue={sigue} alSeguir={() => setSigue(!sigue)} alElegir={elegir} />
          )}
        </aside>
      </div>
    </div>
  )
}
