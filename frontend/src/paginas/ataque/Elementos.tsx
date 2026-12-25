/**
 * Las piezas del grafo dentro de React Flow. Memorizadas y sin edición: el grafo enseña pruebas, no es un editor.
 * La geometría de las relaciones la calcula `disposicion.ts`; aquí solo se pinta.
 *
 * Todo lo que viene de la telemetría (programas, cuentas, órdenes) se pinta como TEXTO, nunca como HTML.
 */
import { BaseEdge, EdgeLabelRenderer, Handle, Position, type Edge, type EdgeProps, type Node, type NodeProps } from '@xyflow/react'
import { CircleHelp, Globe, Layers, Monitor, MonitorOff, Server, Terminal, UserRound } from 'lucide-react'
import { memo, type ReactNode } from 'react'

import { ICONO_TEMA } from '@/componentes/temas'
import { NOMBRE_NIVEL } from '@/dominio/incidente'
import { NOMBRE_PATRON } from '@/dominio/patrones'
import { hora, horaCorta } from '@/dominio/texto'
import { cn } from '@/lib/utils'

import { MEDIDAS, servicioCorto, type Marca, type Trazo } from './disposicion'
import { ESTILO_FUNDAMENTO, TINTE_NIVEL } from './estilo'
import type { Arista, Nodo } from './grafo'

/** En la reproducción: lo que aún no ha pasado se apaga, y lo que pasa ahora se resalta. */
export type EstadoPieza = 'normal' | 'apagado' | 'ahora'

export interface DatosNodo extends Record<string, unknown> {
  nodo?: Nodo
  estado: EstadoPieza
  elegido: boolean
  /** El atacante ya actúa en él en el momento que se mira (solo equipos). */
  tomado?: boolean
  pasos?: readonly number[]
  marcas?: readonly Marca[]
}
export interface DatosArista extends Record<string, unknown> {
  arista: Arista
  trazo: Trazo
  estado: EstadoPieza
  elegida: boolean
  conTexto: boolean
}
export type NodoFlujo = Node<DatosNodo>
export type AristaFlujo = Edge<DatosArista, 'relacion'>

const ASA = 'pointer-events-none !size-px !min-h-0 !min-w-0 !border-0 !bg-transparent !opacity-0'
function Asas() {
  return (
    <>
      <Handle type="target" position={Position.Left} isConnectable={false} className={ASA} />
      <Handle type="source" position={Position.Right} isConnectable={false} className={ASA} />
    </>
  )
}

/** El número de cada paso: el orden en que se lee el ataque. */
function Pasos({ pasos, ahora }: { pasos?: readonly number[]; ahora: boolean }) {
  if (!pasos?.length) return null
  return (
    // Si hay varios, crecen hacia fuera: así no tapan el texto de la pieza.
    <span className="absolute -top-2 right-[calc(100%-0.65rem)] flex gap-0.5" aria-hidden>
      {pasos.map((n) => (
        <span key={n} className={cn('cifra flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1 text-xs font-semibold', ahora ? 'bg-acento text-sobre-acento' : 'bg-primario text-fondo')}>
          {n}
        </span>
      ))}
    </span>
  )
}

function Marco({ data, className, children }: { data: DatosNodo; className: string; children: ReactNode }) {
  return (
    <div
      className={cn(
        'relative h-full w-full transition-opacity duration-300 motion-reduce:transition-none',
        className,
        data.estado === 'apagado' && 'opacity-20',
        data.estado === 'ahora' && 'ring-2 ring-acento ring-offset-2 ring-offset-superficie-alterna',
        data.elegido && 'ring-2 ring-acento ring-offset-1 ring-offset-superficie-alterna',
      )}
    >
      {children}
      <Pasos pasos={data.pasos} ahora={data.estado === 'ahora'} />
      <Asas />
    </div>
  )
}

export const PiezaEquipo = memo(function PiezaEquipo({ data }: NodeProps<NodoFlujo>) {
  const { nodo, tomado, elegido } = data
  if (nodo?.tipo !== 'equipo') return null
  const { equipo } = nodo
  const Icono = !equipo.vigilado ? MonitorOff : equipo.papel === 'controlador' ? Server : Monitor
  return (
    <div className={cn('relative h-full w-full rounded-xl border bg-superficie-alterna', elegido ? 'border-acento ring-1 ring-acento' : 'border-borde')}>
      <div className={cn('absolute inset-y-0 left-0 rounded-l-[11px] border-r px-2.5 py-1.5 transition-colors duration-300', tomado ? 'border-peligro/20 bg-peligro-suave/60' : 'border-borde bg-superficie')} style={{ width: MEDIDAS.etiqueta }}>
        {/* De lejos no se lee: lo sustituye una etiqueta a tamaño fijo (`NombresFijos`). */}
        <p className="flex items-center gap-1.5 text-sm font-semibold in-[.sin-nombres]:invisible">
          <Icono className={cn('size-4 shrink-0', tomado ? 'text-peligro' : 'text-texto-suave')} aria-hidden />
          <span className="truncate">{nodo.titulo}</span>
        </p>
        <p className={cn('text-xs whitespace-nowrap in-[.sin-nombres]:invisible', tomado ? 'text-peligro' : 'text-texto-suave')}>{tomado && nodo.tomadoDesde !== undefined ? `Tomado a las ${horaCorta(nodo.tomadoDesde)}` : !equipo.vigilado ? 'Sin vigilar' : equipo.papel === 'controlador' ? 'Controlador' : 'Puesto'}</p>
      </div>
      <Asas />
    </div>
  )
})

export const PiezaFuera = memo(function PiezaFuera() {
  return (
    <div className="relative h-full w-full rounded-xl border border-dashed border-borde-discontinuo">
      <p className="absolute inset-y-0 left-0 flex items-center px-2.5 text-sm font-medium text-texto-suave" style={{ width: MEDIDAS.etiqueta }}>
        Fuera de la red
      </p>
      <Asas />
    </div>
  )
})

export const PiezaEje = memo(function PiezaEje({ data }: NodeProps<NodoFlujo>) {
  return (
    <div className="pointer-events-none relative h-full w-full" aria-hidden>
      {data.marcas?.map((m) => (
        <span key={`${m.x}`} className={cn('cifra absolute top-1 text-xs whitespace-nowrap', m.hueco ? 'text-texto-suave/80 italic' : 'font-medium text-texto-suave')} style={{ left: m.x }}>
          {m.texto}
        </span>
      ))}
    </div>
  )
})

export const PiezaHecho = memo(function PiezaHecho({ data }: NodeProps<NodoFlujo>) {
  const { nodo } = data
  if (nodo?.tipo !== 'hecho') return null
  const Icono = ICONO_TEMA[nodo.tema]
  const otros = new Set(nodo.momentos.map((m) => m.frase)).size - 1
  return (
    <Marco data={data} className="flex flex-col justify-center gap-1 rounded-lg border border-borde bg-superficie px-2 shadow-tarjeta">
      <span className="flex items-center gap-1.5">
        <span className={cn('flex size-5 shrink-0 items-center justify-center rounded', TINTE_NIVEL[nodo.nivel ?? 'ninguno'])} title={nodo.nivel ? `Regla de nivel ${NOMBRE_NIVEL[nodo.nivel].toLowerCase()}` : 'Sin regla: lo usa la correlación'}>
          <Icono className="size-3.5" aria-hidden />
        </span>
        <span className="cifra text-xs text-texto-suave">
          {hora(nodo.ms!)}
          {nodo.veces > 1 ? `, ${nodo.veces} veces` : otros > 0 ? ` y ${otros} más` : ''}
        </span>
      </span>
      <span className="line-clamp-2 text-xs leading-[1.28] font-medium break-words">{nodo.titulo}</span>
    </Marco>
  )
})

export const PiezaPrograma = memo(function PiezaPrograma({ data }: NodeProps<NodoFlujo>) {
  const { nodo } = data
  if (nodo?.tipo !== 'programa') return null
  return (
    <Marco data={data} className="flex items-center gap-1.5 rounded-full border border-fund-observado/45 bg-superficie px-2.5 shadow-tarjeta">
      <Terminal className="size-3.5 shrink-0 text-texto-suave" aria-hidden />
      <span className="font-mono text-xs font-medium whitespace-nowrap">{nodo.titulo}</span>
      <span className="cifra text-xs whitespace-nowrap text-texto-suave">{servicioCorto(nodo.conexiones)}</span>
    </Marco>
  )
})

export const PiezaCuenta = memo(function PiezaCuenta({ data }: NodeProps<NodoFlujo>) {
  const { nodo } = data
  if (nodo?.tipo !== 'cuenta') return null
  return (
    <Marco data={data} className="flex items-center gap-1.5 rounded-full border border-borde bg-superficie px-2">
      <UserRound className="size-3.5 shrink-0 text-texto-suave" aria-hidden />
      <span className="truncate text-xs font-medium">{nodo.titulo}</span>
    </Marco>
  )
})

export const PiezaIncidente = memo(function PiezaIncidente({ data }: NodeProps<NodoFlujo>) {
  const { nodo } = data
  if (nodo?.tipo !== 'incidente') return null
  return (
    <Marco data={data} className="flex items-center gap-1.5 rounded-md border border-dashed border-fund-inferido/60 bg-superficie px-2 text-fund-inferido">
      <Layers className="size-3.5 shrink-0" aria-hidden />
      <span className="truncate text-xs font-medium" title={nodo.titulo}>
        {NOMBRE_PATRON[nodo.patron]}
      </span>
    </Marco>
  )
})

export const PiezaDireccion = memo(function PiezaDireccion({ data }: NodeProps<NodoFlujo>) {
  const { nodo } = data
  if (nodo?.tipo !== 'exterior') return null
  return (
    <Marco data={data} className="flex items-center gap-1.5 rounded-full border border-peligro/35 bg-peligro-suave px-2.5 text-peligro">
      <Globe className="size-3.5 shrink-0" aria-hidden />
      <span className="font-mono text-xs font-medium whitespace-nowrap">{nodo.titulo}</span>
    </Marco>
  )
})

export const PiezaPosible = memo(function PiezaPosible({ data }: NodeProps<NodoFlujo>) {
  const { nodo } = data
  if (nodo?.tipo !== 'posible') return null
  return (
    <Marco data={data} className="flex items-center gap-1.5 rounded-full border border-dotted border-fund-hipotesis bg-superficie px-2.5 text-fund-hipotesis">
      <CircleHelp className="size-3.5 shrink-0" aria-hidden />
      <span className="truncate text-xs font-medium">{nodo.titulo}</span>
    </Marco>
  )
})

const GROSOR: Partial<Record<Arista['relacion'], number>> = { conexion: 2.2, exterior: 1.8, hipotesis: 2, dominio: 1.2, evidencia: 1.2 }

export const PiezaRelacion = memo(function PiezaRelacion({ id, data, markerEnd }: EdgeProps<AristaFlujo>) {
  if (!data) return null
  const { arista, trazo, estado, elegida, conTexto } = data
  const estilo = ESTILO_FUNDAMENTO[arista.fundamento]
  const Icono = estilo.icono
  const color = arista.relacion === 'exterior' ? 'var(--peligro)' : arista.relacion === 'dominio' ? 'var(--borde-fuerte)' : estilo.color
  const grosor = GROSOR[arista.relacion] ?? 1.4
  return (
    // Al recolocarse el grafo, el trazo nuevo entra cuando las piezas ya han llegado a su sitio.
    <g key={trazo.camino} className="aparece-trazo">
      <BaseEdge
        id={id}
        path={trazo.camino}
        markerEnd={markerEnd}
        interactionWidth={16}
        style={{ stroke: color, strokeWidth: elegida || estado === 'ahora' ? grosor + 1.2 : grosor, strokeDasharray: estilo.trazo, strokeLinecap: 'round', opacity: estado === 'apagado' ? 0.12 : 1, transition: 'opacity 300ms' }}
      />
      {/* El tramo del paso actual se dibuja en el sentido del ataque. */}
      {estado === 'ahora' && <path d={trazo.camino} pathLength={1} className="trazo-avance" style={{ stroke: color }} aria-hidden />}
      {conTexto && (
        <EdgeLabelRenderer>
          <span
            className="nodrag nopan pointer-events-none absolute z-10 flex items-center gap-1 rounded-full border bg-superficie px-2 py-0.5 text-xs font-medium whitespace-nowrap text-texto shadow-tarjeta"
            style={{ transform: `translate(-50%, -50%) translate(${trazo.x}px, ${trazo.y}px)`, borderColor: color }}
          >
            <Icono className="size-3 shrink-0" style={{ color }} aria-hidden />
            {arista.titulo}
          </span>
        </EdgeLabelRenderer>
      )}
    </g>
  )
})
