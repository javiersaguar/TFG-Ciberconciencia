/**
 * Los 177 países de Natural Earth a 1:110 millones (dominio público), los mismos en el globo y en el mapa: su dibujo en
 * plano, dónde está cada uno y cómo se iluminan en el globo.
 */
import { geoArea, geoCentroid, geoEquirectangular, geoGraticule10, geoInterpolate, geoNaturalEarth1, geoPath, type GeoPermissibleObjects } from 'd3-geo'

import type { Coordenadas } from '@/componentes/tierra/esfera'

import tierra from './tierra.json'

export const ANCHO = 1000
export const ALTO = 540

type Pais = (typeof tierra.features)[number]

const porCodigo = new Map<string, Pais[]>()
for (const f of tierra.features) porCodigo.set(f.properties.codigo, [...(porCodigo.get(f.properties.codigo) ?? []), f])

const proyeccion = geoNaturalEarth1().fitExtent([[24, 16], [ANCHO - 24, ALTO - 16]], { type: 'Sphere' })
const dibujar = geoPath(proyeccion).digits(2)

export const CONTORNO = dibujar({ type: 'Sphere' }) ?? ''
export const RETICULA = dibujar(geoGraticule10()) ?? ''
export const PAISES = tierra.features.map((f) => ({ codigo: f.properties.codigo, trazo: dibujar(f as GeoPermissibleObjects) ?? '' }))

/** Dónde cae un sitio en el plano. */
export const enPlano = ({ lat, lon }: Coordenadas): [number, number] => proyeccion([lon, lat]) ?? [0, 0]

/** El punto del camino más corto entre dos sitios a la parte `avance` (de 0 a 1). */
export function recorrido(a: Coordenadas, b: Coordenadas) {
  const entre = geoInterpolate([a.lon, a.lat], [b.lon, b.lat])
  return (avance: number): [number, number] => proyeccion(entre(Math.max(0, Math.min(1, avance)))) ?? [0, 0]
}

export interface ParteCamino {
  trazo: string
  /** Lo que mide y dónde empieza, contando el camino entero como 1. */
  largo: number
  desde: number
}

const TRAMOS = 96
/** Ese camino, dibujado. Si cruza el antimeridiano sale por un lado del mapa y vuelve por el otro: son dos partes. */
export function caminoEnPlano(a: Coordenadas, b: Coordenadas) {
  const en = recorrido(a, b)
  const partes: { puntos: [number, number][]; largo: number; desde: number }[] = []
  /** Lo dibujado hasta cada punto: el plano estira unas latitudes más que otras. */
  const hasta: number[] = []
  let total = 0
  let antes: [number, number] | undefined
  for (let i = 0; i <= TRAMOS; i++) {
    const p = en(i / TRAMOS)
    if (!antes || Math.abs(p[0] - antes[0]) > ANCHO / 2) partes.push({ puntos: [p], largo: 0, desde: total })
    else {
      const d = Math.hypot(p[0] - antes[0], p[1] - antes[1])
      const parte = partes[partes.length - 1]
      parte.puntos.push(p)
      parte.largo += d
      total += d
    }
    hasta.push(total)
    antes = p
  }
  const uno = total || 1
  return {
    en,
    partes: partes
      .filter((p) => p.puntos.length > 1)
      .map((p): ParteCamino => ({ trazo: `M${p.puntos.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join('L')}`, largo: p.largo / uno, desde: p.desde / uno })),
    /** Cuánto hay que haber dibujado para que la línea acabe donde va la cabeza. */
    dibujado(avance: number): number {
      const i = Math.max(0, Math.min(1, avance)) * TRAMOS
      const k = Math.min(TRAMOS - 1, Math.floor(i))
      return (hasta[k] + (hasta[k + 1] - hasta[k]) * (i - k)) / uno
    },
  }
}

/** El centro de la parte más grande de un país, para que Francia no se vaya hacia la Guayana ni Estados Unidos hacia Alaska. */
export function centroDePais(codigo: string): Coordenadas | null {
  const partes = (porCodigo.get(codigo) ?? []).flatMap((f): GeoPermissibleObjects[] =>
    f.geometry.type === 'MultiPolygon' ? (f.geometry.coordinates as number[][][][]).map((coordinates) => ({ type: 'Polygon', coordinates })) : [f.geometry as GeoPermissibleObjects],
  )
  if (partes.length === 0) return null
  const [lon, lat] = geoCentroid(partes.reduce((a, b) => (geoArea(b) > geoArea(a) ? b : a)))
  return { lat, lon }
}

/** Pinta unos países en un lienzo equirectangular transparente: la capa que los ilumina en el globo. */
export function pintarPaises(ctx: CanvasRenderingContext2D, ancho: number, codigos: readonly string[], color: string) {
  const camino = geoPath(geoEquirectangular().scale(ancho / (2 * Math.PI)).translate([ancho / 2, ancho / 4]), ctx)
  ctx.save()
  Object.assign(ctx, { fillStyle: color, strokeStyle: color, lineJoin: 'round', lineWidth: ancho / 900 })
  for (const pais of [...new Set(codigos)].flatMap((c) => porCodigo.get(c) ?? [])) {
    ctx.beginPath()
    camino(pais as GeoPermissibleObjects)
    ctx.globalAlpha = 0.34
    ctx.fill('evenodd')
    ctx.globalAlpha = 0.95
    ctx.stroke()
  }
  ctx.restore()
}
