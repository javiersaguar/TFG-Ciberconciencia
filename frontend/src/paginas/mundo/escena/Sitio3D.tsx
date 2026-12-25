/**
 * Un sitio del globo, medido en píxeles. Una ciudad es un punto con su columna de alertas, apiladas por gravedad como en
 * la red; la sede y los sitios del atacante llevan una chincheta, y late el que acaba de usarse.
 */
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'

import { aEsfera } from '@/componentes/tierra/esfera'
import { NIVELES } from '@/dominio/incidente'
import { usePersecucion } from '@/paginas/red/escena/suave'

import type { Sitio } from '../vista'
import { aEscala, ALTO_CHINCHETA, ALTO_COLUMNA } from './medida'
import { RELLENO, type PaletaMundo } from './paleta'

const ARRIBA = new THREE.Vector3(0, 1, 0)

interface Props {
  sitio: Sitio
  /** Las alertas del que más tiene. */
  maximo: number
  /** Es uno de los extremos de lo que se mira. */
  senalado: boolean
  late: boolean
  pal: PaletaMundo
  quieto: boolean
}

export function Sitio3D({ sitio, maximo, senalado, late, pal, quieto }: Props) {
  const grupo = useRef<THREE.Group>(null)
  const { suelo, giro } = useMemo(() => {
    const suelo = aEsfera(sitio.lat, sitio.lon, 1.001)
    return { suelo, giro: new THREE.Quaternion().setFromUnitVectors(ARRIBA, new THREE.Vector3(...suelo).normalize()) }
  }, [sitio.lat, sitio.lon])
  useFrame(({ camera, size }) => {
    grupo.current?.scale.setScalar(aEscala(suelo, camera, size.height))
  })
  const color = pal[sitio.clase === 'atacante' ? 'sev-critica' : 'acento']
  const radio = senalado ? 5.5 : 4
  return (
    <group ref={grupo} position={suelo} quaternion={giro}>
      {sitio.clase === 'ciudad' ? (
        <>
          <mesh position={[0, 0.6, 0]}>
            <cylinderGeometry args={[radio, radio, 1.4, 28]} />
            <meshBasicMaterial color={senalado ? pal.acento : pal['texto-suave']} toneMapped={false} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.5, 0]}>
            <ringGeometry args={[radio, radio + 1.3, 36]} />
            <meshBasicMaterial color={pal.superficie} toneMapped={false} />
          </mesh>
          <Columna llegadas={sitio.llegadas} escala={ALTO_COLUMNA / Math.max(1, maximo)} pal={pal} quieto={quieto} />
        </>
      ) : (
        <>
          <mesh position={[0, ALTO_CHINCHETA / 2, 0]}>
            <cylinderGeometry args={[1.1, 1.1, ALTO_CHINCHETA, 10]} />
            <meshStandardMaterial color={color} />
          </mesh>
          <mesh position={[0, ALTO_CHINCHETA, 0]}>
            <sphereGeometry args={[5.6, 24, 16]} />
            <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.35} roughness={0.35} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.6, 0]}>
            <circleGeometry args={[4.4, 32]} />
            <meshBasicMaterial color={color} toneMapped={false} />
          </mesh>
        </>
      )}
      {late && !quieto && <Latido color={color} />}
    </group>
  )
}

function Columna({ llegadas, escala, pal, quieto }: { llegadas: Sitio['llegadas']; escala: number; pal: PaletaMundo; quieto: boolean }) {
  const bloques = useRef<(THREE.Mesh | null)[]>([])
  usePersecucion(
    NIVELES.map((n) => (llegadas?.[n] ?? 0) * escala),
    quieto,
    (alturas) => {
      let base = 1.2
      alturas.forEach((h, i) => {
        const m = bloques.current[i]
        if (!m) return
        m.visible = h > 0.5
        m.scale.y = Math.max(0.01, h)
        m.position.y = base + h / 2
        base += h
      })
    },
    6,
  )
  return NIVELES.map((n, i) => (
    <mesh
      key={n}
      ref={(m) => {
        bloques.current[i] = m
      }}
      visible={false}
    >
      <cylinderGeometry args={[3.4, 3.4, 1, 24]} />
      <meshStandardMaterial color={pal[RELLENO[n]]} emissive={pal[RELLENO[n]]} emissiveIntensity={0.3} roughness={0.5} />
    </mesh>
  ))
}

/** Una onda en el suelo, cada poco. */
function Latido({ color }: { color: string }) {
  const onda = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    if (!onda.current) return
    const t = (clock.elapsedTime % 1.8) / 1.8
    onda.current.scale.setScalar(6 + t * 16)
    ;(onda.current.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - t)
  })
  return (
    <mesh ref={onda} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.8, 0]}>
      <ringGeometry args={[0.8, 1, 48]} />
      <meshBasicMaterial color={color} transparent opacity={0} depthWrite={false} toneMapped={false} />
    </mesh>
  )
}
