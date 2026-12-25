/** Las geometrías y texturas de la maqueta que no trae three.js. */
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

import type { Vec3 } from '@/paginas/conciencia/maqueta'

import type { Curva } from '../maqueta'

function rectangulo(ancho: number, fondo: number, radio: number): THREE.Shape {
  const [x, y] = [ancho / 2 - radio, fondo / 2 - radio]
  return new THREE.Shape()
    .absarc(x, y, radio, 0, Math.PI / 2, false)
    .absarc(-x, y, radio, Math.PI / 2, Math.PI, false)
    .absarc(-x, -y, radio, Math.PI, Math.PI * 1.5, false)
    .absarc(x, -y, radio, Math.PI * 1.5, Math.PI * 2, false)
    .closePath() as THREE.Shape
}

/** Una losa con las esquinas y los cantos redondeados, apoyada en y = 0. Grupo 0: las caras; grupo 1: los cantos. */
export function losa([ancho, alto, fondo]: Vec3, radio: number, bisel = 0.035): THREE.BufferGeometry {
  const forma = rectangulo(ancho - 2 * bisel, fondo - 2 * bisel, radio)
  const g = new THREE.ExtrudeGeometry(forma, { depth: alto - 2 * bisel, bevelThickness: bisel, bevelSize: bisel, bevelSegments: 3, curveSegments: 10 })
  return g.rotateX(-Math.PI / 2).translate(0, bisel, 0)
}

/** Un cordón alrededor de una peana, continuo o a trazos, apoyado en y = 0. */
export function cordon(ancho: number, fondo: number, radio: number, grosor: number, discontinuo: boolean): THREE.BufferGeometry {
  const puntos = rectangulo(ancho, fondo, radio).getSpacedPoints(220).map((p) => new THREE.Vector3(p.x, 0, p.y))
  const curva = new THREE.CatmullRomCurve3(puntos.slice(0, -1), true)
  if (!discontinuo) return new THREE.TubeGeometry(curva, 220, grosor, 8, true)
  const largo = curva.getLength()
  const cuantos = Math.round(largo / 0.3)
  const trazos = Array.from({ length: cuantos }, (_, i) => {
    const tramo = [0, 0.25, 0.5, 0.75, 1].map((t) => curva.getPointAt((i + t * 0.56) / cuantos))
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tramo), 4, grosor, 8, false)
  })
  const unidos = mergeGeometries(trazos)
  trazos.forEach((t) => t.dispose())
  return unidos
}

export const curvaTres = (c: Curva) => new THREE.QuadraticBezierCurve3(new THREE.Vector3(...c.desde), new THREE.Vector3(...c.control), new THREE.Vector3(...c.hasta))

/** Un recorrido de tramos rectos con las esquinas redondeadas. */
export function camino(puntos: readonly Vec3[], radio = 0.22): THREE.CurvePath<THREE.Vector3> {
  const v = puntos.map((p) => new THREE.Vector3(...p)).filter((p, i, todos) => i === 0 || p.distanceTo(todos[i - 1]) > 0.01)
  const recorrido = new THREE.CurvePath<THREE.Vector3>()
  let desde = v[0]
  for (let i = 1; i < v.length - 1; i++) {
    const [antes, despues] = [v[i].distanceTo(desde), v[i].distanceTo(v[i + 1])]
    const r = Math.min(radio, antes * 0.45, despues * 0.45)
    const a = v[i].clone().lerp(desde, r / antes)
    const b = v[i].clone().lerp(v[i + 1], r / despues)
    recorrido.add(new THREE.LineCurve3(desde, a))
    recorrido.add(new THREE.QuadraticBezierCurve3(a, v[i], b))
    desde = b
  }
  recorrido.add(new THREE.LineCurve3(desde, v.at(-1)!))
  return recorrido
}

function lienzo(ancho: number, alto: number) {
  const c = document.createElement('canvas')
  c.width = ancho
  c.height = alto
  return [c, c.getContext('2d')!] as const
}

function textura(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** Un resplandor redondo que se apaga hacia fuera. Se tiñe con el color del material. */
export function resplandor(): THREE.CanvasTexture {
  const [c, p] = lienzo(128, 128)
  const g = p.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.45, 'rgba(255,255,255,0.5)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  p.fillStyle = g
  p.fillRect(0, 0, 128, 128)
  return textura(c)
}

/** La sombra que deja una losa donde se apoya: un rectángulo muy difuminado. */
export function sombra(): THREE.CanvasTexture {
  const [c, p] = lienzo(256, 256)
  p.filter = 'blur(18px)'
  p.fillStyle = 'white'
  p.beginPath()
  p.roundRect(48, 48, 160, 160, 20)
  p.fill()
  return textura(c)
}

/** Un rótulo pintado, con su proporción de ancho a alto. */
export function letrero(texto: string, color: string): { mapa: THREE.CanvasTexture; proporcion: number } {
  const cuerpo = 72
  const fuente = `600 ${cuerpo}px Inter, system-ui, sans-serif`
  const [, medida] = lienzo(1, 1)
  medida.font = fuente
  const ancho = Math.ceil(medida.measureText(texto).width) + 16
  const [c, p] = lienzo(ancho, 104)
  p.font = fuente
  p.fillStyle = color
  p.textBaseline = 'middle'
  p.fillText(texto, 8, 54)
  return { mapa: textura(c), proporcion: ancho / 104 }
}
