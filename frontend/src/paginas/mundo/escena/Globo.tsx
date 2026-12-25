/**
 * El mundo en 3D. Dibuja una `VistaMundo` (la misma que el mapa) y nada más: qué se mira y qué se cuenta al lado lo
 * decide la página. Los nombres de las ciudades son del documento, no del lienzo, y se esconden al pasar por detrás.
 *
 * Se carga en diferido, porque trae three.js.
 */
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import * as THREE from 'three'

import { useMovimientoReducido } from '@/componentes/datos/useMovimientoReducido'
import { SinWebGL } from '@/componentes/escena/SinWebGL'
import { useTema } from '@/componentes/tema/useTema'
import { aEsfera, arcoGeodesico, type Vec3 } from '@/componentes/tierra/esfera'
import { IluminacionGlobo } from '@/componentes/tierra/IluminacionGlobo'
import { Tierra3D } from '@/componentes/tierra/Tierra3D'
import { cn } from '@/lib/utils'

import type { Encuadre } from '../encuadres'
import { pintarPaises } from '../paises'
import { Rotulo } from '../Rotulo'
import { anchoDe, colocar, porOrden, SEPARACION, type PorColocar } from '../rotulos'
import { describirMundo, type Sitio, type VistaMundo } from '../vista'
import { CamaraGlobo, type OrdenGlobo } from './CamaraGlobo'
import { aEscala, altoDe } from './medida'
import { leerPaleta, type PaletaMundo } from './paleta'
import { Sitio3D } from './Sitio3D'
import { Traza3D } from './Traza3D'

interface Props {
  vista: VistaMundo
  /** El reloj del flujo, que avanza en cada fotograma. */
  reloj: RefObject<number>
  enMarcha: boolean
  girar: boolean
  encuadre?: Encuadre
  orden?: OrdenGlobo
  elegida?: string
  alElegir: (id: string) => void
  /** El navegador no puede con el 3D. */
  alFallar: () => void
}

export default function Globo({ vista, reloj, enMarcha, girar, encuadre, orden, elegida, alElegir, alFallar }: Props) {
  const { tema } = useTema()
  const quieto = useMovimientoReducido()
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `tema` no se usa dentro, pero dice cuándo releer los colores
  const pal = useMemo(() => leerPaleta(), [tema])
  const [bajoRaton, setBajoRaton] = useState<string>()
  const rotulos = useRef(new Map<string, HTMLElement>())
  const registrar = (id: string) => (el: HTMLElement | null) => {
    if (el) rotulos.current.set(id, el)
    else rotulos.current.delete(id)
  }
  const mirada = vista.trazas.find((t) => t.id === elegida)
  const extremos = mirada ? [mirada.desde.id, mirada.hasta.id] : []
  const ultima = vista.trazas.find((t) => t.ultima && t.tono === 'ataque')
  const nombrados = porOrden(vista.sitios)
  const cortadas = vista.trazas.filter((t) => t.tono === 'cortada')

  const anclas = new Map<string, Ancla>([
    ...nombrados.map((s): [string, Ancla] => [s.id, { suelo: aEsfera(s.lat, s.lon), alto: altoDe(s, vista.maximo), sitio: s }]),
    ...cortadas.map((t): [string, Ancla] => [`x${t.id}`, { suelo: arcoGeodesico(t.desde, t.hasta, 2)[1], alto: 0 }]),
  ])
  const seMueve = !quieto && (enMarcha || (girar && !encuadre))

  return (
    <SinWebGL alFallar={alFallar}>
      <div role="img" aria-label={describirMundo(vista)} className={cn('absolute inset-0', bajoRaton ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing')}>
        <Canvas
          frameloop={seMueve ? 'always' : 'demand'}
          dpr={[1, 1.75]}
          camera={{ fov: 28, near: 0.1, far: 60, position: [0, 0, 6] }}
          gl={{ antialias: true, alpha: true, toneMapping: THREE.NeutralToneMapping }}
          onCreated={({ gl }) => gl.domElement.addEventListener('webglcontextlost', alFallar, { once: true })}
        >
          <IluminacionGlobo oscuro={tema === 'oscuro'} />
          <Tierra3D pal={pal} oscuro={tema === 'oscuro'} />
          <Iluminados codigos={vista.iluminados} pal={pal} />
          {vista.sitios.map((s) => (
            <Sitio3D key={s.id} sitio={s} maximo={vista.maximo} senalado={extremos.includes(s.id)} late={enMarcha && (ultima?.desde.id === s.id || ultima?.hasta.id === s.id)} pal={pal} quieto={quieto} />
          ))}
          {vista.trazas.map((t) => (
            <Traza3D key={t.id} traza={t} pal={pal} elegida={t.id === elegida || t.id === bajoRaton} atenuada={Boolean(mirada) && t.id !== elegida} reloj={reloj} enMarcha={enMarcha} quieto={quieto} alElegir={alElegir} alSenalar={setBajoRaton} />
          ))}
          <CamaraGlobo girar={girar} encuadre={encuadre} orden={orden} quieto={quieto} />
          <Proyector anclas={anclas} rotulos={rotulos} />
          <AlCambiar que={vista} />
        </Canvas>
      </div>
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        {nombrados.map((s) => (
          <Rotulo key={s.id} sitio={s} ref={registrar(s.id)} className="transition-opacity duration-150" style={OCULTO} />
        ))}
        {cortadas.map((t) => (
          <span key={t.id} ref={registrar(`x${t.id}`)} className="absolute top-0 left-0 flex size-5 items-center justify-center rounded-full border border-borde-fuerte bg-superficie text-texto-suave" style={OCULTO}>
            <X className="size-3.5" strokeWidth={2.4} />
          </span>
        ))}
      </div>
    </SinWebGL>
  )
}

/** Hasta que se proyecta por primera vez no se sabe dónde va. */
const OCULTO = { opacity: 0 } as const

/** Los países de lo que se mira, en una capa transparente a ras de suelo. */
function Iluminados({ codigos, pal }: { codigos: readonly string[]; pal: PaletaMundo }) {
  const clave = [...new Set(codigos)].sort().join()
  const textura = useMemo(() => {
    if (!clave) return null
    const lienzo = document.createElement('canvas')
    lienzo.width = 2048
    lienzo.height = 1024
    const ctx = lienzo.getContext('2d')
    if (!ctx) return null
    pintarPaises(ctx, lienzo.width, clave.split(','), pal.acento)
    const t = new THREE.CanvasTexture(lienzo)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    return t
  }, [clave, pal])
  useEffect(() => () => textura?.dispose(), [textura])
  if (!textura) return null
  return (
    // La misma orientación que la Tierra: el meridiano 0 hacia +z.
    <mesh rotation={[0, -Math.PI / 2, 0]} renderOrder={1}>
      <sphereGeometry args={[1.0006, 128, 96]} />
      <meshBasicMaterial map={textura} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  )
}

interface Ancla {
  /** El sitio en la superficie: si queda detrás del globo, el rótulo se esconde. */
  suelo: Vec3
  /** Cuánto se levanta el rótulo, en píxeles. */
  alto: number
  /** De qué sitio es el nombre. Sin él, es una marca que va centrada en su punto. */
  sitio?: Sitio
}

/** Lleva cada rótulo a su sitio en la pantalla, sin pasar por React en cada fotograma. */
function Proyector({ anclas, rotulos }: { anclas: ReadonlyMap<string, Ancla>; rotulos: RefObject<Map<string, HTMLElement>> }) {
  const { camera, size } = useThree()
  const v = useMemo(() => new THREE.Vector3(), [])
  const n = useMemo(() => new THREE.Vector3(), [])
  useFrame(() => {
    // Lo que se ve de una esfera acaba donde la mirada la roza: a más distancia, más se ve.
    const horizonte = 1 / camera.position.length()
    const nombres: (PorColocar & { opacidad: number })[] = []
    for (const [id, { suelo, alto, sitio }] of anclas) {
      const el = rotulos.current.get(id)
      if (!el) continue
      const cara = n.set(...suelo).normalize().dot(v.copy(camera.position).normalize())
      v.set(...suelo).addScaledVector(n, alto * aEscala(suelo, camera, size.height)).project(camera)
      const [x, y] = [((v.x + 1) / 2) * size.width, ((1 - v.y) / 2) * size.height]
      const fuera = x < 0 || y < 0 || x > size.width || y > size.height
      const opacidad = fuera ? 0 : Math.max(0, Math.min(1, (cara - horizonte + 0.03) / 0.09))
      if (sitio) {
        const { lado } = sitio.rotulo!
        el.style.transform = `translate(${x}px, ${y}px) translate(${lado === 'derecha' ? `${SEPARACION}px` : `calc(-100% - ${SEPARACION}px)`}, -50%)`
        nombres.push({ id, x, y, ancho: anchoDe(sitio, size.width), lado, opacidad })
      } else {
        el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`
        el.style.opacity = String(opacidad)
      }
    }
    // Los nombres no cambian de lado mientras el globo gira: si dos se juntan, se queda el más importante.
    const caben = colocar(nombres.filter((r) => r.opacidad > 0))
    for (const r of nombres) rotulos.current.get(r.id)!.style.opacity = caben.has(r.id) ? String(r.opacidad) : '0'
  })
  return null
}

/** Con el lienzo en reposo, un fotograma cada vez que cambia lo que hay que dibujar. */
function AlCambiar({ que }: { que: unknown }) {
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => invalidate(), [que, invalidate])
  return null
}
