/**
 * Muchas piezas iguales, una por asiento, en una sola llamada a la gráfica. Cada una va de lo que mide a lo que le toca
 * sin pasar por React, y el lienzo vuelve a quedarse quieto cuando han llegado todas. Solo se dibujan las que se ven.
 */
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useRef, type ReactNode } from 'react'
import * as THREE from 'three'

import { paso } from '@/paginas/red/escena/suave'

import type { Asiento } from '../rueda'

/** Por asiento: cuánto abre (0 es que no está), cuánto mide de alto, su color (de 0 a 1) y cuánto espera, en segundos. */
export const DATOS = 4

interface Props {
  /** Con la base en y = 0. */
  geometria: THREE.BufferGeometry
  asientos: readonly Asiento[]
  metas: Float32Array
  /** Al cambiar, salen otra vez una detrás de otra. Sin él, la espera solo cuenta la primera vez. */
  oleada?: string
  /** Dónde se apoyan. */
  y: number
  /** Los colores de 0 y de 1. Sin ellos, todas llevan el del material. */
  tonos?: readonly [string, string]
  quieto: boolean
  sombra?: boolean
  alElegir?: (id: string) => void
  alSenalar?: (id: string | undefined) => void
  /** Su material. */
  children: ReactNode
}

export function Piezas({ geometria, asientos, metas, oleada = '', y, tonos, quieto, sombra, alElegir, alSenalar, children }: Props) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const invalidate = useThree((s) => s.invalidate)
  const marcha = useRef({ ahora: new Float32Array(0), metas: undefined as Float32Array | undefined, tonos: undefined as Props['tonos'], oleada: undefined as string | undefined, t: 0, llegadas: false })
  /** De qué asiento es cada pieza dibujada. */
  const dibujadas = useRef<number[]>([])
  useEffect(() => invalidate(), [metas, tonos, invalidate])

  useFrame((_, delta) => {
    const malla = ref.current
    const m = marcha.current
    if (!malla) return
    if (m.metas !== metas || m.tonos !== tonos) {
      if (m.ahora.length !== metas.length) m.ahora = new Float32Array(metas.length)
      if (m.oleada !== oleada) m.t = 0
      m.oleada = oleada
      m.metas = metas
      m.tonos = tonos
      m.llegadas = false
    }
    if (m.llegadas) return
    m.t += paso(delta)
    const k = quieto ? 1 : 1 - Math.exp(-10 * paso(delta))
    let quedan = false
    dibujadas.current = []
    for (let i = 0; i < asientos.length; i++) {
      const j = i * DATOS
      const esperando = !quieto && m.t < metas[j + 3]
      // El color va antes que el alto, para saber si la pieza estaba ya a la vista.
      for (const d of [2, 0, 1]) {
        const [antes, meta] = [m.ahora[j + d], metas[j + d]]
        if (antes === meta) continue
        // Una pieza que sale lo hace ya con su color; el resto de cambios se funden.
        const v = esperando ? antes : d === 2 && m.ahora[j + 1] === 0 ? meta : antes + (meta - antes) * k
        m.ahora[j + d] = Math.abs(meta - v) < 0.004 ? meta : v
        if (m.ahora[j + d] !== meta) quedan = true
      }
      const [abre, alto] = [m.ahora[j], m.ahora[j + 1]]
      if (abre < 0.004 || alto < 0.004) continue
      const n = dibujadas.current.push(i) - 1
      malla.setMatrixAt(n, MATRIZ.makeScale(abre, alto, abre).setPosition(asientos[i].x, y, asientos[i].z))
      if (tonos) malla.setColorAt(n, COLOR.set(tonos[0]).lerp(OTRO.set(tonos[1]), m.ahora[j + 2]))
    }
    malla.count = dibujadas.current.length
    malla.instanceMatrix.needsUpdate = true
    if (malla.instanceColor) malla.instanceColor.needsUpdate = true
    // Para acertar con el ratón se guarda una esfera que las envuelve a todas: han cambiado, hay que rehacerla.
    malla.boundingSphere = null
    m.llegadas = !quedan
    if (quedan) invalidate()
  })

  const id = (e: ThreeEvent<PointerEvent | MouseEvent>) => (e.instanceId === undefined ? undefined : asientos[dibujadas.current[e.instanceId]]?.id)
  return (
    <instancedMesh
      ref={ref}
      args={[geometria, undefined, asientos.length]}
      frustumCulled={false}
      castShadow={sombra}
      receiveShadow={sombra}
      onPointerMove={
        alSenalar &&
        ((e) => {
          e.stopPropagation()
          alSenalar(id(e))
        })
      }
      onPointerOut={alSenalar && (() => alSenalar(undefined))}
      onClick={
        alElegir &&
        ((e) => {
          e.stopPropagation()
          const suya = id(e)
          // Soltar después de arrastrar no es elegir.
          if (suya && e.delta < 6) alElegir(suya)
        })
      }
    >
      {children}
    </instancedMesh>
  )
}

const MATRIZ = new THREE.Matrix4()
const COLOR = new THREE.Color()
const OTRO = new THREE.Color()
