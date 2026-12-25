/**
 * El lienzo del grafo: React Flow con la geometría de `disposicion.ts`, la leyenda (que a la vez filtra), los controles
 * y la cámara. El reparto se calcula para el tamaño real del hueco, de modo que el ataque entero se lea sin moverse.
 */
import { MarkerType, MiniMap, ReactFlow, useNodesInitialized, useReactFlow, useStore, type EdgeChange, type NodeChange } from '@xyflow/react'
import { Map as Plano, Maximize, ZoomIn, ZoomOut } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { useMovimientoReducido } from '@/componentes/datos/useMovimientoReducido'
import { Boton } from '@/componentes/Boton'
import { NOMBRE_PATRON } from '@/dominio/patrones'
import { hora } from '@/dominio/texto'
import { cn } from '@/lib/utils'

import { disponer, MEDIDAS, type Disposicion, type Eje, type Lienzo as Hueco } from './disposicion'
import {
  PiezaCuenta,
  PiezaDireccion,
  PiezaEje,
  PiezaEquipo,
  PiezaFuera,
  PiezaHecho,
  PiezaIncidente,
  PiezaPosible,
  PiezaPrograma,
  PiezaRelacion,
  type AristaFlujo,
  type EstadoPieza,
  type NodoFlujo,
} from './Elementos'
import { ESTILO_FUNDAMENTO } from './estilo'
import { EXTERIOR, type Arista, type Fundamento, type GrafoAtaque, type Hito, type Nodo } from './grafo'
import { encuadreDe, FUNDAMENTOS, NOMBRE_FUNDAMENTO, NOMBRE_RELACION, nombreDe, numerarPasos, QUE_ES_FUNDAMENTO, recorridoHasta } from './logica'

const TEXTOS = {
  'node.a11yDescription.default': 'Pulsa Intro o Espacio para ver su detalle.',
  'node.a11yDescription.keyboardDisabled': 'Pulsa Intro o Espacio para ver su detalle.',
  'edge.a11yDescription.default': 'Pulsa Intro o Espacio para ver su detalle.',
  'minimap.ariaLabel': 'Minimapa del grafo',
}
/** Fuera del componente: React Flow vuelve a montar todas las piezas si estos objetos cambian. */
const TIPOS_NODO = {
  equipo: PiezaEquipo,
  fuera: PiezaFuera,
  eje: PiezaEje,
  hecho: PiezaHecho,
  programa: PiezaPrograma,
  cuenta: PiezaCuenta,
  incidente: PiezaIncidente,
  exterior: PiezaDireccion,
  posible: PiezaPosible,
}
const TIPOS_ARISTA = { relacion: PiezaRelacion }
const EJE = 'eje'
/** Con menos zoom que este, el nombre de un equipo no se lee dentro de su carril y se repite fuera a tamaño fijo. */
const NOMBRE_LEGIBLE = 0.62
/** El hueco se redondea: moverlo unos píxeles no debe recolocar el grafo. */
const redondear = (n: number) => Math.max(240, Math.round(n / 24) * 24)
/** Lo que se deja libre alrededor del grafo al encajarlo. Abajo van la leyenda y los controles: en un móvil, en dos filas. */
const LADO = 10
const abajoDe = (hueco: Hueco) => (hueco.ancho < 560 ? 104 : 58)

interface Props {
  grafo: GrafoAtaque
  /** Los pasos que se recorren: los de todo el ataque o los del incidente elegido. */
  hitos: readonly Hito[]
  visibles: { nodos: Nodo[]; aristas: Arista[] }
  eje: Eje
  paso: number | null
  sigue: boolean
  elegido: string | null
  alElegir: (id: string | null) => void
  fundamentos: readonly Fundamento[]
  alAlternarFundamento: (f: Fundamento) => void
}

export function Lienzo(props: Props) {
  const marco = useRef<HTMLDivElement>(null)
  const [hueco, setHueco] = useState<Hueco>()
  useEffect(() => {
    const vigia = new ResizeObserver(([{ contentRect: r }]) =>
      setHueco((previo) => {
        const nuevo = { ancho: redondear(r.width), alto: redondear(r.height) }
        return previo?.ancho === nuevo.ancho && previo.alto === nuevo.alto ? previo : nuevo
      }),
    )
    if (marco.current) vigia.observe(marco.current)
    return () => vigia.disconnect()
  }, [])
  return (
    <div ref={marco} className="@container/lienzo relative min-h-0 min-w-0 overflow-hidden rounded-2xl border border-borde bg-lienzo max-md:h-[62dvh] max-md:min-h-96 md:flex-[3] lg:flex-1">
      {hueco && <Dibujo {...props} hueco={hueco} />}
    </div>
  )
}

function Dibujo({ grafo, hitos, visibles, eje, paso, sigue, elegido, alElegir, fundamentos, alAlternarFundamento, hueco }: Props & { hueco: Hueco }) {
  const reducido = useMovimientoReducido()
  const { fitView, zoomIn, zoomOut } = useReactFlow()
  const listos = useNodesInitialized()
  const sinNombres = useStore((s) => nombresFuera(s.transform))
  const [plano, setPlano] = useState(false)
  const [sobre, setSobre] = useState<string | null>(null)
  const disposicion = useMemo(
    () => disponer(visibles.nodos, visibles.aristas, eje, { ancho: hueco.ancho - 2 * LADO, alto: hueco.alto - LADO - abajoDe(hueco) }),
    [visibles, eje, hueco],
  )
  const numeros = useMemo(() => numerarPasos(hitos), [hitos])
  const recorrido = useMemo(() => (paso === null ? null : recorridoHasta(hitos, paso)), [hitos, paso])
  const ahora = paso === null ? Infinity : hitos[paso].ms

  const nodos = useMemo<NodoFlujo[]>(() => {
    const estadoDe = (id: string): EstadoPieza => (!recorrido ? 'normal' : recorrido.ahora.has(id) ? 'ahora' : recorrido.antes.has(id) ? 'normal' : 'apagado')
    const base = { draggable: false, connectable: false, deletable: false } as const
    const fijo = { ...base, selectable: false, focusable: false, data: { estado: 'normal', elegido: false } } as const
    const fuera = disposicion.cajas.get(EXTERIOR)
    return [
      {
        ...fijo,
        id: EJE,
        type: 'eje',
        position: { x: 0, y: 0 },
        ...conMedidas(disposicion.ancho, MEDIDAS.cabecera),
        data: { ...fijo.data, marcas: disposicion.marcas },
      },
      ...(fuera ? [{ ...fijo, id: EXTERIOR, type: 'fuera', position: { x: fuera.x, y: fuera.y }, ...conMedidas(fuera.ancho, fuera.alto) }] : []),
      ...visibles.nodos.map((n): NodoFlujo => {
        const caja = disposicion.cajas.get(n.id)!
        const pasos = numeros.get(n.id)
        return {
          ...base,
          id: n.id,
          type: n.tipo,
          position: { x: caja.x, y: caja.y },
          ...conMedidas(caja.ancho, caja.alto),
          zIndex: n.tipo === 'equipo' ? 0 : 2,
          ariaLabel: descripcion(n, pasos),
          data: {
            nodo: n,
            pasos,
            elegido: n.id === elegido,
            estado: n.tipo === 'equipo' ? 'normal' : estadoDe(n.id),
            tomado: n.tipo === 'equipo' && n.tomadoDesde !== undefined && n.tomadoDesde <= ahora,
          },
        }
      }),
    ]
  }, [disposicion, visibles, numeros, recorrido, elegido, ahora])

  const aristas = useMemo<AristaFlujo[]>(
    () =>
      visibles.aristas.flatMap((a) => {
        const trazo = disposicion.trazos.get(a.id)
        if (!trazo) return []
        const estado: EstadoPieza = !recorrido ? 'normal' : recorrido.ahora.has(a.id) ? 'ahora' : recorrido.antes.has(a.id) ? 'normal' : 'apagado'
        const elegida = a.id === elegido
        return {
          id: a.id,
          type: 'relacion' as const,
          source: a.origen,
          target: a.destino,
          zIndex: elegida || estado === 'ahora' ? 2 : 1,
          deletable: false,
          markerEnd: a.relacion === 'evidencia' || a.relacion === 'cuenta' ? undefined : { type: MarkerType.ArrowClosed, width: 13, height: 13, color: colorDe(a) },
          ariaLabel: `${NOMBRE_RELACION[a.relacion]}: de ${nombreDe(grafo, a.origen)} a ${nombreDe(grafo, a.destino)}. ${a.titulo}. ${NOMBRE_FUNDAMENTO[a.fundamento]}.`,
          data: { arista: a, trazo, estado, elegida, conTexto: elegida || a.id === sobre || (estado === 'ahora' && a.relacion !== 'evidencia' && a.relacion !== 'cuenta') },
        }
      }),
    [visibles, disposicion, recorrido, elegido, sobre, grafo],
  )

  /* La cámara. Al recolocarse, todo el grafo; en un paso, el paso y de dónde viene. */
  const encuadrar = useCallback(
    (ids: readonly string[] | undefined, animar: boolean) =>
      void fitView({
        nodes: ids?.map((id) => ({ id })),
        padding: { top: `${ids ? 64 : LADO}px`, x: `${ids ? 56 : LADO}px`, bottom: `${abajoDe(hueco) + (ids ? 24 : 0)}px` },
        maxZoom: ids ? 1.15 : 1.2,
        duration: animar && !reducido ? 420 : 0,
      }),
    [fitView, reducido, hueco],
  )
  const foco = useMemo(() => {
    const ids = paso === null || !sigue ? [] : encuadreDe(hitos, paso, visibles.nodos)
    return ids.length ? ids : undefined
  }, [hitos, paso, sigue, visibles])
  const primera = useRef(true)
  useEffect(() => {
    if (!listos) return
    encuadrar(foco, !primera.current)
    primera.current = false
  }, [listos, disposicion, foco, encuadrar])

  /* Elegir con el ratón o con Intro y Espacio: React Flow lo cuenta como un cambio de selección. Lo elegido lo lleva la
     página, no React Flow: él pondría un carril elegido por encima de lo que tiene dentro. */
  const alCambiar = (cambios: (NodeChange<NodoFlujo> | EdgeChange<AristaFlujo>)[]) => {
    const c = cambios.find((x) => x.type === 'select' && x.selected)
    if (c && 'id' in c) alElegir(c.id)
  }

  return (
    <ReactFlow
      nodes={nodos}
      edges={aristas}
      nodeTypes={TIPOS_NODO}
      edgeTypes={TIPOS_ARISTA}
      onNodesChange={alCambiar}
      onEdgesChange={alCambiar}
      onPaneClick={() => alElegir(null)}
      onEdgeMouseEnter={(_, a) => setSobre(a.id)}
      onEdgeMouseLeave={() => setSobre(null)}
      ariaLabelConfig={TEXTOS}
      nodesDraggable={false}
      nodesConnectable={false}
      zoomOnDoubleClick={false}
      multiSelectionKeyCode={null}
      selectionKeyCode={null}
      deleteKeyCode={null}
      // El reparto ya decide qué va encima de qué.
      elevateNodesOnSelect={false}
      zIndexMode="manual"
      minZoom={0.2}
      maxZoom={2.2}
      attributionPosition="bottom-center"
      className={cn('grafo-ataque', sinNombres && 'sin-nombres')}
    >
      <NombresFijos disposicion={disposicion} nodos={visibles.nodos} />
      {plano && <MiniMap position="top-right" pannable zoomable nodeColor={colorEnPlano} nodeStrokeWidth={0} className="rounded-xl border border-borde max-md:hidden" />}
      <div role="group" aria-label="Zoom del grafo" className="absolute right-3 bottom-3 z-10 flex gap-0.5 rounded-xl border border-borde bg-superficie p-0.5 shadow-tarjeta">
        <Boton tono="neutro" tamano="icono" className="size-8" aria-label="Alejar" title="Alejar" onClick={() => void zoomOut({ duration: reducido ? 0 : 180 })}>
          <ZoomOut aria-hidden />
        </Boton>
        <Boton tono="neutro" tamano="icono" className="size-8" aria-label="Acercar" title="Acercar" onClick={() => void zoomIn({ duration: reducido ? 0 : 180 })}>
          <ZoomIn aria-hidden />
        </Boton>
        <Boton tono="neutro" tamano="icono" className="size-8" aria-label="Encajar todo" title="Encajar todo" onClick={() => encuadrar(undefined, true)}>
          <Maximize aria-hidden />
        </Boton>
        <Boton tono="neutro" tamano="icono" className={cn('size-8 max-md:hidden', plano && 'bg-acento-suave text-acento')} aria-label="Minimapa" title="Minimapa" aria-pressed={plano} onClick={() => setPlano(!plano)}>
          <Plano aria-hidden />
        </Boton>
      </div>
      <Leyenda activos={fundamentos} alAlternar={alAlternarFundamento} />
    </ReactFlow>
  )
}

/** Qué significa cada trazo. Pulsándolo se quita del grafo. */
function Leyenda({ activos, alAlternar }: { activos: readonly Fundamento[]; alAlternar: (f: Fundamento) => void }) {
  return (
    <div role="group" aria-label="En qué se basa cada relación" className="absolute bottom-3 left-3 z-10 flex gap-0.5 rounded-xl border border-borde bg-superficie p-0.5 shadow-tarjeta @max-[35rem]/lienzo:bottom-14">
      {FUNDAMENTOS.map((f) => {
        const activo = activos.includes(f)
        const { color, trazo } = ESTILO_FUNDAMENTO[f]
        return (
          <button
            key={f}
            type="button"
            aria-pressed={activo}
            title={`${QUE_ES_FUNDAMENTO[f]} ${activo ? 'Pulsa para ocultarlo.' : 'Pulsa para verlo.'}`}
            onClick={() => alAlternar(f)}
            className={cn('pulsable flex h-8 cursor-pointer items-center gap-2 rounded-lg px-2.5 text-sm font-medium hover:bg-superficie-hundida', !activo && 'text-texto-suave line-through')}
          >
            <svg width="22" height="8" aria-hidden className={cn('shrink-0', !activo && 'opacity-35')}>
              <line x1="2" x2="20" y1="4" y2="4" stroke={color} strokeWidth="2.4" strokeDasharray={trazo} strokeLinecap="round" />
            </svg>
            {NOMBRE_FUNDAMENTO[f]}
          </button>
        )
      })}
    </div>
  )
}

/** Con el grafo lejos, o con su columna empezando fuera de la vista, los nombres de los equipos no se leen en su sitio. */
const nombresFuera = ([tx, , zoom]: readonly [number, number, number]) => zoom < NOMBRE_LEGIBLE || tx < -6

/** Los nombres de los equipos a tamaño fijo, pegados al borde, cuando los del dibujo no se leen. */
function NombresFijos({ disposicion, nodos }: { disposicion: Disposicion; nodos: readonly Nodo[] }) {
  const transform = useStore((s) => s.transform)
  const alto = useStore((s) => s.height)
  if (!nombresFuera(transform)) return null
  const [tx, ty, zoom] = transform
  return (
    <div className="pointer-events-none absolute inset-0 z-5 overflow-hidden" aria-hidden>
      {nodos.map((n) => {
        const caja = n.tipo === 'equipo' && disposicion.cajas.get(n.id)
        if (!caja) return null
        const [arriba, abajo] = [caja.y * zoom + ty, (caja.y + caja.alto) * zoom + ty]
        if (abajo < 30 || arriba > alto - 24) return null
        return (
          <span key={n.id} style={{ transform: `translate(${Math.max(8, tx + 4)}px, ${Math.max(8, arriba + 3)}px)` }} className="absolute top-0 left-0 rounded-md border border-borde bg-superficie px-1.5 text-xs font-semibold text-texto">
            {n.titulo}
          </span>
        )
      })}
    </div>
  )
}

/** El tamaño lo decide la disposición, así que React Flow no tiene que esperar a medir las piezas. */
const conMedidas = (width: number, height: number) => ({ width, height, measured: { width, height } })
const colorDe = (a: Arista) => (a.relacion === 'exterior' ? 'var(--peligro)' : a.relacion === 'dominio' ? 'var(--borde-fuerte)' : ESTILO_FUNDAMENTO[a.fundamento].color)
const colorEnPlano = (n: NodoFlujo) =>
  n.type === 'equipo' ? 'var(--superficie-hundida)' : n.type === 'eje' || n.type === 'fuera' ? 'transparent' : n.data.nodo ? ESTILO_FUNDAMENTO[n.data.nodo.fundamento].color : 'transparent'

function descripcion(n: Nodo, pasos: readonly number[] | undefined): string {
  const que =
    n.tipo === 'incidente' ? `Incidente. ${NOMBRE_PATRON[n.patron]}` : n.tipo === 'equipo' ? `Equipo ${n.titulo}` : n.tipo === 'cuenta' ? `Cuenta ${n.titulo}` : n.tipo === 'programa' ? `Programa ${n.titulo}` : n.titulo
  const donde = 'carril' in n && n.carril !== EXTERIOR && !n.titulo.includes(n.carril) ? ` en ${n.carril}` : ''
  const cuando = n.ms !== undefined && n.tipo !== 'posible' ? `, a las ${hora(n.ms)}` : ''
  return `${que}${donde}${cuando}. ${NOMBRE_FUNDAMENTO[n.fundamento]}.${pasos ? ` ${pasos.length === 1 ? 'Paso' : 'Pasos'} ${pasos.join(' y ')} del ataque.` : ''}`
}
