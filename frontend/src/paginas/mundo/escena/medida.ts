/**
 * Medir en píxeles dentro de la escena. Las trazas, las chinchetas y las columnas miden siempre lo mismo en la pantalla,
 * se acerque lo que se acerque el globo, como en el mapa.
 */
import * as THREE from 'three'

import type { Sitio } from '../vista'

/** Lo que mide un píxel a una unidad de distancia de la cámara. */
export const porPixel = (camara: THREE.Camera, alto: number) => (2 * Math.tan(THREE.MathUtils.degToRad((camara as THREE.PerspectiveCamera).fov) / 2)) / Math.max(1, alto)

const p = new THREE.Vector3()
/** Por cuánto hay que multiplicar algo dibujado en píxeles para que en ese punto los mida. */
export const aEscala = (punto: readonly [number, number, number], camara: THREE.Camera, alto: number) => p.set(...punto).distanceTo(camara.position) * porPixel(camara, alto)

/** Lo que mide la columna más alta. */
export const ALTO_COLUMNA = 74
/** Lo que mide una chincheta. */
export const ALTO_CHINCHETA = 24

const totalDe = (s: Sitio) => Object.values(s.llegadas ?? {}).reduce((a, n) => a + n, 0)
/** Hasta dónde sube un sitio: ahí va su nombre. */
export const altoDe = (s: Sitio, maximo: number) => (s.clase === 'ciudad' ? (totalDe(s) * ALTO_COLUMNA) / Math.max(1, maximo) : ALTO_CHINCHETA)
