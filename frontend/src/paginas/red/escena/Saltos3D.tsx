/**
 * Los saltos del atacante, por el aire de equipo a equipo, y los cables de la red, por el suelo.
 *
 * Un salto que ya ha pasado se dibuja en el sentido en que ocurrió, con la punta por delante. Lo que podría pasar va a
 * puntos, también con su punta, y lo que las medidas impiden, en gris con una marca (la pone `Maqueta`).
 */
import { useFrame } from '@react-three/fiber'
import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'

import type { Vec3 } from '@/paginas/conciencia/maqueta'

import type { Curva } from '../maqueta'
import type { Salto } from '../vista'
import { camino, curvaTres } from './formas'
import type { PaletaRed } from './paleta'
import { useAparicion } from './suave'

const TRAMOS = 72
const CARAS = 10
const ARRIBA = new THREE.Vector3(0, 1, 0)
/** La punta de un salto posible, en unidades de la escena. */
const LARGO_PUNTA = 0.32

interface PropsSalto {
  salto: Salto
  curva: Curva
  pal: PaletaRed
  /** Se ha elegido otro equipo: este salto pasa a segundo plano. */
  atenuado: boolean
  /** Un punto de luz lo recorre: es lo que está pasando ahora. */
  vivo: boolean
  quieto: boolean
}

export const Salto3D = memo(function Salto3D({ salto: { tipo, ultimo }, curva, pal, atenuado, vivo, quieto }: PropsSalto) {
  const linea = useMemo(() => curvaTres(curva), [curva])
  const fuerza = atenuado ? 0.16 : 1
  if (tipo === 'posible') return <Puntos linea={linea} color={pal['sev-media']} opacidad={fuerza} quieto={quieto} />
  if (tipo === 'cortado') return <Trazo linea={linea} color={pal['linea-bloqueada']} radio={0.024} opacidad={0.7 * fuerza} brillo={0} quieto={quieto} />
  return (
    <>
      <Trazo linea={linea} color={pal['sev-critica']} radio={ultimo ? 0.062 : 0.045} opacidad={fuerza} brillo={ultimo ? 0.75 : 0.35} quieto={quieto} punta />
      {vivo && <Cometa linea={linea} color={pal['sev-critica']} />}
    </>
  )
})

function Trazo({ linea, color, radio, opacidad, brillo, quieto, punta }: { linea: THREE.Curve<THREE.Vector3>; color: string; radio: number; opacidad: number; brillo: number; quieto: boolean; punta?: boolean }) {
  // La punta ocupa el final: la línea acaba donde empieza ella.
  const fin = punta ? 1 - (radio * 6) / linea.getLength() : 1
  const tubo = useMemo(() => new THREE.TubeGeometry(linea, TRAMOS, radio, CARAS, false), [linea, radio])
  useEffect(() => () => tubo.dispose(), [tubo])
  const cono = useRef<THREE.Mesh>(null)
  useAparicion(0.75, quieto, (t) => {
    const hasta = t * fin
    tubo.setDrawRange(0, Math.ceil(hasta * TRAMOS) * CARAS * 6)
    if (!cono.current) return
    cono.current.position.copy(linea.getPoint(Math.min(1, hasta + (1 - fin) / 2)))
    cono.current.quaternion.setFromUnitVectors(ARRIBA, linea.getTangent(hasta))
  })
  const material = <meshStandardMaterial color={color} emissive={color} emissiveIntensity={brillo} roughness={0.4} transparent={opacidad < 1} opacity={opacidad} depthWrite={opacidad === 1} />
  return (
    <>
      <mesh geometry={tubo} castShadow={opacidad === 1}>
        {material}
      </mesh>
      {punta && (
        <mesh ref={cono} castShadow={opacidad === 1}>
          <coneGeometry args={[radio * 2.7, radio * 7.5, 20]} />
          {material}
        </mesh>
      )}
    </>
  )
}

function Puntos({ linea, color, opacidad, quieto }: { linea: THREE.Curve<THREE.Vector3>; color: string; opacidad: number; quieto: boolean }) {
  const largo = linea.getLength()
  const cuantos = Math.max(8, Math.round(largo / 0.3))
  /** Dónde acaban los puntos y empieza la punta. */
  const fin = 1 - LARGO_PUNTA / largo
  const malla = useRef<THREE.InstancedMesh>(null)
  const cono = useRef<THREE.Mesh>(null)
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    for (let i = 0; i < cuantos; i++) malla.current?.setMatrixAt(i, m.setPosition(linea.getPointAt((i / (cuantos - 0.4)) * fin)))
    if (malla.current) malla.current.instanceMatrix.needsUpdate = true
    malla.current?.computeBoundingSphere()
    cono.current?.position.copy(linea.getPointAt((1 + fin) / 2))
    cono.current?.quaternion.setFromUnitVectors(ARRIBA, linea.getTangentAt((1 + fin) / 2))
  }, [linea, cuantos, fin])
  useAparicion(0.6, quieto, (t) => {
    if (malla.current) malla.current.count = Math.ceil(t * cuantos)
    if (cono.current) cono.current.visible = t >= 1
  })
  const material = <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.55} transparent={opacidad < 1} opacity={opacidad} />
  return (
    <>
      <instancedMesh key={cuantos} ref={malla} args={[undefined, undefined, cuantos]}>
        <sphereGeometry args={[0.052, 14, 10]} />
        {material}
      </instancedMesh>
      <mesh ref={cono}>
        <coneGeometry args={[0.125, LARGO_PUNTA, 20]} />
        {material}
      </mesh>
    </>
  )
}

/** Un punto de luz con estela que recorre el salto mientras se reproduce el ataque. */
function Cometa({ linea, color }: { linea: THREE.Curve<THREE.Vector3>; color: string }) {
  const grupo = useRef<THREE.Group>(null)
  const inicio = useRef<number | null>(null)
  useFrame(({ clock }) => {
    inicio.current ??= clock.elapsedTime
    const t = ((clock.elapsedTime - inicio.current) / 1.7) % 1
    grupo.current?.children.forEach((m, i) => m.position.copy(linea.getPoint(Math.max(0, t - i * 0.022))))
  })
  return (
    <group ref={grupo}>
      {[0.14, 0.11, 0.08, 0.055].map((r, i) => (
        <mesh key={r}>
          <sphereGeometry args={[r, 18, 12]} />
          <meshBasicMaterial color={color} transparent opacity={1 - i * 0.22} toneMapped={false} />
        </mesh>
      ))}
    </group>
  )
}

export const Cable3D = memo(function Cable3D({ puntos, pal, tono }: { puntos: readonly Vec3[]; pal: PaletaRed; tono: 'normal' | 'elegido' | 'atenuado' }) {
  const tubo = useMemo(() => new THREE.TubeGeometry(camino(puntos), 96, 0.017, 6, false), [puntos])
  useEffect(() => () => tubo.dispose(), [tubo])
  const color = tono === 'elegido' ? pal.acento : pal['linea-red']
  return (
    <mesh geometry={tubo}>
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={tono === 'elegido' ? 0.5 : 0} roughness={0.8} transparent opacity={tono === 'atenuado' ? 0.14 : tono === 'elegido' ? 1 : 0.5} />
    </mesh>
  )
})
