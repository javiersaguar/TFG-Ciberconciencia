/** A la derecha del grafo: la secuencia del ataque para recorrerla, o la lista de todo lo que hay en él. */
import { ChevronLeft, ChevronRight, Focus, Pause, Play } from 'lucide-react'
import { useEffect, useRef } from 'react'

import { Boton } from '@/componentes/Boton'
import { Segmentos } from '@/componentes/Segmentos'
import { hora } from '@/dominio/texto'
import { desplazarDentro } from '@/lib/desplazar'
import { cn } from '@/lib/utils'

import { ESTILO_FUNDAMENTO } from './estilo'
import type { Arista, GrafoAtaque, Hito, Nodo, TipoNodo } from './grafo'
import { NOMBRE_FUNDAMENTO, NOMBRE_RELACION, nombreDe } from './logica'
import type { useReproduccion, Velocidad } from './reproduccion'

const VELOCIDADES: readonly Velocidad[] = [1, 2, 4]
const GRUPO: Record<TipoNodo, string> = {
  hecho: 'Lo que pasó',
  incidente: 'Incidentes',
  equipo: 'Equipos',
  cuenta: 'Cuentas',
  programa: 'Programas que saltan',
  exterior: 'Direcciones de fuera',
  posible: 'Lo que podría pasar',
}
const ORDEN: readonly TipoNodo[] = ['hecho', 'programa', 'incidente', 'equipo', 'cuenta', 'exterior', 'posible']

export type VistaPanel = 'pasos' | 'lista'

interface Props {
  grafo: GrafoAtaque
  hitos: readonly Hito[]
  vista: VistaPanel
  alCambiarVista: (vista: VistaPanel) => void
  /** La última pieza que se ha mirado, para volver a su sitio en la lista. */
  ultima: string | null
  visibles: { nodos: Nodo[]; aristas: Arista[] }
  reproduccion: ReturnType<typeof useReproduccion>
  sigue: boolean
  alSeguir: () => void
  alElegir: (id: string) => void
}

export function PanelAtaque({ grafo, hitos, vista, alCambiarVista, ultima, visibles, reproduccion, sigue, alSeguir, alElegir }: Props) {
  const { paso, enMarcha, velocidad, accion } = reproduccion
  return (
    <section aria-label="Secuencia del ataque" role="group" className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-1.5 p-3 pb-2.5">
        <Boton tono="principal" className="flex-1" onClick={() => accion({ tipo: enMarcha ? 'pausar' : 'reproducir' })}>
          {enMarcha ? <Pause aria-hidden /> : <Play aria-hidden />}
          {enMarcha ? 'Pausar' : 'Reproducir'}
        </Boton>
        <Boton tamano="icono" aria-label="Paso anterior" title="Paso anterior" disabled={paso === 0} onClick={() => accion({ tipo: 'anterior' })}>
          <ChevronLeft aria-hidden />
        </Boton>
        <Boton tamano="icono" aria-label="Paso siguiente" title="Paso siguiente" disabled={paso === hitos.length - 1} onClick={() => accion({ tipo: 'siguiente' })}>
          <ChevronRight aria-hidden />
        </Boton>
        <Boton
          tamano="icono"
          className="cifra text-sm"
          aria-label={`Velocidad ×${velocidad}. Cambiar`}
          title="Velocidad"
          onClick={() => accion({ tipo: 'velocidad', velocidad: VELOCIDADES[(VELOCIDADES.indexOf(velocidad) + 1) % VELOCIDADES.length] })}
        >
          ×{velocidad}
        </Boton>
        <Boton tamano="icono" aria-pressed={sigue} aria-label="Seguir el ataque con la cámara" title="Seguir el ataque con la cámara" onClick={alSeguir} className={cn(sigue && 'border-acento bg-acento-suave text-acento')}>
          <Focus aria-hidden />
        </Boton>
      </div>
      <div className="flex items-center gap-2 px-3 pb-2.5">
        <Segmentos
          etiqueta="Qué se enseña"
          opciones={[
            { valor: 'pasos', texto: 'Pasos', cuenta: hitos.length },
            { valor: 'lista', texto: 'Elementos', cuenta: visibles.nodos.length + visibles.aristas.length },
          ]}
          valor={vista}
          alElegir={alCambiarVista}
          className="flex-1"
        />
        {paso !== null && (
          <Boton tono="sutil" tamano="menor" onClick={() => accion({ tipo: 'verTodo' })}>
            Ver todo
          </Boton>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto border-t border-borde">
        {vista === 'pasos' ? <Pasos hitos={hitos} paso={paso} alIr={(n) => accion({ tipo: 'ir', paso: n })} /> : <Lista grafo={grafo} {...visibles} ultima={ultima} alElegir={alElegir} />}
      </div>
    </section>
  )
}

function Pasos({ hitos, paso, alIr }: { hitos: readonly Hito[]; paso: number | null; alIr: (n: number) => void }) {
  const lista = useRef<HTMLOListElement>(null)
  useEffect(() => {
    const fila = paso === null ? undefined : lista.current?.children[paso]
    if (fila && lista.current?.parentElement) desplazarDentro(lista.current.parentElement, fila as HTMLElement, 6)
  }, [paso])
  return (
    <ol ref={lista} className="p-1.5">
      {hitos.map((h, n) => (
        <li key={h.id}>
          <button
            type="button"
            aria-current={n === paso ? 'step' : undefined}
            onClick={() => alIr(n)}
            className={cn('flex w-full cursor-pointer gap-3 rounded-lg px-2 py-2 text-left', n === paso ? 'bg-acento-suave' : 'hover:bg-superficie-alterna', paso !== null && n > paso && 'opacity-60')}
          >
            <span className={cn('cifra mt-px flex size-5.5 shrink-0 items-center justify-center rounded-full text-xs font-semibold', n === paso ? 'bg-acento text-sobre-acento' : h.hipotesis ? 'border border-dotted border-fund-hipotesis text-fund-hipotesis' : 'bg-superficie-hundida text-texto')}>
              {h.numero}
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-medium break-words">{h.titulo}</span>
              <span className="cifra block text-xs text-texto-suave">
                {h.hipotesis ? 'Nadie lo ha visto' : hora(h.ms)}
                {h.equipo && !h.titulo.includes(h.equipo) && ` en ${h.equipo}`}
              </span>
              {n === paso && h.detalle && <span className="mt-1 block text-sm break-words text-texto-suave">{h.detalle}</span>}
            </span>
          </button>
        </li>
      ))}
    </ol>
  )
}

/** La alternativa al lienzo: todo lo que se ve en él, como lista, para teclado y lector de pantalla. */
function Lista({ grafo, nodos, aristas, ultima, alElegir }: { grafo: GrafoAtaque; nodos: Nodo[]; aristas: Arista[]; ultima: string | null; alElegir: (id: string) => void }) {
  const lista = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!ultima || document.activeElement !== document.body) return
    const boton = [...(lista.current?.querySelectorAll('button') ?? [])].find((b) => b.dataset.id === ultima)
    if (boton && lista.current?.parentElement) desplazarDentro(lista.current.parentElement, boton, 12)
    boton?.focus({ preventScroll: true })
  }, [ultima])
  const fila = 'w-full cursor-pointer rounded-lg px-2 py-1.5 text-left text-sm hover:bg-superficie-alterna'
  return (
    <div ref={lista} className="grid gap-4 p-3">
      {ORDEN.map((tipo) => {
        const suyos = nodos.filter((n) => n.tipo === tipo)
        if (!suyos.length) return null
        return (
          <section key={tipo} aria-label={GRUPO[tipo]}>
            <h3 className="px-2 text-sm">{GRUPO[tipo]}</h3>
            <ul>
              {suyos.map((n) => (
                <li key={n.id}>
                  <button type="button" data-id={n.id} onClick={() => alElegir(n.id)} className={fila}>
                    <span className="break-words">{n.titulo}</span>{' '}
                    {n.tipo !== 'equipo' && n.tipo !== 'exterior' && !n.titulo.includes(n.carril) && <span className="text-texto-suave">en {n.carril}</span>}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
      {aristas.length > 0 && (
        <section aria-label="Relaciones">
          <h3 className="px-2 text-sm">Relaciones</h3>
          <ul>
            {aristas.map((a) => (
              <li key={a.id}>
                <button type="button" data-id={a.id} onClick={() => alElegir(a.id)} className={fila}>
                  <span className="break-words">
                    {nombreDe(grafo, a.origen)} → {nombreDe(grafo, a.destino)}
                  </span>
                  <span className="block text-xs text-texto-suave">
                    {NOMBRE_RELACION[a.relacion]}. <span className={ESTILO_FUNDAMENTO[a.fundamento].tinta}>{NOMBRE_FUNDAMENTO[a.fundamento]}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
