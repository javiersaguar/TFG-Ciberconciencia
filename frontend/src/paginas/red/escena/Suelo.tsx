/** Las plataformas: una por zona de la red, cada vez más altas según se acercan a lo más valioso. */
import { useEffect, useMemo } from 'react'

import type { Plataforma } from '../maqueta'
import { letrero, losa, sombra } from './formas'
import type { PaletaRed } from './paleta'

export function Suelo({ plataformas, pal, oscuro }: { plataformas: readonly Plataforma[]; pal: PaletaRed; oscuro: boolean }) {
  const mancha = useMemo(() => sombra(), [])
  useEffect(() => () => mancha.dispose(), [mancha])
  return (
    <group>
      {/* Solo recoge la sombra: el fondo es el de la página. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[120, 120]} />
        <shadowMaterial transparent opacity={oscuro ? 0.42 : 0.16} color={pal['maqueta-metal']} />
      </mesh>
      {plataformas.map((p) => (
        <group key={p.id} position={p.centro}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.1, 0.004, 0.25]} renderOrder={-1}>
            <planeGeometry args={[p.medidas[0] * 1.62, p.medidas[2] * 1.5]} />
            <meshBasicMaterial map={mancha} transparent opacity={oscuro ? 0.6 : 0.3} color={oscuro ? pal['maqueta-base'] : pal['maqueta-metal']} depthWrite={false} toneMapped={false} />
          </mesh>
          <Sala p={p} pal={pal} />
        </group>
      ))}
    </group>
  )
}

function Sala({ p, pal }: { p: Plataforma; pal: PaletaRed }) {
  const [ancho, alto, fondo] = p.medidas
  const cuerpo = useMemo(() => losa([ancho, alto, fondo], 0.3), [ancho, alto, fondo])
  const nombre = useMemo(() => letrero(p.titulo, pal['texto-suave']), [p.titulo, pal])
  useEffect(() => () => cuerpo.dispose(), [cuerpo])
  useEffect(() => () => nombre.mapa.dispose(), [nombre])
  const altura = Math.min(0.42, (ancho - 0.5) / nombre.proporcion)
  return (
    <>
      <mesh geometry={cuerpo} castShadow receiveShadow>
        <meshStandardMaterial attach="material-0" color={pal['maqueta-suelo']} roughness={0.92} metalness={0} />
        <meshStandardMaterial attach="material-1" color={pal['maqueta-plataforma']} roughness={0.8} metalness={0} />
      </mesh>
      {/* El nombre de la zona, pintado en el suelo: así nunca tapa nada. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-ancho / 2 + 0.24 + (altura * nombre.proporcion) / 2, alto + 0.006, fondo / 2 - 0.14 - altura / 2]}>
        <planeGeometry args={[altura * nombre.proporcion, altura]} />
        <meshBasicMaterial map={nombre.mapa} transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </>
  )
}
