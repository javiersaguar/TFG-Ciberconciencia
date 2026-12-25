/** El aire alrededor del globo: un halo que se apaga hacia fuera y un velo junto al borde, los dos del mismo color. */
import { useMemo } from 'react'
import * as THREE from 'three'

/** Hasta dónde llega, en radios de la Tierra. */
const RADIO = 1.16

const VERTICE = /* glsl */ `
varying vec3 vNormal;
varying vec3 vHaciaCamara;
void main() {
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vHaciaCamara = normalize(-p.xyz);
  gl_Position = projectionMatrix * p;
}`

/** Se pinta la cara de dentro de una esfera mayor: junto al globo se ve más de frente que en su silueta. */
const HALO = /* glsl */ `
uniform vec3 uColor;
uniform float uFuerza;
varying vec3 vNormal;
varying vec3 vHaciaCamara;
void main() {
  float cerca = clamp(-dot(vNormal, vHaciaCamara) / ${Math.sqrt(1 - 1 / RADIO ** 2).toFixed(4)}, 0.0, 1.0);
  gl_FragColor = vec4(uColor, pow(cerca, 2.6) * uFuerza);
  #include <colorspace_fragment>
}`

const VELO = /* glsl */ `
uniform vec3 uColor;
uniform float uFuerza;
varying vec3 vNormal;
varying vec3 vHaciaCamara;
void main() {
  float canto = 1.0 - clamp(dot(vNormal, vHaciaCamara), 0.0, 1.0);
  gl_FragColor = vec4(uColor, pow(canto, 3.0) * uFuerza);
  #include <colorspace_fragment>
}`

export function Atmosfera({ color, fuerza }: { color: string; fuerza: number }) {
  const [halo, velo] = useMemo(() => {
    const uniforms = (f: number) => ({ uColor: { value: new THREE.Color(color) }, uFuerza: { value: f } })
    const comun = { vertexShader: VERTICE, transparent: true, depthWrite: false }
    return [
      { ...comun, uniforms: uniforms(fuerza), fragmentShader: HALO, side: THREE.BackSide },
      { ...comun, uniforms: uniforms(fuerza * 0.8), fragmentShader: VELO },
    ]
  }, [color, fuerza])
  return (
    <>
      <mesh>
        <sphereGeometry args={[RADIO, 96, 64]} />
        <shaderMaterial args={[halo]} />
      </mesh>
      <mesh renderOrder={2}>
        <sphereGeometry args={[1.003, 96, 64]} />
        <shaderMaterial args={[velo]} />
      </mesh>
    </>
  )
}
