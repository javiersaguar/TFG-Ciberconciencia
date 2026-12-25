/**
 * La rueda de ATT&CK en 3D: una cuña por táctica, un asiento por técnica y una columna en las que se han visto. En el
 * centro, con quién se compara, unido a las técnicas que comparten. Qué se marca lo decide la página (`VistaRueda`).
 *
 * Los nombres son del documento, no del lienzo. Se carga en diferido, porque trae three.js.
 */
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import * as THREE from 'three'

import { useMovimientoReducido } from '@/componentes/datos/useMovimientoReducido'
import { SinWebGL } from '@/componentes/escena/SinWebGL'
import { Vigia } from '@/componentes/escena/Vigia'
import { useTema } from '@/componentes/tema/useTema'
import { cn } from '@/lib/utils'
import type { Vec3 } from '@/paginas/conciencia/maqueta'
import { sinGrafica } from '@/paginas/conciencia/webgl'
import { Camara, type Encuadrable, type MandoCamara, type Margen } from '@/paginas/red/escena/Camara'
import { sombra } from '@/paginas/red/escena/formas'
import { Luces } from '@/paginas/red/escena/Luces'
import { leerPaleta, type PaletaRed } from '@/paginas/red/escena/paleta'
import { useAparicion } from '@/paginas/red/escena/suave'

import { CALLE, medio, punto, RADIO, sitiosNombres, type Asiento, type Rueda, type Sector } from '../rueda'
import { altura, describirRueda, TIPOS, type VistaRueda } from '../vista'
import { DATOS, Piezas } from './Piezas'

interface Props {
  rueda: Rueda
  vista: VistaRueda
  /** Lo que se vio en todo el ataque: los nombres del borde esquivan esas columnas desde el principio. */
  todas: ReadonlyMap<string, unknown>
  /** Las alertas de la técnica que más tiene en todo el ataque: la escala no cambia con el tiempo. */
  maximo: number
  nombre: (tecnica: string) => string
  elegida?: string
  /** La táctica a la que se ha acercado la cámara. */
  tactica?: string
  /** Los nombres cortos: para dibujos estrechos. */
  breves: boolean
  mando: MandoCamara
  alElegir: (tecnica: string) => void
  alAcercarse: (tactica: string) => void
  alFallar: () => void
}

/** Dónde queda la cara de arriba de las cuñas. */
const SUELO = 0.26
const PLAZA = 0.5
/** Lo que mide la columna más alta. */
const COLUMNA = 2.7

/** Los nombres de las tácticas, y encima el titular y debajo la leyenda, que no deben pisarlos. */
const MARGEN: Margen = { izquierda: 148, derecha: 148, abajo: 74, arriba: 124 }
const BREVE: Margen = { izquierda: 84, derecha: 84, abajo: 78, arriba: 126 }

export default function Rueda3D({ rueda, vista, todas, maximo, nombre, elegida, tactica, breves, mando, alElegir, alAcercarse, alFallar }: Props) {
  const { tema } = useTema()
  const quieto = useMovimientoReducido()
  const oscuro = tema === 'oscuro'
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `tema` no se usa dentro, pero dice cuándo releer los colores
  const pal = useMemo(() => leerPaleta(), [tema])
  const [ligero, setLigero] = useState(sinGrafica)
  const [bajoRaton, setBajoRaton] = useState<string>()
  const rotulos = useRef(new Map<string, HTMLElement>())
  const colocacion = useMemo(() => encuadrable(rueda), [rueda])
  const nombres = useMemo(() => sitiosNombres(rueda.sectores, [...todas.keys()].map((id) => rueda.sitio.get(id)!)), [rueda, todas])
  const metas = useMemo(() => medir(rueda, vista, maximo), [rueda, vista, maximo])
  const tonos = useMemo(() => [pal['maqueta-metal-claro'], pal.acento] as const, [pal])
  const [columna, disco, aro] = [useGeometria(crearColumna), useGeometria(crearDisco), useGeometria(crearAro)]
  const cimas = useMemo(() => new Map([...vista.marcas].map(([id, m]) => [id, SUELO + (m.alertas ? altura(m.alertas, maximo) * COLUMNA : 0.1)])), [vista, maximo])

  // De cerca se leen los nombres de lo que hay marcado en esa cuña; desde lejos, solo el de lo que se señala.
  const senaladas = [...new Set([elegida, bajoRaton].filter((id) => id !== undefined))]
  const deCerca = tactica ? [...vista.marcas].filter(([id]) => rueda.sitio.get(id)?.tactica === tactica && !senaladas.includes(id)).sort(([, a], [, b]) => TIPOS.indexOf(a.tipo) - TIPOS.indexOf(b.tipo) || b.alertas - a.alertas) : []
  const encima = (id: string): Ancla => {
    const { x, z } = rueda.sitio.get(id)!
    return { id, punto: [x, (cimas.get(id) ?? SUELO) + 0.12, z], va: 'encima' }
  }
  const anclas: Ancla[] = [
    ...senaladas.map(encima),
    { id: 'centro', punto: [0, PLAZA + 0.1, 0], va: 'centro' },
    ...deCerca.map(([id]) => encima(id)),
    ...rueda.sectores
      .map((s) => ({ s, vistas: vistasEn(rueda, vista, s) }))
      .sort((a, b) => Math.sign(b.vistas) - Math.sign(a.vistas) || b.s.total - a.s.total)
      .map(({ s }): Ancla => {
        const { x, z } = nombres.get(s.clave)!
        return { id: s.clave, punto: [x, SUELO, z], va: 'fuera' }
      }),
  ]

  const registrar = (id: string) => (el: HTMLElement | null) => {
    if (el) rotulos.current.set(id, el)
    else rotulos.current.delete(id)
  }

  return (
    <SinWebGL alFallar={alFallar}>
      <div role="img" aria-label={describirRueda(vista)} className={cn('absolute inset-0', bajoRaton ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing')}>
        <Canvas
          frameloop="demand"
          shadows={ligero ? false : { type: THREE.PCFShadowMap }}
          dpr={ligero ? 1 : [1, 1.75]}
          camera={{ fov: 27, near: 0.5, far: 220, position: [0, 34, 34] }}
          gl={{ antialias: true, alpha: true, toneMapping: THREE.NeutralToneMapping }}
          onCreated={({ gl }) => gl.domElement.addEventListener('webglcontextlost', alFallar, { once: true })}
        >
          <Luces pal={pal} oscuro={oscuro} ligero={ligero} contorno={colocacion.contorno} />
          <Suelo pal={pal} oscuro={oscuro} />
          {rueda.sectores.map((s) => (
            <Cuna key={s.clave} sector={s} pal={pal} />
          ))}
          <Plaza pal={pal} />
          <Asientos asientos={rueda.asientos} pal={pal} oscuro={oscuro} alElegir={alElegir} alSenalar={setBajoRaton} />
          <Piezas geometria={disco} asientos={rueda.asientos} metas={metas.con_regla} oleada={vista.centro.titulo} y={SUELO} quieto={quieto}>
            <meshStandardMaterial color={pal.texto} roughness={0.55} />
          </Piezas>
          <Piezas geometria={aro} asientos={rueda.asientos} metas={metas.sin_regla} oleada={vista.centro.titulo} y={SUELO + 0.05} quieto={quieto}>
            <meshStandardMaterial color={pal['relleno-media']} emissive={pal['relleno-media']} emissiveIntensity={0.35} roughness={0.5} />
          </Piezas>
          <Piezas geometria={columna} asientos={rueda.asientos} metas={metas.columnas} y={SUELO} tonos={tonos} quieto={quieto} sombra={!ligero} alElegir={alElegir} alSenalar={setBajoRaton}>
            <meshStandardMaterial roughness={0.42} />
          </Piezas>
          {vista.hilos.map((id, i) => (
            <Hilo key={`${vista.centro.titulo} ${id}`} sitio={rueda.sitio.get(id)!} cima={cimas.get(id)!} espera={0.1 + Math.min(i, 20) * 0.022} color={HILO[vista.marcas.get(id)!.tipo](pal)} quieto={quieto} />
          ))}
          {senaladas.map((id) => (
            <Senal key={id} sitio={rueda.sitio.get(id)!} pal={pal} quieto={quieto} />
          ))}
          <Camara colocacion={colocacion} mando={mando} elegido={elegida ?? tactica} cerca={elegida ? 24 : 17} margen={breves ? BREVE : MARGEN} libre quieto={quieto} />
          <Proyector anclas={anclas} rotulos={rotulos} />
          {!ligero && <Vigia activo={mando.girar} alLento={() => setLigero(true)} />}
        </Canvas>
      </div>
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div ref={(el) => registrar('centro')(el)} className="absolute top-0 left-0 rounded-lg border border-borde bg-superficie px-2.5 py-1 text-center whitespace-nowrap shadow-tarjeta" style={OCULTO} aria-hidden>
          <span className={cn('block font-semibold text-texto', breves && 'text-sm')}>{vista.centro.titulo}</span>
          {!breves && <span className="cifra block text-sm leading-tight text-texto-suave">{vista.centro.detalle}</span>}
        </div>
        {rueda.sectores.map((s) => (
          <NombreTactica key={s.clave} s={s} breve={breves} vistas={vistasEn(rueda, vista, s)} elegida={s.clave === tactica} ref={registrar(s.clave)} alPulsar={() => alAcercarse(s.clave)} />
        ))}
        {[...senaladas, ...deCerca.map(([id]) => id)].map((id) => (
          <span key={id} ref={registrar(id)} className={cn('absolute top-0 left-0 max-w-52 truncate rounded-md px-1.5 py-0.5 text-xs font-medium whitespace-nowrap', senaladas.includes(id) ? 'bg-texto text-superficie shadow-flotante' : 'bg-superficie/92 text-texto shadow-tarjeta')} style={OCULTO} aria-hidden>
            {nombre(id)}
          </span>
        ))}
      </div>
    </SinWebGL>
  )
}

/** Hasta que se proyecta por primera vez no se sabe dónde va. */
const OCULTO = { visibility: 'hidden' } as const

const vistasEn = (rueda: Rueda, vista: VistaRueda, s: Sector) => [...vista.marcas].filter(([id, m]) => m.alertas > 0 && rueda.sitio.get(id)?.tactica === s.clave).length

const HILO: Record<string, (pal: PaletaRed) => string> = { comun: (p) => p.acento, vista: (p) => p.acento, con_regla: (p) => p.texto, sin_regla: (p) => p['relleno-media'] }

/** Cuánto abre, cuánto mide y de qué color es cada pieza. La huella se abre desde el centro hacia el borde. */
function medir(rueda: Rueda, vista: VistaRueda, maximo: number) {
  const capas = { columnas: new Float32Array(rueda.asientos.length * DATOS), con_regla: new Float32Array(rueda.asientos.length * DATOS), sin_regla: new Float32Array(rueda.asientos.length * DATOS) }
  const orden = new Map([...vista.marcas.keys()].map((id, i) => [id, i]))
  rueda.asientos.forEach((a, i) => {
    const m = vista.marcas.get(a.id)
    const j = i * DATOS
    const visto = m !== undefined && m.alertas > 0
    // El grueso es fijo: solo crecen hacia arriba.
    capas.columnas.set([1, visto ? altura(m.alertas, maximo) * COLUMNA : 0, m?.tipo === 'comun' ? 1 : 0, visto ? orden.get(a.id)! * 0.022 : 0], j)
    const espera = 0.05 + (a.r - RADIO.primera) * 0.035
    if (m?.tipo === 'con_regla') capas.con_regla.set([1, 0.1, 0, espera], j)
    // El aro no se aplasta: su alto es el del propio tubo.
    if (m?.tipo === 'sin_regla') capas.sin_regla.set([1, 1, 0, espera], j)
  })
  return capas
}

function encuadrable({ sectores, asientos }: Rueda): Encuadrable {
  const borde = Array.from({ length: 48 }, (_, i): Vec3 => {
    const p = punto((i / 48) * 2 * Math.PI, RADIO.borde)
    return [p.x, SUELO, p.z]
  })
  const sitios = new Map<string, { base: Vec3 }>(asientos.map((a) => [a.id, { base: [a.x, SUELO, a.z] }]))
  for (const s of sectores) {
    const p = punto(medio(s), 7.2)
    sitios.set(s.clave, { base: [p.x, SUELO, p.z] })
  }
  return { contorno: borde, mirada: [0, 1, 0.94], sitios }
}

// Todas miden 1 de alto y se apoyan en y = 0: así crecen hacia arriba al estirarlas.
function crearColumna() {
  const [r, b] = [0.2, 0.05]
  const canto = Array.from({ length: 5 }, (_, i) => (i / 4) * (Math.PI / 2)).map((a) => new THREE.Vector2(r - b + b * Math.cos(a), 1 - b + b * Math.sin(a)))
  return new THREE.LatheGeometry([new THREE.Vector2(r, 0), ...canto, new THREE.Vector2(0, 1)], 32)
}
const crearDisco = () => new THREE.CylinderGeometry(0.185, 0.2, 1, 28).translate(0, 0.5, 0)
const crearAro = () => new THREE.TorusGeometry(0.175, 0.052, 12, 32).rotateX(Math.PI / 2)
const crearPunto = () => new THREE.CircleGeometry(0.13, 18).rotateX(-Math.PI / 2)
const crearBlanco = () => new THREE.CircleGeometry(0.3, 12).rotateX(-Math.PI / 2)

function useGeometria(crear: () => THREE.BufferGeometry) {
  const g = useMemo(() => crear(), [crear])
  useEffect(() => () => g.dispose(), [g])
  return g
}

function Suelo({ pal, oscuro }: { pal: PaletaRed; oscuro: boolean }) {
  const mancha = useMemo(() => sombra(), [])
  useEffect(() => () => mancha.dispose(), [mancha])
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[120, 120]} />
        <shadowMaterial transparent opacity={oscuro ? 0.42 : 0.16} color={pal['maqueta-metal']} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.2, 0.004, 0.7]} renderOrder={-1}>
        <planeGeometry args={[RADIO.borde * 3.05, RADIO.borde * 3.05]} />
        <meshBasicMaterial map={mancha} transparent opacity={oscuro ? 0.6 : 0.28} color={oscuro ? pal['maqueta-base'] : pal['maqueta-metal']} depthWrite={false} toneMapped={false} />
      </mesh>
    </>
  )
}

/** Una cuña: los cantos rectos van paralelos a los de al lado, así la calle mide lo mismo dentro que fuera. */
function Cuna({ sector: s, pal }: { sector: Sector; pal: PaletaRed }) {
  const bisel = 0.035
  const cuerpo = useMemo(() => {
    const [dentro, fuera] = [RADIO.canto + bisel, RADIO.borde - bisel]
    // El plano de la forma tiene la y hacia arriba: los ángulos se dan la vuelta.
    const a = (r: number, lado: 1 | -1) => Math.PI / 2 - ((lado === 1 ? s.desde : s.hasta) + (lado * (CALLE / 2 + bisel)) / r)
    const forma = new THREE.Shape().absarc(0, 0, fuera, a(fuera, 1), a(fuera, -1), true).absarc(0, 0, dentro, a(dentro, -1), a(dentro, 1), false)
    forma.closePath()
    return new THREE.ExtrudeGeometry(forma, { depth: SUELO - 2 * bisel, bevelThickness: bisel, bevelSize: bisel, bevelSegments: 3, curveSegments: 28 }).rotateX(-Math.PI / 2).translate(0, bisel, 0)
  }, [s])
  useEffect(() => () => cuerpo.dispose(), [cuerpo])
  return (
    <mesh geometry={cuerpo} castShadow receiveShadow>
      <meshStandardMaterial attach="material-0" color={pal['maqueta-suelo']} roughness={0.92} />
      <meshStandardMaterial attach="material-1" color={pal['maqueta-plataforma']} roughness={0.8} />
    </mesh>
  )
}

/** El centro, un escalón por encima: ahí está con quién se compara. */
function Plaza({ pal }: { pal: PaletaRed }) {
  const cuerpo = useMemo(() => {
    const [r, b] = [RADIO.plaza, 0.06]
    const perfil = [[0, 0], [r, 0], [r, PLAZA - b], [r - b * 0.3, PLAZA - b * 0.3], [r - b, PLAZA], [0, PLAZA]].map(([x, y]) => new THREE.Vector2(x, y))
    return new THREE.LatheGeometry(perfil, 96)
  }, [])
  useEffect(() => () => cuerpo.dispose(), [cuerpo])
  return (
    <mesh geometry={cuerpo} castShadow receiveShadow>
      <meshStandardMaterial color={pal['maqueta-peana']} roughness={0.75} />
    </mesh>
  )
}

/** Un punto por técnica y, encima, sin verse, el blanco al que apunta el ratón: el punto solo es muy pequeño. */
function Asientos({ asientos, pal, oscuro, alElegir, alSenalar }: { asientos: readonly Asiento[]; pal: PaletaRed; oscuro: boolean; alElegir: (id: string) => void; alSenalar: (id: string | undefined) => void }) {
  const metas = useMemo(() => {
    const m = new Float32Array(asientos.length * DATOS)
    asientos.forEach((_, i) => m.set([1, 1, 0, 0], i * DATOS))
    return m
  }, [asientos])
  const [punto, blanco] = [useGeometria(crearPunto), useGeometria(crearBlanco)]
  return (
    <>
      <Piezas geometria={punto} asientos={asientos} metas={metas} y={SUELO + 0.004} quieto>
        <meshStandardMaterial color={pal[oscuro ? 'maqueta-metal-claro' : 'maqueta-plataforma']} roughness={0.9} />
      </Piezas>
      <Piezas geometria={blanco} asientos={asientos} metas={metas} y={SUELO + 0.01} quieto alElegir={alElegir} alSenalar={alSenalar}>
        <meshBasicMaterial colorWrite={false} depthWrite={false} />
      </Piezas>
    </>
  )
}

const TRAMOS = 44
const CARAS = 6

/** Un arco del centro a una técnica. Se dibuja una vez, al aparecer. */
function Hilo({ sitio, cima, espera, color, quieto }: { sitio: Asiento; cima: number; espera: number; color: string; quieto: boolean }) {
  const malla = useRef<THREE.Mesh>(null)
  const tubo = useMemo(() => {
    const [a, b] = [new THREE.Vector3(0, PLAZA, 0), new THREE.Vector3(sitio.x, cima, sitio.z)]
    const control = a.clone().lerp(b, 0.5).setY(Math.max(PLAZA, cima) + 0.7 + sitio.r * 0.24)
    return new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, control, b), TRAMOS, 0.026, CARAS)
  }, [sitio, cima])
  useEffect(() => () => tubo.dispose(), [tubo])
  useAparicion(0.62, quieto, (t) => malla.current?.geometry.setDrawRange(0, t >= 1 ? Infinity : Math.floor(t * TRAMOS) * CARAS * 6), espera)
  return (
    <mesh ref={malla} geometry={tubo}>
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.35} roughness={0.6} />
    </mesh>
  )
}

/** El aro de lo que se señala o se ha elegido. */
function Senal({ sitio, pal, quieto }: { sitio: Asiento; pal: PaletaRed; quieto: boolean }) {
  const malla = useRef<THREE.Mesh>(null)
  useAparicion(0.18, quieto, (t) => malla.current?.scale.setScalar(0.8 + 0.2 * t))
  return (
    <mesh ref={malla} position={[sitio.x, SUELO + 0.03, sitio.z]} rotation={[Math.PI / 2, 0, 0]}>
      <torusGeometry args={[0.33, 0.04, 10, 40]} />
      <meshStandardMaterial color={pal.acento} emissive={pal.acento} emissiveIntensity={0.6} />
    </mesh>
  )
}

/** El color del fondo alrededor de las letras: se leen también encima de una columna. */
const HALO = '[text-shadow:0_0_3px_var(--lienzo),0_0_3px_var(--lienzo),0_0_6px_var(--lienzo)]'

function NombreTactica({ s, breve, vistas, elegida, alPulsar, ref }: { s: Sector; breve: boolean; vistas: number; elegida: boolean; alPulsar: () => void; ref: (el: HTMLElement | null) => void }) {
  return (
    <button
      ref={ref}
      type="button"
      aria-pressed={elegida}
      aria-label={`Acercarse a ${s.nombre}`}
      onClick={alPulsar}
      className={cn('pointer-events-auto absolute top-0 left-0 cursor-pointer rounded-md px-1.5 py-0.5 text-sm whitespace-nowrap hover:bg-superficie hover:text-texto', elegida ? 'bg-superficie text-acento shadow-tarjeta' : cn(HALO, vistas ? 'font-medium text-texto' : 'text-texto-suave'))}
      style={OCULTO}
    >
      {breve ? s.corto : s.nombre}
    </button>
  )
}

interface Ancla {
  id: string
  punto: Vec3
  /** «Fuera» se aparta del centro de la rueda, hacia donde caiga en la pantalla. */
  va: 'centro' | 'encima' | 'fuera'
}

/** Lleva cada nombre a su sitio en la pantalla. Si dos chocan, se queda el que va antes en la lista. */
function Proyector({ anclas, rotulos }: { anclas: readonly Ancla[]; rotulos: RefObject<Map<string, HTMLElement>> }) {
  const { camera, size, invalidate } = useThree()
  const v = useMemo(() => new THREE.Vector3(), [])
  useEffect(() => invalidate(), [anclas, invalidate])
  useFrame(() => {
    const enPantalla = (p: Vec3) => {
      v.set(...p).project(camera)
      return { x: ((v.x + 1) / 2) * size.width, y: ((1 - v.y) / 2) * size.height, z: v.z }
    }
    const centro = enPantalla([0, SUELO, 0])
    const puestas: { x: number; y: number; ancho: number; alto: number }[] = []
    for (const { id, punto: p, va } of anclas) {
      const el = rotulos.current.get(id)
      if (!el) continue
      const { x, y, z } = enPantalla(p)
      const [ancho, alto] = [el.offsetWidth, el.offsetHeight]
      let [izq, sube] = [x - ancho / 2, va === 'centro' ? y - alto / 2 : y - alto - 6]
      if (va === 'fuera') {
        const lejos = Math.hypot(x - centro.x, y - centro.y) || 1
        izq = Math.min(Math.max(x - ancho / 2 + ((x - centro.x) / lejos) * (ancho / 2 + 4), 4), size.width - ancho - 4)
        sube = y - alto / 2 + ((y - centro.y) / lejos) * (alto / 2 + 4)
      }
      const fuera = z > 1 || izq + ancho < 0 || sube + alto < 0 || izq > size.width || sube > size.height
      const pisa = puestas.some((o) => izq < o.x + o.ancho && o.x < izq + ancho && sube < o.y + o.alto && o.y < sube + alto)
      const cabe = !fuera && !pisa
      el.style.visibility = cabe ? 'visible' : 'hidden'
      if (!cabe) continue
      puestas.push({ x: izq, y: sube, ancho, alto })
      el.style.transform = `translate(${izq}px, ${sube}px)`
    }
  })
  return null
}

