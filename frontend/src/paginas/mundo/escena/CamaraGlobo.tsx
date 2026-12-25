/**
 * La cámara del globo. Entra acercándose, gira sola cuando no hay nada que mirar, vuela a lo que se le pide (`encuadre`)
 * y obedece a la mano: al arrastrar, el giro espera a que se suelte. Con movimiento reducido no vuela: cambia de sitio.
 */
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

import { debeGirar } from '@/componentes/tierra/camara'
import { direccionDeVista } from '@/componentes/tierra/esfera'

import { DISTANCIA_MUNDO, girarVista, margenDe, type Encuadre, type Sentido } from '../encuadres'

export interface OrdenGlobo {
  tipo: 'acercar' | 'alejar' | 'encuadrar' | Sentido
  n: number
}

/** El Atlántico Norte: Europa y América a la vez. */
const DE_FRENTE = new THREE.Vector3(...direccionDeVista([{ lat: 26, lon: -22 }]))
/** Lo que se deja alrededor del globo para el halo, las trazas y las columnas. */
const CON_AIRE = 1.13

interface Props {
  /** Da vueltas despacio mientras no haya encuadre. */
  girar: boolean
  encuadre?: Encuadre
  orden?: OrdenGlobo
  quieto: boolean
}

export function CamaraGlobo({ girar, encuadre, orden, quieto }: Props) {
  const { gl, size, invalidate } = useThree()
  const camara = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const controles = useRef<OrbitControls | null>(null)
  const meta = useRef<THREE.Vector3 | null>(null)
  const toque = useRef({ tocando: false, ultimo: -Infinity })
  const dentro = useRef(false)
  const margen = margenDe(size.width)

  /** La distancia a la que el globo llena el hueco. */
  const base = useMemo(() => {
    const radio = Math.max(60, Math.min(size.width - margen.izquierda - margen.derecha, size.height - margen.arriba - margen.abajo) / 2)
    const angulo = Math.atan((Math.tan(THREE.MathUtils.degToRad(camara.fov) / 2) * radio) / (size.height / 2))
    return CON_AIRE / Math.sin(angulo)
  }, [size.width, size.height, margen, camara])

  function irA(destino: THREE.Vector3, deGolpe = false) {
    if (quieto || deGolpe) {
      camara.position.copy(destino)
      camara.lookAt(0, 0, 0)
      meta.current = null
    } else meta.current = destino
    invalidate()
  }

  useEffect(() => {
    const c = new OrbitControls(camara, gl.domElement)
    c.enablePan = false
    c.enableDamping = !quieto
    c.dampingFactor = 0.08
    c.rotateSpeed = 0.55
    c.zoomSpeed = 0.7
    c.autoRotateSpeed = 0.55
    // Con el dedo se gira de lado y la página se sigue desplazando de arriba abajo.
    if (window.matchMedia?.('(pointer: coarse)').matches) gl.domElement.style.setProperty('touch-action', 'pan-y')
    const alCambiar = () => invalidate()
    const alEmpezar = () => {
      meta.current = null
      toque.current.tocando = true
    }
    const alSoltar = () => {
      toque.current = { tocando: false, ultimo: performance.now() }
    }
    c.addEventListener('change', alCambiar)
    c.addEventListener('start', alEmpezar)
    c.addEventListener('end', alSoltar)
    controles.current = c
    return () => {
      c.dispose()
      controles.current = null
    }
  }, [camara, gl, invalidate, quieto])

  // Cada vez que cambia el hueco: el globo se centra en él y conserva lo cerca que estaba.
  const antes = useRef(base)
  useEffect(() => {
    camara.setViewOffset(size.width, size.height, (margen.derecha - margen.izquierda) / 2, (margen.abajo - margen.arriba) / 2, size.width, size.height)
    if (controles.current) {
      controles.current.minDistance = base * 0.4
      controles.current.maxDistance = base * 1.6
    }
    if (!dentro.current) {
      dentro.current = true
      const sitio = DE_FRENTE.clone().multiplyScalar(base)
      irA(sitio.clone().multiplyScalar(1.3).applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.9), true)
      irA(sitio)
    } else {
      const cambio = base / antes.current
      camara.position.multiplyScalar(cambio)
      meta.current?.multiplyScalar(cambio)
    }
    antes.current = base
    invalidate()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo cuando cambia el hueco
  }, [base, size, margen])

  // A lo que hay que mirar; y cuando ya no hay nada, de vuelta a la distancia del mundo entero.
  const habia = useRef(false)
  useEffect(() => {
    if (encuadre) irA(new THREE.Vector3(...encuadre.direccion).multiplyScalar((encuadre.distancia * base) / DISTANCIA_MUNDO))
    else if (habia.current) irA(camara.position.clone().setLength(base))
    habia.current = Boolean(encuadre)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo cuando cambia lo que se mira
  }, [encuadre?.clave])

  useEffect(() => {
    if (!orden) return
    toque.current.ultimo = performance.now()
    // Las pulsaciones seguidas se suman a donde se iba, no a donde está la cámara a mitad de camino.
    const desde = (meta.current ?? camara.position).clone()
    if (orden.tipo === 'encuadrar') irA(DE_FRENTE.clone().multiplyScalar(base))
    else if (orden.tipo === 'acercar' || orden.tipo === 'alejar') irA(desde.setLength(THREE.MathUtils.clamp(desde.length() * (orden.tipo === 'acercar' ? 0.8 : 1.25), base * 0.4, base * 1.6)))
    else irA(new THREE.Vector3(...girarVista([desde.x, desde.y, desde.z], orden.tipo)))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo cuando llega una orden nueva
  }, [orden])

  useFrame((_, delta) => {
    const c = controles.current
    if (!c) return
    c.autoRotate = debeGirar({ activo: girar && !encuadre, reducido: quieto, enTransicion: meta.current !== null, tocando: toque.current.tocando, msDesdeToque: performance.now() - toque.current.ultimo })
    if (meta.current) {
      // Por fuera de la esfera: se gira la dirección y, aparte, se ajusta la distancia.
      const k = 1 - Math.exp(-Math.min(delta, 1 / 24) * 3.4)
      const [de, a] = [camara.position.clone().normalize(), meta.current.clone().normalize()]
      const angulo = de.angleTo(a)
      if (angulo > 1e-4) {
        const eje = new THREE.Vector3().crossVectors(de, a)
        if (eje.lengthSq() < 1e-10) eje.set(0, 1, 0)
        de.applyAxisAngle(eje.normalize(), angulo * k)
      }
      const [lejos, destino] = [camara.position.length(), meta.current.length()]
      const largo = lejos + (destino - lejos) * k
      camara.position.copy(de).multiplyScalar(largo)
      if (angulo < 0.002 && Math.abs(largo - destino) < 0.004) {
        camara.position.copy(meta.current)
        meta.current = null
      }
      invalidate()
    }
    if (c.update(delta) || c.autoRotate) invalidate()
    // Los rótulos se colocan después con esta misma cámara: sin esto usarían la del fotograma anterior y se despegarían al volar.
    camara.updateMatrixWorld()
  })
  return null
}
