/** La luz de la maqueta: una de estudio que da los reflejos, una general y una principal que proyecta las sombras. */
import { useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

import type { Vec3 } from '@/paginas/conciencia/maqueta'

import type { PaletaRed } from './paleta'

export function Luces({ pal, oscuro, ligero, contorno }: { pal: PaletaRed; oscuro: boolean; ligero: boolean; contorno: readonly Vec3[] }) {
  const alcance = Math.max(...contorno.map(([x, , z]) => Math.hypot(x, z))) + 2
  return (
    <>
      {!ligero && <Reflejos intensidad={oscuro ? 0.32 : 0.5} />}
      <hemisphereLight args={[pal['maqueta-pieza'], pal['maqueta-plataforma'], (oscuro ? 0.9 : 1.5) + (ligero ? 0.9 : 0)]} />
      <directionalLight
        key={alcance}
        position={[-9, 20, 13]}
        intensity={oscuro ? 1.7 : 2}
        castShadow={!ligero}
        shadow-mapSize={[2048, 2048]}
        shadow-radius={5}
        shadow-camera-left={-alcance}
        shadow-camera-right={alcance}
        shadow-camera-top={alcance}
        shadow-camera-bottom={-alcance}
        shadow-camera-near={1}
        shadow-camera-far={70}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
    </>
  )
}

function Reflejos({ intensidad }: { intensidad: number }) {
  const gl = useThree((s) => s.gl)
  const obtener = useThree((s) => s.get)
  const mapa = useMemo(() => {
    const generador = new THREE.PMREMGenerator(gl)
    const textura = generador.fromScene(new RoomEnvironment(), 0.04).texture
    generador.dispose()
    return textura
  }, [gl])
  useEffect(() => () => mapa.dispose(), [mapa])
  useEffect(() => {
    const { scene, invalidate } = obtener()
    scene.environmentIntensity = intensidad
    invalidate()
  }, [obtener, intensidad])
  return <primitive object={mapa} attach="environment" />
}
