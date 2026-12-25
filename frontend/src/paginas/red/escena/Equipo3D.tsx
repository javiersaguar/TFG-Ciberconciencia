/**
 * Un equipo de la maqueta: su modelo sobre una peana que dice cómo está, y su columna de alertas.
 *
 * La peana habla igual que las tarjetas del plano: roja si el atacante lo tiene, ámbar a trazos si puede llegar, azul si
 * está aislado y verde si las medidas lo protegen. Un equipo aislado queda además dentro de una urna, y uno protegido,
 * bajo una cúpula.
 */
import { memo, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'

import type { EstadoVisible } from '@/componentes/mapa/estados'
import { NIVELES, type NivelRegla } from '@/dominio/incidente'
import type { EstadoPieza, Pieza, Vec3 } from '@/paginas/conciencia/maqueta'
import type { TipoActivo } from '@/paginas/conciencia/modelo'
import { ModeloActivo } from '@/paginas/conciencia/modelos3d'

import { ALTO_TORRE, MEDIDAS, type Sitio } from '../maqueta'
import type { Nodo } from '../vista'
import { cordon, losa, resplandor } from './formas'
import { PEANA, type PaletaRed, type Tono } from './paleta'
import { useAparicion, usePersecucion } from './suave'

/** Cómo se encienden las luces y las pantallas del modelo. */
const LUCES: Record<EstadoVisible, EstadoPieza> = {
  tomado: 'comprometido',
  supuesto: 'comprometido',
  'tomado-aislado': 'aislado',
  aislado: 'aislado',
  alcanzable: 'riesgo',
  protegido: 'protegido',
  atacante: 'atacante',
  externo: 'normal',
  normal: 'normal',
  'sin-vigilar': 'normal',
}

const TONO_NIVEL: Record<NivelRegla, Tono> = { critical: 'relleno-critica', high: 'relleno-alta', medium: 'relleno-media', low: 'relleno-baja', informational: 'relleno-info' }

interface Props {
  nodo: Nodo
  sitio: Sitio
  /** Las alertas del equipo que más tiene: la columna más alta. */
  maximo: number
  conAlertas: boolean
  senalado: boolean
  pal: PaletaRed
  oscuro: boolean
  quieto: boolean
}

export const Equipo3D = memo(function Equipo3D({ nodo, sitio, maximo, conAlertas, senalado, pal, oscuro, quieto }: Props) {
  const { estado, tipo } = nodo
  const pieza = useMemo<Pieza | undefined>(
    () =>
      tipo === 'desconocido'
        ? undefined
        : { id: nodo.id, nombre: nodo.nombre, tipo: tipo satisfies TipoActivo, criticidad: nodo.criticidad, forma: 'caja', base: [0, 0, 0], medidas: MEDIDAS[tipo], estado: LUCES[estado], joya: nodo.joya, objetivo: false, golpeado: false },
    [nodo.id, nodo.nombre, nodo.criticidad, nodo.joya, tipo, estado],
  )
  const tomado = estado === 'tomado' || estado === 'supuesto' || estado === 'atacante'
  const aislado = estado === 'aislado' || estado === 'tomado-aislado'
  return (
    <group>
      <Peana sitio={sitio} estado={estado} senalado={senalado} pal={pal} />
      {tomado && <Alarma centro={sitio.peana.centro} medidas={sitio.peana.medidas} pal={pal} oscuro={oscuro} quieto={quieto} />}
      <Asoma quieto={quieto} base={sitio.base} clave={tipo}>
        {pieza ? <ModeloActivo pieza={pieza} pal={pal} seleccionada={false} indicadores={false} /> : <CajaCerrada pal={pal} />}
      </Asoma>
      {aislado && <Urna base={sitio.base} medidas={MEDIDAS[tipo]} color={pal.acento} quieto={quieto} />}
      {estado === 'protegido' && <Cupula base={sitio.base} medidas={MEDIDAS[tipo]} color={pal.ok} quieto={quieto} />}
      {sitio.torre && conAlertas && <Columna nodo={nodo} base={sitio.torre} maximo={maximo} pal={pal} quieto={quieto} />}
    </group>
  )
})

function Peana({ sitio, estado, senalado, pal }: { sitio: Sitio; estado: EstadoVisible; senalado: boolean; pal: PaletaRed }) {
  const [ancho, alto, fondo] = sitio.peana.medidas
  const { suelo, borde, discontinuo = false, brillo } = PEANA[estado]
  const cuerpo = useMemo(() => losa([ancho, alto, fondo], 0.2, 0.025), [ancho, alto, fondo])
  const linea = useMemo(() => cordon(ancho + 0.02, fondo + 0.02, 0.22, 0.026, discontinuo), [ancho, fondo, discontinuo])
  const marca = useMemo(() => cordon(ancho + 0.3, fondo + 0.3, 0.32, 0.035, false), [ancho, fondo])
  useEffect(() => () => cuerpo.dispose(), [cuerpo])
  useEffect(() => () => linea.dispose(), [linea])
  useEffect(() => () => marca.dispose(), [marca])
  return (
    <group position={sitio.peana.centro}>
      <mesh geometry={cuerpo} receiveShadow castShadow>
        <meshStandardMaterial attach="material-0" color={pal[suelo]} roughness={0.75} metalness={0} />
        <meshStandardMaterial attach="material-1" color={pal[suelo]} roughness={0.75} metalness={0} />
      </mesh>
      <mesh geometry={linea} position={[0, alto, 0]}>
        <meshStandardMaterial color={pal[borde]} emissive={pal[borde]} emissiveIntensity={brillo} roughness={0.5} />
      </mesh>
      {senalado && (
        <mesh geometry={marca} position={[0, 0.03, 0]}>
          <meshStandardMaterial color={pal.acento} emissive={pal.acento} emissiveIntensity={0.7} />
        </mesh>
      )}
    </group>
  )
}

/** El modelo sube a su sitio cuando se descubre el equipo o cambia lo que se sabe de él. */
function Asoma({ base, clave, quieto, children }: { base: Vec3; clave: string; quieto: boolean; children: React.ReactNode }) {
  return (
    <group position={base}>
      <Crece key={clave} quieto={quieto}>
        {children}
      </Crece>
    </group>
  )
}

function Crece({ quieto, children }: { quieto: boolean; children: React.ReactNode }) {
  const grupo = useRef<THREE.Group>(null)
  useAparicion(0.45, quieto, (t) => {
    grupo.current?.scale.setScalar(0.86 + 0.14 * t)
    grupo.current?.position.setY(-0.18 * (1 - t))
  })
  return <group ref={grupo}>{children}</group>
}

/** Resplandor rojo en el suelo y una onda al caer el equipo. */
function Alarma({ centro, medidas, pal, oscuro, quieto }: { centro: Vec3; medidas: Vec3; pal: PaletaRed; oscuro: boolean; quieto: boolean }) {
  const mapa = useMemo(() => resplandor(), [])
  useEffect(() => () => mapa.dispose(), [mapa])
  const onda = useRef<THREE.Mesh>(null)
  const tinta = useRef<THREE.MeshBasicMaterial>(null)
  useAparicion(1.1, quieto, (t) => {
    onda.current?.scale.setScalar(1 + t * 1.5)
    tinta.current?.setValues({ opacity: 0.55 * (1 - t) })
  })
  return (
    <group position={[centro[0], centro[1] + 0.012, centro[2]]} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh>
        <planeGeometry args={[medidas[0] * 1.55, medidas[2] * 1.9]} />
        <meshBasicMaterial map={mapa} color={pal['sev-critica']} transparent opacity={oscuro ? 0.6 : 0.34} depthWrite={false} toneMapped={false} />
      </mesh>
      {!quieto && (
        <mesh ref={onda} position={[0, 0, 0.13]}>
          <ringGeometry args={[0.92, 1, 64]} />
          <meshBasicMaterial ref={tinta} color={pal['sev-critica']} transparent opacity={0} depthWrite={false} toneMapped={false} />
        </mesh>
      )}
    </group>
  )
}

function Urna({ base, medidas: [ancho, alto, fondo], color, quieto }: { base: Vec3; medidas: Vec3; color: string; quieto: boolean }) {
  const [caja, aristas] = useMemo(() => {
    const c = new THREE.BoxGeometry(ancho + 0.34, alto + 0.24, fondo + 0.34).translate(0, (alto + 0.24) / 2, 0)
    return [c, new THREE.EdgesGeometry(c)] as const
  }, [ancho, alto, fondo])
  useEffect(
    () => () => {
      caja.dispose()
      aristas.dispose()
    },
    [caja, aristas],
  )
  const grupo = useRef<THREE.Group>(null)
  useAparicion(0.5, quieto, (t) => void grupo.current?.scale.setY(Math.max(0.001, t)))
  return (
    <group ref={grupo} position={base}>
      <mesh geometry={caja} renderOrder={2}>
        <meshStandardMaterial color={color} transparent opacity={0.13} roughness={0.1} metalness={0.1} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <lineSegments geometry={aristas}>
        <lineBasicMaterial color={color} toneMapped={false} />
      </lineSegments>
    </group>
  )
}

function Cupula({ base, medidas: [ancho, alto, fondo], color, quieto }: { base: Vec3; medidas: Vec3; color: string; quieto: boolean }) {
  const grupo = useRef<THREE.Group>(null)
  const radio = Math.hypot(ancho, fondo) / 2 + 0.12
  useAparicion(0.5, quieto, (t) => void grupo.current?.scale.setScalar(0.8 + 0.2 * t))
  return (
    <group ref={grupo} position={base}>
      <mesh scale={[1, (alto + 0.35) / radio, 1]} renderOrder={2}>
        <sphereGeometry args={[radio, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.15} transparent opacity={0.15} roughness={0.15} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

/** Un equipo que está en la red pero no envía eventos: una caja cerrada. */
function CajaCerrada({ pal }: { pal: PaletaRed }) {
  const [caja, aristas] = useMemo(() => {
    const [x, y, z] = MEDIDAS.desconocido
    const c = new THREE.BoxGeometry(x, y, z).translate(0, y / 2, 0)
    return [c, new THREE.EdgesGeometry(c)] as const
  }, [])
  useEffect(
    () => () => {
      caja.dispose()
      aristas.dispose()
    },
    [caja, aristas],
  )
  return (
    <>
      <mesh geometry={caja} castShadow>
        <meshStandardMaterial color={pal['maqueta-metal-claro']} transparent opacity={0.42} roughness={0.6} />
      </mesh>
      <lineSegments geometry={aristas}>
        <lineBasicMaterial color={pal['maqueta-metal']} toneMapped={false} />
      </lineSegments>
    </>
  )
}

/** Las alertas del equipo hasta ahora, apiladas por gravedad con lo más grave abajo. */
function Columna({ nodo, base, maximo, pal, quieto }: { nodo: Nodo; base: Vec3; maximo: number; pal: PaletaRed; quieto: boolean }) {
  const bloques = useRef<(THREE.Mesh | null)[]>([])
  const escala = ALTO_TORRE / Math.max(1, maximo)
  const metas = NIVELES.map((n) => (nodo.alertas?.[n] ?? 0) * escala)
  usePersecucion(metas, quieto, (alturas) => {
    let suelo = 0.03
    alturas.forEach((h, i) => {
      const m = bloques.current[i]
      if (!m) return
      m.visible = h > 0.004
      m.scale.y = Math.max(0.001, h)
      m.position.y = suelo + h / 2
      suelo += h
    })
  })
  return (
    <group position={base}>
      <mesh position={[0, 0.015, 0]} receiveShadow>
        <cylinderGeometry args={[0.34, 0.34, 0.03, 40]} />
        <meshStandardMaterial color={pal['maqueta-plataforma']} roughness={0.8} />
      </mesh>
      {NIVELES.map((n, i) => (
        <mesh
          key={n}
          ref={(m) => {
            bloques.current[i] = m
          }}
          castShadow
          visible={false}
        >
          <cylinderGeometry args={[0.24, 0.24, 1, 40]} />
          <meshStandardMaterial color={pal[TONO_NIVEL[n]]} emissive={pal[TONO_NIVEL[n]]} emissiveIntensity={0.18} roughness={0.45} />
        </mesh>
      ))}
    </group>
  )
}
