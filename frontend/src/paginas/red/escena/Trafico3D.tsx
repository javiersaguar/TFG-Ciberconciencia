/**
 * Lo que pasa mientras se reproduce el ataque: un punto por cada conexión real entre dos equipos, por su cable, y una
 * onda junto al equipo cuando salta una alerta, con el color de su gravedad. Nada se mueve si no hay un dato detrás.
 */
import { useFrame } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'

import type { AlertaSuelta, ConexionVista } from '@/dominio/actividad'
import { NIVELES, type NivelRegla } from '@/dominio/incidente'

import { recorridoCable, type Colocacion } from '../maqueta'
import { camino } from './formas'
import type { PaletaRed } from './paleta'

export interface Trafico {
  momento: number
  conexiones: readonly ConexionVista[]
  alertas: readonly AlertaSuelta[]
}

/** Si el tiempo avanza de golpe más que esto, es que se ha saltado: lo de en medio no se enseña. */
const SALTO_MS = 60_000
const PAQUETES = 16
const ONDAS = 10
const VIAJE_S = 1
const ONDA_S = 0.9
/** Entre dos ondas del mismo equipo, para que una ráfaga de alertas no sea un parpadeo. */
const RESPIRO_S = 0.32

interface Viaje {
  recorrido: THREE.CurvePath<THREE.Vector3>
  t: number
}
interface Onda {
  equipo: string
  nivel: NivelRegla
  t: number
}

const COLOR: Record<NivelRegla, keyof PaletaRed> = { critical: 'relleno-critica', high: 'relleno-alta', medium: 'relleno-media', low: 'relleno-baja', informational: 'relleno-info' }

export function Trafico3D({ trafico: { momento, conexiones, alertas }, colocacion, conCables, conAlertas, pal }: { trafico: Trafico; colocacion: Colocacion; conCables: boolean; conAlertas: boolean; pal: PaletaRed }) {
  const antes = useRef(momento)
  const viajes = useRef<(Viaje | undefined)[]>([])
  const ondas = useRef<(Onda | undefined)[]>([])
  const puntos = useRef<(THREE.Mesh | null)[]>([])
  const aros = useRef<(THREE.Mesh | null)[]>([])

  useEffect(() => {
    const desde = antes.current
    antes.current = momento
    if (momento <= desde || momento - desde > SALTO_MS) return
    const ahora = (x: { en: number }) => x.en > desde && x.en <= momento
    const libre = (lista: readonly unknown[], cuantos: number) => Array.from({ length: cuantos }, (_, i) => i).find((i) => !lista[i])
    if (conCables) {
      for (const c of conexiones.filter(ahora)) {
        const hueco = libre(viajes.current, PAQUETES)
        const recorrido = recorridoCable(colocacion, c.origen, c.destino)
        if (hueco !== undefined && recorrido) viajes.current[hueco] = { recorrido: camino(recorrido), t: 0 }
      }
    }
    if (conAlertas) {
      const nuevas = alertas.filter(ahora)
      for (const equipo of new Set(nuevas.map((a) => a.equipo))) {
        const hueco = libre(ondas.current, ONDAS)
        const seguida = ondas.current.some((o) => o?.equipo === equipo && o.t * ONDA_S < RESPIRO_S)
        const nivel = NIVELES.find((n) => nuevas.some((a) => a.equipo === equipo && a.nivel === n))
        if (hueco !== undefined && !seguida && nivel && colocacion.sitios.get(equipo)?.torre) ondas.current[hueco] = { equipo, nivel, t: 0 }
      }
    }
  }, [momento, conexiones, alertas, colocacion, conCables, conAlertas])

  useFrame((_, delta) => {
    const paso = Math.min(delta, 0.05)
    for (let i = 0; i < PAQUETES; i++) {
      const [viaje, malla] = [viajes.current[i], puntos.current[i]]
      if (!malla) continue
      malla.visible = Boolean(viaje)
      if (!viaje) continue
      viaje.t += paso / VIAJE_S
      if (viaje.t >= 1) viajes.current[i] = undefined
      else malla.position.copy(viaje.recorrido.getPoint(viaje.t)).setY(malla.position.y + 0.05)
    }
    for (let i = 0; i < ONDAS; i++) {
      const [onda, malla] = [ondas.current[i], aros.current[i]]
      if (!malla) continue
      malla.visible = Boolean(onda)
      if (!onda) continue
      onda.t += paso / ONDA_S
      if (onda.t >= 1) {
        ondas.current[i] = undefined
        continue
      }
      const [x, y, z] = colocacion.sitios.get(onda.equipo)!.torre!
      malla.position.set(x, y + 0.02, z)
      malla.scale.setScalar(0.34 + onda.t * 0.62)
      const tinta = malla.material as THREE.MeshBasicMaterial
      tinta.color.set(pal[COLOR[onda.nivel]])
      tinta.opacity = 0.85 * (1 - onda.t)
    }
  })

  return (
    <>
      {Array.from({ length: PAQUETES }, (_, i) => (
        <mesh
          key={`p${i}`}
          visible={false}
          ref={(m) => {
            puntos.current[i] = m
          }}
        >
          <sphereGeometry args={[0.075, 16, 12]} />
          <meshBasicMaterial color={pal.acento} toneMapped={false} />
        </mesh>
      ))}
      {Array.from({ length: ONDAS }, (_, i) => (
        <mesh
          key={`o${i}`}
          visible={false}
          rotation={[-Math.PI / 2, 0, 0]}
          ref={(m) => {
            aros.current[i] = m
          }}
        >
          <ringGeometry args={[0.86, 1, 48]} />
          <meshBasicMaterial transparent depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
    </>
  )
}
