/**
 * La Tierra: mares y tierras pintados con los colores del tema en una textura, costas y fronteras en línea fina, una
 * retícula cada 15° y su atmósfera. Radio 1. Mapamundi de Natural Earth 1:110m (`npm run generar-mapamundi`).
 */
import { geoEquirectangular, geoPath } from 'd3-geo'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'

import { Atmosfera } from './Atmosfera'
import { reticula, segmentosEnEsfera } from './esfera'
import mapa from './mapamundi.json'

const datos = mapa as { tierras: number[][][]; fronteras: number[][] }

type Color = 'globo-oceano' | 'globo-tierra' | 'globo-costa' | 'globo-frontera' | 'globo-reticula' | 'globo-aire'

/** Una lista plana [lon, lat, …] como anillo de GeoJSON. */
const anillo = (plano: readonly number[]) => Array.from({ length: plano.length / 2 }, (_, i) => [plano[i * 2], plano[i * 2 + 1]])

function texturaTierra(pal: Record<Color, string>): THREE.CanvasTexture {
  const lienzo = document.createElement('canvas')
  lienzo.width = 2048
  lienzo.height = 1024
  const ctx = lienzo.getContext('2d')!
  ctx.fillStyle = pal['globo-oceano']
  ctx.fillRect(0, 0, lienzo.width, lienzo.height)
  const camino = geoPath(geoEquirectangular().scale(lienzo.width / (2 * Math.PI)).translate([lienzo.width / 2, lienzo.height / 2]), ctx)
  ctx.fillStyle = pal['globo-tierra']
  for (const poligono of datos.tierras) {
    ctx.beginPath()
    camino({ type: 'Polygon', coordinates: poligono.map(anillo) })
    ctx.fill('evenodd')
  }
  const textura = new THREE.CanvasTexture(lienzo)
  textura.colorSpace = THREE.SRGBColorSpace
  textura.anisotropy = 8
  return textura
}

function lineas(posiciones: Float32Array) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(posiciones, 3))
  return g
}

export function Tierra3D({ pal, oscuro }: { pal: Record<Color, string>; oscuro: boolean }) {
  const textura = useMemo(() => texturaTierra(pal), [pal])
  useEffect(() => () => textura.dispose(), [textura])
  const [costas, fronteras, malla] = useMemo(() => [segmentosEnEsfera(datos.tierras.flat()), segmentosEnEsfera(datos.fronteras, 1.0012), reticula(15)].map(lineas), [])
  useEffect(() => () => [costas, fronteras, malla].forEach((g) => g.dispose()), [costas, fronteras, malla])
  return (
    <group>
      {/* El meridiano 0 tiene que caer en +z, como en `aEsfera`. */}
      <mesh rotation={[0, -Math.PI / 2, 0]}>
        <sphereGeometry args={[1, 128, 96]} />
        <meshLambertMaterial map={textura} toneMapped={false} />
      </mesh>
      <lineSegments geometry={malla}>
        <lineBasicMaterial color={pal['globo-reticula']} transparent opacity={0.5} toneMapped={false} />
      </lineSegments>
      <lineSegments geometry={fronteras}>
        <lineBasicMaterial color={pal['globo-frontera']} toneMapped={false} />
      </lineSegments>
      <lineSegments geometry={costas}>
        <lineBasicMaterial color={pal['globo-costa']} toneMapped={false} />
      </lineSegments>
      <Atmosfera color={pal['globo-aire']} fuerza={oscuro ? 0.26 : 0.36} />
    </group>
  )
}
