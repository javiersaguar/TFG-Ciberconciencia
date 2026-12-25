/**
 * Una traza por el camino más corto entre dos sitios, por encima de la superficie.
 *
 * Las del flujo salen de su origen con la cabeza encendida, llegan (se abre un anillo) y se borran. Las de un ataque
 * crecen y se quedan; mientras avanza, una cuenta las recorre: por ahí está pasando algo. Con movimiento reducido
 * aparecen ya hechas, con su punta.
 */
import { useFrame } from '@react-three/fiber'
import { memo, useEffect, useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'

import { aEsfera, arcoGeodesico, type Vec3 } from '@/componentes/tierra/esfera'

import { RASTRO_MS, VUELO_MS } from '../flujo'
import type { Traza } from '../vista'
import { aEscala, porPixel } from './medida'
import { colorDe, type PaletaMundo } from './paleta'

/** Medio ancho de la línea, en píxeles. */
const FINA = 1.35
const NORMAL = 1.8
const GRUESA = 2.5
/** Lo que tarda en crecer una traza que se queda. */
const CRECER_S = 1.1
/** Cuándo empieza a borrarse una del flujo. */
const BORRAR_MS = VUELO_MS + 1400

const FRENTE = new THREE.Vector3(0, 0, 1)
/** Una punta de flecha plana, en píxeles y mirando a la derecha: su vértice es el origen. */
const FLECHA = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -10, 5.5, 0, -10, -5.5, 0], 3))
const [cerca, lejos] = [new THREE.Vector3(), new THREE.Vector3()]
/** El radio con el que se construye el tubo. El que se ve lo pone el sombreador. */
const HILO = 0.001

/** El tubo se hincha en la cabeza y en la cuenta: así se ven sobre cualquier fondo, sin depender del brillo. */
const VERTICE = /* glsl */ `
uniform float uCabeza;
uniform float uVuela;
uniform float uCuenta;
uniform float uLargo;
uniform float uAncho;
uniform float uPixel;
varying float vEn;
void main() {
  vEn = uv.x;
  vec3 centro = position - normal * ${HILO};
  float pixel = -(modelViewMatrix * vec4(centro, 1.0)).z * uPixel;
  float cerca = 7.0 * pixel / uLargo;
  float enCabeza = (uv.x - uCabeza) / cerca;
  float enCuenta = (uv.x - uCuenta) / cerca;
  float hinchado = exp(-enCabeza * enCabeza) * uVuela * 1.9 + (uCuenta < 0.0 ? 0.0 : exp(-enCuenta * enCuenta) * 1.5);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(centro + normal * uAncho * (1.0 + hinchado) * pixel, 1.0);
}`

const FRAGMENTO = /* glsl */ `
uniform vec3 uColor;
uniform float uCabeza;
uniform float uVuela;
uniform float uFondo;
uniform float uOpacidad;
uniform float uRayas;
varying float vEn;
void main() {
  if (vEn > uCabeza + 0.004) discard;
  if (uRayas > 0.0 && fract(vEn * uRayas) > 0.55) discard;
  float estela = smoothstep(uCabeza - 0.4, uCabeza, vEn) * uVuela;
  gl_FragColor = vec4(uColor, max(uFondo, estela) * uOpacidad);
  #include <colorspace_fragment>
}`

const entre01 = (v: number) => Math.max(0, Math.min(1, v))

interface Props {
  traza: Traza
  pal: PaletaMundo
  elegida: boolean
  /** Se mira otra: esta pasa a segundo plano. */
  atenuada: boolean
  reloj: RefObject<number>
  enMarcha: boolean
  quieto: boolean
  alElegir: (id: string) => void
  alSenalar: (id: string | undefined) => void
}

export const Traza3D = memo(function Traza3D({ traza, pal, elegida, atenuada, reloj, enMarcha, quieto, alElegir, alSenalar }: Props) {
  const { id, desde, hasta, tono, sale, ultima } = traza
  const fija = sale === undefined
  const ancho = elegida || ultima ? GRUESA : fija ? NORMAL : FINA
  const color = pal[colorDe(tono)]
  const { curva, largo, tubo, zona, llegada } = useMemo(() => {
    const curva = new THREE.CatmullRomCurve3(arcoGeodesico({ lat: desde.lat, lon: desde.lon }, { lat: hasta.lat, lon: hasta.lon }, 64).map((p) => new THREE.Vector3(...p)))
    const suelo = aEsfera(hasta.lat, hasta.lon, 1.003)
    return {
      curva,
      largo: curva.getLength(),
      tubo: new THREE.TubeGeometry(curva, 160, HILO, 10, false),
      zona: new THREE.TubeGeometry(curva, 40, 0.028, 6, false),
      llegada: { suelo, giro: new THREE.Quaternion().setFromUnitVectors(FRENTE, new THREE.Vector3(...suelo).normalize()) },
    }
  }, [desde.lat, desde.lon, hasta.lat, hasta.lon])
  useEffect(
    () => () => {
      tubo.dispose()
      zona.dispose()
    },
    [tubo, zona],
  )
  const material = useMemo(
    () => ({
      uniforms: {
        uColor: { value: new THREE.Color(color) },
        uCabeza: { value: 0 },
        uVuela: { value: 0 },
        uCuenta: { value: -1 },
        uLargo: { value: largo },
        uAncho: { value: ancho },
        uPixel: { value: 0 },
        uFondo: { value: fija ? 1 : 0.5 },
        uOpacidad: { value: 1 },
        uRayas: { value: tono === 'cortada' ? Math.round(largo / 0.045) : 0 },
      },
      vertexShader: VERTICE,
      fragmentShader: FRAGMENTO,
      transparent: true,
      depthWrite: false,
    }),
    [color, largo, ancho, fija, tono],
  )

  const linea = useRef<THREE.ShaderMaterial>(null)
  const anillo = useRef<THREE.Mesh>(null)
  const punta = useRef<THREE.Mesh>(null)
  /** Por dónde va, de 0 a 1. Si una que volaba se elige, sigue desde donde estaba. */
  const cabeza = useRef(quieto ? 1 : 0)
  useFrame(({ camera, clock, invalidate, size }, delta) => {
    let opacidad = atenuada ? 0.22 : 1
    let tras = -1
    if (sale === undefined) {
      cabeza.current = Math.min(1, cabeza.current + Math.min(delta, 1 / 24) / CRECER_S)
      if (cabeza.current < 1) invalidate()
    } else {
      const edad = reloj.current - sale
      cabeza.current = quieto ? 1 : entre01(edad / VUELO_MS)
      opacidad *= 1 - entre01((edad - BORRAR_MS) / (RASTRO_MS - BORRAR_MS)) ** 2
      tras = (edad - VUELO_MS) / 900
    }
    if (linea.current) {
      const u = linea.current.uniforms
      u.uPixel.value = porPixel(camera, size.height)
      u.uCabeza.value = cabeza.current
      u.uVuela.value = quieto ? 0 : cabeza.current < 1 ? 1 : fija ? 0 : entre01(1 - tras)
      u.uCuenta.value = tono === 'ataque' && enMarcha && !quieto && cabeza.current >= 1 ? (clock.elapsedTime / (1 + largo)) % 1 : -1
      u.uOpacidad.value = opacidad
    }
    const hecha = cabeza.current >= 1
    if (punta.current) {
      punta.current.visible = hecha
      if (hecha) {
        // Plana y de cara a quien mira, como en el mapa: un cono que baja hacia el suelo, desde arriba, parece una bola.
        const k = aEscala(llegada.suelo, camera, size.height)
        curva.getPointAt(1 - Math.min(0.4, (12 * k) / largo), lejos).project(camera)
        curva.getPointAt(1 - Math.min(0.3, (4 * k) / largo), cerca)
        punta.current.position.copy(cerca)
        cerca.project(camera)
        punta.current.quaternion.copy(camera.quaternion)
        punta.current.rotateZ(Math.atan2(cerca.y - lejos.y, (cerca.x - lejos.x) * (size.width / size.height)))
        punta.current.scale.setScalar(k * (ancho > NORMAL ? 1.15 : 1))
      }
    }
    if (anillo.current) {
      anillo.current.visible = !quieto && tras >= 0 && tras <= 1
      anillo.current.scale.setScalar(aEscala(llegada.suelo, camera, size.height) * (6 + tras * 15))
      ;(anillo.current.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - tras) * (atenuada ? 0.3 : 1)
    }
  })
  return (
    <group>
      <mesh geometry={tubo} renderOrder={3} frustumCulled={false}>
        <shaderMaterial ref={linea} args={[material]} />
      </mesh>
      {(fija || quieto) && tono !== 'cortada' && (
        <mesh ref={punta} geometry={FLECHA} renderOrder={3} visible={false}>
          <meshBasicMaterial color={color} transparent opacity={atenuada ? 0.22 : 1} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
        </mesh>
      )}
      {!fija && (
        <mesh ref={anillo} position={llegada.suelo as Vec3} quaternion={llegada.giro} visible={false} renderOrder={3}>
          <ringGeometry args={[0.8, 1, 48]} />
          <meshBasicMaterial color={color} transparent opacity={0} depthWrite={false} toneMapped={false} />
        </mesh>
      )}
      {/* Más gruesa e invisible, para poder pulsarla. */}
      <mesh
        geometry={zona}
        onClick={(e) => {
          e.stopPropagation()
          alElegir(id)
        }}
        onPointerOver={(e) => {
          e.stopPropagation()
          alSenalar(id)
        }}
        onPointerOut={() => alSenalar(undefined)}
      >
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  )
})
