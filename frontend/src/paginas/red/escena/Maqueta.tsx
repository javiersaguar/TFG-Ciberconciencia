/**
 * La red en 3D. Dibuja una `Vista` (la misma que el plano) y nada más: qué momento se mira, qué se elige y qué se cuenta
 * al lado lo decide la página.
 *
 *   <Maqueta vista={vista} capas={TODAS} camara={{ seguir, girar }} elegido={id} alElegir={setId} />
 *
 * Los nombres de los equipos son botones de verdad sobre el lienzo (teclado y lector de pantalla). Sin `alElegir` es una
 * imagen: no se puede mover ni pulsar. Se carga en diferido, porque trae three.js.
 */
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { X } from 'lucide-react'
import { useMemo, useRef, useState, type RefObject } from 'react'
import * as THREE from 'three'

import { useMovimientoReducido } from '@/componentes/datos/useMovimientoReducido'
import { SinWebGL } from '@/componentes/escena/SinWebGL'
import { Vigia } from '@/componentes/escena/Vigia'
import { ASPECTO } from '@/componentes/mapa/estados'
import { useTema } from '@/componentes/tema/useTema'
import { miles } from '@/dominio/texto'
import { cn } from '@/lib/utils'
import type { Vec3 } from '@/paginas/conciencia/maqueta'
import { sinGrafica } from '@/paginas/conciencia/webgl'

import { ALTO_TORRE, claveSitios, colocar, curvaDe, puntoEn, recorridoCable } from '../maqueta'
import { describirSalto, totalDe, type Nodo, type Vista } from '../vista'
import { Camara, type MandoCamara, type Margen } from './Camara'
import { Equipo3D } from './Equipo3D'
import { Luces } from './Luces'
import { leerPaleta } from './paleta'
import { Cable3D, Salto3D } from './Saltos3D'
import { Suelo } from './Suelo'
import { Trafico3D, type Trafico } from './Trafico3D'

export interface Capas {
  alertas: boolean
  conexiones: boolean
  posibles: boolean
}

interface Props {
  vista: Vista
  capas: Capas
  camara: MandoCamara
  margen?: Margen
  /** Rótulos de una línea aunque quepan enteros: para dibujos pequeños. */
  breves?: boolean
  elegido?: string
  alElegir?: (id: string) => void
  /** Se está reproduciendo: lo último se anima. */
  enMarcha?: boolean
  /** Lo que ocurre en este momento, para enseñarlo mientras se reproduce. */
  trafico?: Trafico
  /** El navegador no puede con el 3D. */
  alFallar: () => void
}

/** El titular va arriba, los mandos a la derecha y, si caben, los rótulos a la izquierda de los equipos. */
const MARGEN: Margen = { izquierda: 112, derecha: 64, abajo: 26, arriba: 92 }
const SIN_ROTULOS: Margen = { ...MARGEN, izquierda: 44, abajo: 52 }

export default function Maqueta({ vista, capas, camara, margen, breves, elegido, alElegir, enMarcha = false, trafico, alFallar }: Props) {
  const { tema } = useTema()
  const quieto = useMovimientoReducido()
  const oscuro = tema === 'oscuro'
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `tema` no se usa dentro, pero dice cuándo releer los colores
  const pal = useMemo(() => leerPaleta(), [tema])
  const clave = claveSitios(vista)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- el sitio de cada cosa solo cambia si cambian los equipos
  const colocacion = useMemo(() => colocar(vista), [clave])
  const trazosClave = `${clave}#${vista.saltos.map((s) => s.id).join()}`
  // eslint-disable-next-line react-hooks/exhaustive-deps -- las curvas solo dependen de los equipos y de qué saltos hay
  const curvas = useMemo(() => new Map(vista.saltos.map((s) => [s.id, curvaDe(colocacion, vista, s)])), [colocacion, trazosClave])
  const cablesClave = vista.cables.map((c) => c.id).join()
  // eslint-disable-next-line react-hooks/exhaustive-deps -- ídem con los cables
  const cables = useMemo(() => vista.cables.flatMap((c) => ({ ...c, puntos: recorridoCable(colocacion, ...c.extremos) ?? [] })).filter((c) => c.puntos.length > 0), [colocacion, cablesClave])
  const [bajoRaton, setBajoRaton] = useState<string>()
  const [ligero, setLigero] = useState(sinGrafica)
  const rotulos = useRef(new Map<string, HTMLElement>())

  const visibles = vista.nodos.filter((n) => !n.oculto)
  const saltos = vista.saltos.filter((s) => capas.posibles || s.tipo !== 'posible')
  const escala = ALTO_TORRE / Math.max(1, vista.maximoAlertas)

  const anclas = new Map<string, Ancla>()
  for (const n of visibles) {
    const { rotulo, torre } = colocacion.sitios.get(n.id)!
    anclas.set(n.id, { puntos: rotulo, va: colocacion.rotulosAlLado ? 'izquierda' : 'debajo' })
    const total = totalDe(n.alertas)
    if (torre && capas.alertas && total) anclas.set(`#${n.id}`, { puntos: [[torre[0], torre[1] + total * escala + 0.16, torre[2]]], va: 'encima' })
  }
  for (const s of saltos) {
    const curva = curvas.get(s.id)
    if (s.tipo === 'cortado' && curva) anclas.set(`x${s.id}`, { puntos: [puntoEn(curva, 0.5)], va: 'centro' })
  }
  const registrar = (id: string) => (el: HTMLElement | null) => {
    if (el) rotulos.current.set(id, el)
    else rotulos.current.delete(id)
  }

  const describir = [...visibles.map((n) => `${n.nombre}: ${ASPECTO[n.estado].texto.toLowerCase()}`), ...saltos.map((s) => describirSalto(vista, s))].join('. ')

  return (
    <SinWebGL alFallar={alFallar}>
      <div role="img" aria-label={`Maqueta de la red. ${describir}`} className={cn('absolute inset-0', alElegir ? (bajoRaton ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing') : 'pointer-events-none')}>
        <Canvas
          frameloop={enMarcha && !quieto ? 'always' : 'demand'}
          shadows={ligero ? false : { type: THREE.PCFShadowMap }}
          dpr={ligero ? 1 : [1, 1.75]}
          camera={{ fov: 27, near: 0.5, far: 220, position: [-14, 32, 33] }}
          gl={{ antialias: true, alpha: true, toneMapping: THREE.NeutralToneMapping }}
          onCreated={({ gl }) => gl.domElement.addEventListener('webglcontextlost', alFallar, { once: true })}
          onPointerMissed={() => setBajoRaton(undefined)}
        >
          <Luces pal={pal} oscuro={oscuro} ligero={ligero} contorno={colocacion.contorno} />
          <Suelo plataformas={colocacion.plataformas} pal={pal} oscuro={oscuro} />
          {visibles.map((n) => (
            <group
              key={n.id}
              onClick={(e) => {
                e.stopPropagation()
                alElegir?.(n.id)
              }}
              onPointerOver={(e) => {
                e.stopPropagation()
                setBajoRaton(n.id)
              }}
              onPointerOut={() => setBajoRaton(undefined)}
            >
              <Equipo3D nodo={n} sitio={colocacion.sitios.get(n.id)!} maximo={vista.maximoAlertas} conAlertas={capas.alertas} senalado={elegido === n.id || bajoRaton === n.id} pal={pal} oscuro={oscuro} quieto={quieto} />
            </group>
          ))}
          {capas.conexiones && cables.map((c) => <Cable3D key={c.id} puntos={c.puntos} pal={pal} tono={!elegido ? 'normal' : c.extremos.includes(elegido) ? 'elegido' : 'atenuado'} />)}
          {saltos.map((s) => {
            const curva = curvas.get(s.id)
            return curva && <Salto3D key={s.id} salto={s} curva={curva} pal={pal} atenuado={Boolean(elegido) && s.origen !== elegido && s.destino !== elegido} vivo={s.ultimo && enMarcha && !quieto} quieto={quieto} />
          })}
          {trafico && enMarcha && !quieto && <Trafico3D trafico={trafico} colocacion={colocacion} conCables={capas.conexiones} conAlertas={capas.alertas} pal={pal} />}
          <Camara colocacion={colocacion} mando={camara} foco={vista.foco} elegido={elegido} margen={margen ?? (colocacion.rotulosAlLado ? MARGEN : SIN_ROTULOS)} libre={Boolean(alElegir)} quieto={quieto} />
          <Proyector anclas={anclas} rotulos={rotulos} />
          {!ligero && <Vigia activo={enMarcha || camara.girar} alLento={() => setLigero(true)} />}
        </Canvas>
      </div>
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {visibles.map((n) => (
          <Rotulo key={n.id} ref={registrar(n.id)} n={n} breve={breves || !colocacion.rotulosAlLado} senalado={elegido === n.id || bajoRaton === n.id} alElegir={alElegir} alPasar={setBajoRaton} />
        ))}
        {[...anclas.keys()].map((id) =>
          id.startsWith('#') ? (
            <span key={id} ref={registrar(id)} className="cifra absolute top-0 left-0 text-xs font-semibold text-texto" style={OCULTO} aria-hidden>
              {miles(totalDe(visibles.find((n) => `#${n.id}` === id)?.alertas))}
            </span>
          ) : id.startsWith('x') && !visibles.some((n) => n.id === id) ? (
            <span key={id} ref={registrar(id)} className="absolute top-0 left-0 flex size-5 items-center justify-center rounded-full border border-borde-fuerte bg-superficie text-texto-suave" style={OCULTO} aria-hidden>
              <X className="size-3.5" strokeWidth={2.4} />
            </span>
          ) : null,
        )}
      </div>
    </SinWebGL>
  )
}

/** Hasta que se proyecta por primera vez no se sabe dónde va. */
const OCULTO = { visibility: 'hidden' } as const

interface PropsRotulo {
  n: Nodo
  /** En una línea: el estado se dice con su icono, y la leyenda lo explica. */
  breve: boolean
  senalado: boolean
  alElegir?: (id: string) => void
  alPasar: (id: string | undefined) => void
  ref: (el: HTMLElement | null) => void
}

function Rotulo({ n, breve, senalado, alElegir, alPasar, ref }: PropsRotulo) {
  const { icono: Icono, texto, tinta } = ASPECTO[n.estado]
  const callado = n.estado === 'normal' || n.nombre === texto
  const dentro = breve ? (
    <span className="flex items-center gap-1 text-xs leading-tight font-semibold text-texto">
      {Icono && <Icono className={cn('size-3.5 shrink-0', tinta)} strokeWidth={2.2} aria-hidden />}
      {n.nombre}
      <span className="sr-only">{texto}</span>
    </span>
  ) : (
    <>
      <span className="block text-sm leading-tight font-semibold text-texto">{n.nombre}</span>
      <span className={cn('flex items-center justify-center gap-1 text-xs leading-tight font-medium', tinta, callado && 'sr-only')}>
        {Icono && <Icono className="size-3 shrink-0" strokeWidth={2.2} aria-hidden />}
        {texto}
      </span>
    </>
  )
  const clase = cn('absolute top-0 left-0 rounded-lg border bg-superficie/92 px-2 py-1 text-center whitespace-nowrap shadow-tarjeta', senalado ? 'border-acento' : 'border-borde')
  if (!alElegir) {
    return (
      <span ref={ref} className={clase} style={OCULTO} aria-hidden>
        {dentro}
      </span>
    )
  }
  return (
    <button ref={ref} type="button" className={cn(clase, 'pointer-events-auto cursor-pointer')} style={OCULTO} aria-pressed={senalado} onClick={() => alElegir(n.id)} onPointerEnter={() => alPasar(n.id)} onPointerLeave={() => alPasar(undefined)}>
      {dentro}
    </button>
  )
}

interface Ancla {
  /** Los sitios posibles: gana el que queda más a la izquierda o, si va debajo, el que queda más abajo. */
  puntos: readonly Vec3[]
  /** Dónde queda el rótulo respecto a su punto. Los que van a la izquierda o debajo se apartan si chocan. */
  va: 'izquierda' | 'debajo' | 'encima' | 'centro'
}

/** Lleva cada rótulo a su sitio en la pantalla, sin pasar por React en cada fotograma. */
function Proyector({ anclas, rotulos }: { anclas: ReadonlyMap<string, Ancla>; rotulos: RefObject<Map<string, HTMLElement>> }) {
  const { camera, size } = useThree()
  const v = useMemo(() => new THREE.Vector3(), [])
  useFrame(() => {
    const cajas: { el: HTMLElement; x: number; y: number; ancho: number; alto: number }[] = []
    const cifras: { x: number; y: number; ancho: number; alto: number }[] = []
    for (const [id, { puntos, va }] of anclas) {
      const el = rotulos.current.get(id)
      if (!el) continue
      const [x, y, z] = puntos
        .map((p) => {
          v.set(...p).project(camera)
          return [((v.x + 1) / 2) * size.width, ((1 - v.y) / 2) * size.height, v.z] as const
        })
        .reduce((a, b) => (va === 'debajo' ? (b[1] > a[1] ? b : a) : b[0] < a[0] ? b : a))
      const fuera = z > 1 || x < -8 || y < -8 || x > size.width + 8 || y > size.height + 8
      el.style.visibility = fuera ? 'hidden' : 'visible'
      if (fuera) continue
      const [ancho, alto] = [el.offsetWidth, el.offsetHeight]
      if (va === 'izquierda') cajas.push({ el, x: x - ancho - 4, y: y - alto / 2, ancho, alto })
      else if (va === 'debajo') cajas.push({ el, x: x - ancho / 2, y, ancho, alto })
      else {
        el.style.transform = `translate(${x}px, ${y}px) translate(-50%, ${va === 'encima' ? '-100%' : '-50%'})`
        if (va === 'encima') cifras.push({ x: x - ancho / 2, y: y - alto, ancho, alto })
      }
    }
    // Un nombre no tapa la cifra de la columna de al lado: sube, y sube más cuanto más la pisa, para no dar un salto al girar.
    for (const c of cajas) {
      for (const n of cifras) {
        const encima = Math.min(c.x + c.ancho, n.x + n.ancho) - Math.max(c.x, n.x) + 3
        const falta = c.y + c.alto + 3 - n.y
        if (encima > 0 && falta > 0 && c.y < n.y + n.alto + 3) c.y -= Math.min(falta, encima * 2)
      }
    }
    cajas.sort((a, b) => a.y - b.y)
    cajas.forEach((c, i) => {
      for (const otra of cajas.slice(0, i)) {
        const pisa = c.x < otra.x + otra.ancho + 3 && otra.x < c.x + c.ancho + 3 && c.y < otra.y + otra.alto + 3
        if (pisa) c.y = otra.y + otra.alto + 3
      }
      c.el.style.transform = `translate(${Math.min(Math.max(c.x, 4), size.width - c.ancho - 4)}px, ${Math.min(c.y, size.height - c.alto - 4)}px)`
    })
  })
  return null
}
