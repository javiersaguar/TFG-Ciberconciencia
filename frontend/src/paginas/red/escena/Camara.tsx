/**
 * La cámara de la maqueta: entra volando a la vista general, vuela a cada salto si se sigue el ataque y se puede girar,
 * desplazar y acercar a mano. Con movimiento reducido no vuela: cambia de sitio.
 */
import { useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

import type { Vec3 } from '@/paginas/conciencia/maqueta'

import { encuadreDelFoco } from '../maqueta'
import type { Foco } from '../vista'

export interface MandoCamara {
  /** Vuela a cada salto. Si no, la vista es la general. */
  seguir: boolean
  /** Da vueltas despacio alrededor de la red. */
  girar: boolean
  orden?: { tipo: 'encuadrar' | 'acercar' | 'alejar'; n: number }
}

/** Lo que hay que saber de una escena para moverse por ella. */
export interface Encuadrable {
  /** Los puntos que tienen que verse en la vista general. */
  contorno: readonly Vec3[]
  /** Desde dónde se mira. */
  mirada: Vec3
  /** A dónde se puede volar. */
  sitios: ReadonlyMap<string, { base: Vec3 }>
}

/** Los márgenes que se le dejan a lo que va encima del lienzo, en píxeles. */
export interface Margen {
  izquierda: number
  derecha: number
  abajo: number
  arriba: number
}

interface Sitio {
  pos: THREE.Vector3
  obj: THREE.Vector3
}

const DE_CERCA = new THREE.Vector3(-0.5, 0.72, 1).normalize()

/** El sitio desde el que la red entera llena el hueco que dejan los márgenes: se busca la distancia y luego se centra. */
function general(camara: THREE.PerspectiveCamera, { contorno, mirada }: Encuadrable, margen: Margen, tamano: { width: number; height: number }): Sitio {
  const prueba = camara.clone()
  const desde = new THREE.Vector3(...mirada).normalize()
  const hueco = {
    izquierda: -1 + (2 * margen.izquierda) / tamano.width,
    derecha: 1 - (2 * margen.derecha) / tamano.width,
    abajo: -1 + (2 * margen.abajo) / tamano.height,
    arriba: 1 - (2 * margen.arriba) / tamano.height,
  }
  const puntos = contorno.map((c) => new THREE.Vector3(...c))
  const obj = new THREE.Box3().setFromPoints(puntos).getCenter(new THREE.Vector3())
  const p = new THREE.Vector3()
  const colocar = (d: number) => {
    prueba.position.copy(obj).addScaledVector(desde, d)
    prueba.lookAt(obj)
    prueba.updateMatrixWorld()
    prueba.updateProjectionMatrix()
  }
  const caja = () => {
    const xs: number[] = []
    const ys: number[] = []
    for (const punto of puntos) {
      p.copy(punto).project(prueba)
      xs.push(p.x)
      ys.push(p.y)
    }
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
  }
  let lejos = 160
  for (let pasada = 0; pasada < 3; pasada++) {
    let cerca = 2
    lejos = 160
    for (let i = 0; i < 26; i++) {
      const d = (cerca + lejos) / 2
      colocar(d)
      const c = caja()
      if (c.x1 - c.x0 <= hueco.derecha - hueco.izquierda && c.y1 - c.y0 <= hueco.arriba - hueco.abajo) lejos = d
      else cerca = d
    }
    colocar(lejos)
    const c = caja()
    const [dx, dy] = [(hueco.izquierda + hueco.derecha - c.x0 - c.x1) / 2, (hueco.abajo + hueco.arriba - c.y0 - c.y1) / 2]
    const escala = lejos * Math.tan(THREE.MathUtils.degToRad(prueba.fov) / 2)
    obj.addScaledVector(new THREE.Vector3().setFromMatrixColumn(prueba.matrixWorld, 0), -dx * escala * prueba.aspect)
    obj.addScaledVector(new THREE.Vector3().setFromMatrixColumn(prueba.matrixWorld, 1), -dy * escala)
  }
  colocar(lejos)
  return { pos: prueba.position.clone(), obj }
}

interface Props {
  colocacion: Encuadrable
  mando: MandoCamara
  foco?: Foco
  elegido?: string
  /** A qué distancia se queda de lo elegido, como mucho. */
  cerca?: number
  margen: Margen
  /** Sin él, la cámara no se puede mover a mano. */
  libre: boolean
  quieto: boolean
}

export function Camara({ colocacion, mando: { seguir, girar, orden }, foco, elegido, cerca = 19, margen, libre, quieto }: Props) {
  const { gl, size, invalidate } = useThree()
  const camara = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const controles = useRef<OrbitControls | null>(null)
  const meta = useRef<Sitio | null>(null)
  /** Se ha movido a mano: no se recoloca sola al cambiar el tamaño. */
  const tocada = useRef(false)
  const entrada = useRef(!quieto)

  const irA = useCallback(
    (sitio: Sitio, deGolpe = false) => {
      if (deGolpe || quieto || !controles.current) {
        camara.position.copy(sitio.pos)
        controles.current?.target.copy(sitio.obj)
        controles.current?.update()
        meta.current = null
      } else meta.current = sitio
      invalidate()
    },
    [camara, invalidate, quieto],
  )

  useEffect(() => {
    const c = new OrbitControls(camara, gl.domElement)
    c.enabled = libre
    c.enableDamping = !quieto
    c.dampingFactor = 0.09
    c.screenSpacePanning = true
    c.minDistance = 5
    c.maxDistance = 70
    c.minPolarAngle = 0.12
    c.maxPolarAngle = Math.PI * 0.46
    c.autoRotateSpeed = 0.9
    // En una pantalla táctil, un dedo desplaza la página y dos mueven la maqueta.
    if (window.matchMedia?.('(pointer: coarse)').matches) {
      c.touches = { ONE: null, TWO: THREE.TOUCH.DOLLY_ROTATE }
      gl.domElement.style.setProperty('touch-action', 'pan-y')
    }
    const alCambiar = () => invalidate()
    const alEmpezar = () => {
      meta.current = null
      tocada.current = true
    }
    c.addEventListener('change', alCambiar)
    c.addEventListener('start', alEmpezar)
    controles.current = c
    return () => {
      c.dispose()
      controles.current = null
    }
  }, [camara, gl, invalidate, libre, quieto])

  useEffect(() => {
    if (!controles.current) return
    controles.current.autoRotate = girar && !quieto
    invalidate()
  }, [girar, quieto, invalidate])

  // La vista general, al empezar y al cambiar de red o de tamaño. La primera vez llega volando desde más lejos.
  useEffect(() => {
    if (tocada.current && !entrada.current) return
    const sitio = general(camara, colocacion, margen, size)
    if (entrada.current) {
      entrada.current = false
      const lejos = sitio.pos.clone().sub(sitio.obj).multiplyScalar(1.22).applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.42)
      irA({ pos: sitio.obj.clone().add(lejos), obj: sitio.obj }, true)
      irA(sitio)
    } else irA(sitio, true)
  }, [colocacion, margen, size, camara, irA])

  const primero = useRef(true)
  useEffect(() => {
    if (primero.current) {
      primero.current = false
      if (!seguir) return
    }
    const encuadre = seguir && foco ? encuadreDelFoco(colocacion, foco) : undefined
    if (encuadre) {
      const obj = new THREE.Vector3(...encuadre.objetivo)
      const lejos = encuadre.radio / Math.tan(THREE.MathUtils.degToRad(camara.fov) / 2) / Math.min(1, camara.aspect / 1.15)
      irA({ obj, pos: obj.clone().addScaledVector(DE_CERCA, lejos) })
    } else {
      tocada.current = false
      irA(general(camara, colocacion, margen, size))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo cuando se da un salto nuevo o se cambia de modo
  }, [seguir, foco?.clave])

  useEffect(() => {
    const sitio = elegido && colocacion.sitios.get(elegido)
    if (!sitio || seguir || !controles.current) return
    const obj = new THREE.Vector3(...sitio.base).add(new THREE.Vector3(0, 0.8, 0))
    const mirada = camara.position.clone().sub(controles.current.target)
    irA({ obj, pos: obj.clone().add(mirada.setLength(Math.min(mirada.length(), cerca))) })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al elegir otro equipo
  }, [elegido])

  useEffect(() => {
    if (!orden || !controles.current) return
    if (orden.tipo === 'encuadrar') {
      tocada.current = false
      irA(general(camara, colocacion, margen, size))
      return
    }
    const obj = controles.current.target.clone()
    irA({ obj, pos: camara.position.clone().sub(obj).multiplyScalar(orden.tipo === 'acercar' ? 0.76 : 1.3).add(obj) })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo cuando llega una orden nueva
  }, [orden])

  useFrame((_, delta) => {
    const c = controles.current
    if (!c) return
    const { current: sitio } = meta
    if (sitio) {
      const k = 1 - Math.exp(-Math.min(delta, 1 / 24) * 3.1)
      camara.position.lerp(sitio.pos, k)
      c.target.lerp(sitio.obj, k)
      // Mientras vuela no gira: si no, los dos tiran de la cámara y el vuelo no acaba nunca.
      const giro = c.autoRotate
      c.autoRotate = false
      c.update(delta)
      c.autoRotate = giro
      if (camara.position.distanceTo(sitio.pos) < 0.02 && c.target.distanceTo(sitio.obj) < 0.02) meta.current = null
      invalidate()
    } else if (c.update(delta) || c.autoRotate) invalidate()
    // Los rótulos se colocan después con esta misma cámara: sin esto usarían la del fotograma anterior y se despegarían al volar.
    camara.updateMatrixWorld()
  })
  return null
}
