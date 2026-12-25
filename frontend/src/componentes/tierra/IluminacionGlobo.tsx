/**
 * La iluminación del globo: se ve igual de iluminado en todas partes y en los dos temas.
 *
 * - Una luz ambiental uniforme, blanca: los mares y las tierras se ven con su color del tema en cualquier punto.
 * - Una luz principal casi de frente que ACOMPAÑA A LA CÁMARA: la cara que se ve está siempre iluminada igual mientras
 *   el globo gira o se mueve, con el borde apenas más oscuro para que se lea como esfera.
 */
import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import type * as THREE from 'three'

/** Dónde va la luz principal respecto a la cámara: un poco arriba a la izquierda, por detrás de quien mira. */
const DESDE_LA_CAMARA: [number, number, number] = [-1.2, 1.6, 5]

export function IluminacionGlobo({ oscuro }: { oscuro: boolean }) {
  const luz = useRef<THREE.DirectionalLight>(null)
  useFrame(({ camera }) => {
    luz.current?.position.set(...DESDE_LA_CAMARA).applyQuaternion(camera.quaternion)
  })
  return (
    <>
      {/* De frente suman π: los colores salen como están en el tema. */}
      <ambientLight intensity={oscuro ? 1.7 : 2.25} />
      <directionalLight ref={luz} position={DESDE_LA_CAMARA} intensity={oscuro ? 1.35 : 0.9} />
    </>
  )
}
