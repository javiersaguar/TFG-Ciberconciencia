/**
 * Dónde va cada cosa en la maqueta 3D: las plataformas de las zonas, los equipos con su peana y las curvas de los
 * saltos.
 *
 * El eje `x` va de Internet a lo más valioso, `z` es la profundidad (hacia quien mira) e `y` la altura; una unidad es
 * más o menos un metro. El sitio de cada equipo solo depende de la red, nunca del momento: al mover el tiempo cambia lo
 * que le pasa, no dónde está. Lógica pura, sin three.js.
 */
import type { Vec3 } from '@/paginas/conciencia/maqueta'

import type { Nodo, Salto, TipoNodo, Vista } from './vista'

export interface Bloque {
  /** Centro de la base. */
  centro: Vec3
  /** Ancho (x), alto (y) y fondo (z). */
  medidas: Vec3
}

export interface Plataforma extends Bloque {
  id: string
  titulo: string
}

export interface Sitio {
  peana: Bloque
  /** Centro de la base del modelo, sobre su peana. */
  base: Vec3
  /** Dónde crece su columna de alertas, si el equipo se vigila. */
  torre?: Vec3
  /** Los dos sitios donde puede ir su rótulo: se usa el que quede más a la izquierda, o más abajo (`rotulosAlLado`). */
  rotulo: readonly [Vec3, Vec3]
}

export interface Colocacion {
  plataformas: Plataforma[]
  sitios: ReadonlyMap<string, Sitio>
  /** Los rótulos van a la izquierda de su equipo, sobre el pasillo. Con muchas zonas no caben: van delante y en una línea. */
  rotulosAlLado: boolean
  /** Desde dónde se mira la vista general. */
  mirada: Vec3
  /** Los puntos que tienen que verse, para encuadrarlo todo. */
  contorno: Vec3[]
}

/** Lo que ocupa cada modelo: de aquí salen la cima de donde nacen los saltos y la jaula de los aislados. */
export const MEDIDAS: Record<TipoNodo, Vec3> = {
  atacante: [1.2, 1.2, 1.2],
  estacion: [1.6, 1.35, 1.3],
  servidor: [0.9, 2.1, 0.95],
  dc: [1.95, 2.65, 0.95],
  datos: [1.25, 1.55, 1.25],
  backup: [1.9, 1.35, 0.95],
  web: [0.95, 2.05, 0.95],
  vpn: [1.3, 1.15, 0.85],
  correo: [1.3, 1.2, 0.85],
  ot: [1.15, 2.0, 0.8],
  desconocido: [1.0, 1.0, 1.0],
}

/** El atacante flota: no está dentro de la red. */
const FLOTACION = 0.7
const BASE = 0.2
const ESCALON = 0.4
export const ALTO_PEANA = 0.09
/** Lo que mide la columna del equipo con más alertas. */
export const ALTO_TORRE = 2.3

export const claveSitios = (v: Pick<Vista, 'id' | 'nodos'>) => `${v.id}|${v.nodos.map((n) => `${n.id}:${n.tipo}`).join()}`

export function colocar(v: Pick<Vista, 'zonas' | 'nodos'>): Colocacion {
  const grupos = v.zonas.map((z) => ({ ...z, nodos: v.nodos.filter((n) => n.zona === z.id) }))
  // Con muchas zonas, plataformas estrechas y largas, vistas desde más arriba: si no, la maqueta es una tira y los
  // equipos se tapan unos a otros.
  const apretada = grupos.length > 3
  const ancho = apretada ? 2.9 : 4.3
  const pasillo = apretada ? 1.3 : 2.4
  const paso = apretada ? 3.9 : 3.1
  const sitios = new Map<string, Sitio>()
  const plataformas = grupos.map(({ id, titulo, nodos }, i): Plataforma => {
    const x = (i - (grupos.length - 1) / 2) * (ancho + pasillo)
    const alto = BASE + i * ESCALON
    const fondo = Math.max(1.35, nodos.length) * paso + 1
    nodos.forEach((n, k) => {
      const z = (k - (nodos.length - 1) / 2) * paso - 0.25
      const conTorre = n.alertas !== undefined
      const medidas: Vec3 = [conTorre ? 3.3 : Math.min(ancho - 0.5, 2.5), ALTO_PEANA, 1.75]
      const y = alto + ALTO_PEANA
      sitios.set(n.id, {
        peana: { centro: [x, alto, z], medidas },
        base: [x - (conTorre ? 0.5 : 0), y + (n.tipo === 'atacante' ? FLOTACION : 0), z],
        torre: conTorre ? [x + 1.2, y, z] : undefined,
        rotulo: apretada ? [[x, y, z + medidas[2] / 2 + 0.08], [x, y, z - medidas[2] / 2 - 0.08]] : [[x - medidas[0] / 2 - 0.12, y, z], [x + medidas[0] / 2 + 0.12, y, z]],
      })
    })
    return { id, titulo, centro: [x, 0, 0], medidas: [ancho, alto, fondo] }
  })
  const contorno = plataformas.flatMap(({ centro: [x], medidas: [a, , f] }): Vec3[] => [
    [x - a / 2, 0, -f / 2],
    [x + a / 2, 0, -f / 2],
    [x - a / 2, 0, f / 2],
    [x + a / 2, 0, f / 2],
  ])
  // Por encima de cada equipo pasan los saltos.
  for (const n of v.nodos) {
    const [x, y, z] = cimaDe(sitios, n)
    contorno.push([x, y + 0.9, z])
  }
  return { plataformas, sitios, rotulosAlLado: !apretada, mirada: apretada ? [-0.2, 1.15, 1] : [-0.27, 0.94, 1], contorno }
}

/** El punto más alto de un equipo, donde nacen y mueren los saltos. */
export function cimaDe(sitios: Colocacion['sitios'], n: Pick<Nodo, 'id' | 'tipo'>): Vec3 {
  const [x, y, z] = sitios.get(n.id)!.base
  return [x, y + MEDIDAS[n.tipo][1] + 0.12, z]
}

export interface Curva {
  desde: Vec3
  /** El punto de control de la curva (Bézier cuadrática). */
  control: Vec3
  hasta: Vec3
}

/**
 * La curva de un salto. Sube más cuanto más largo es. Dentro de una misma zona se abre hacia un lado, para que no pase
 * por encima de los equipos que hay en medio; y si hay otro en sentido contrario, cada uno se aparta un poco.
 */
export function curvaDe(c: Colocacion, v: Pick<Vista, 'nodos' | 'saltos'>, s: Pick<Salto, 'origen' | 'destino'>): Curva | undefined {
  const nodo = (id: string) => v.nodos.find((n) => n.id === id)
  const [a, b] = [nodo(s.origen), nodo(s.destino)]
  if (!a || !b) return undefined
  const [desde, hasta] = [cimaDe(c.sitios, a), cimaDe(c.sitios, b)]
  const [dx, dz] = [hasta[0] - desde[0], hasta[2] - desde[2]]
  const largo = Math.hypot(dx, dz) || 1
  const juntos = Math.abs(dx) < 1.6
  const vuelta = v.saltos.some((x) => x.origen === s.destino && x.destino === s.origen)
  const aparte = juntos ? 1.6 + largo * 0.12 : vuelta ? 0.9 : 0
  // En la misma zona, siempre hacia la izquierda: a la derecha están las columnas de alertas.
  const lado = juntos ? Math.sign(dz) || 1 : 1
  const pico = Math.max(desde[1], hasta[1]) + 0.7 + largo * 0.14
  return {
    desde,
    hasta,
    control: [(desde[0] + hasta[0]) / 2 - (dz / largo) * aparte * lado, 2 * pico - (desde[1] + hasta[1]) / 2, (desde[2] + hasta[2]) / 2 + (dx / largo) * aparte],
  }
}

export function puntoEn({ desde, control, hasta }: Curva, t: number): Vec3 {
  const u = 1 - t
  const eje = (i: 0 | 1 | 2) => u * u * desde[i] + 2 * u * t * control[i] + t * t * hasta[i]
  return [eje(0), eje(1), eje(2)]
}

/**
 * El recorrido de un cable: por el suelo de su sala hasta el borde, baja al pasillo, sigue por él y sube a la otra. En
 * la misma sala pasa por detrás de los equipos.
 */
export function recorridoCable(c: Colocacion, a: string, b: string): Vec3[] | undefined {
  const [p, q] = [c.sitios.get(a), c.sitios.get(b)]
  if (!p || !q) return undefined
  const [x0, y0, z0] = p.peana.centro
  const [x1, y1, z1] = q.peana.centro
  const raso = 0.02
  if (Math.abs(x0 - x1) < 0.5) {
    const x = x0 - p.peana.medidas[0] / 2 - 0.22
    return [[x0, y0 + raso, z0], [x, y0 + raso, z0], [x, y1 + raso, z1], [x1, y1 + raso, z1]]
  }
  const sentido = Math.sign(x1 - x0)
  const borde = (x: number, s: number) => {
    const sala = c.plataformas.find((s2) => Math.abs(s2.centro[0] - x) < 0.5)!
    return x + (s * sala.medidas[0]) / 2 + s * 0.05
  }
  const [salida, llegada] = [borde(x0, sentido), borde(x1, -sentido)]
  const pasillo = (salida + borde(x0 + sentido * (Math.abs(c.plataformas[1].centro[0] - c.plataformas[0].centro[0])), -sentido)) / 2
  return [
    [x0, y0 + raso, z0],
    [salida, y0 + raso, z0],
    [salida, raso, z0],
    [pasillo, raso, z0],
    [pasillo, raso, z1],
    [llegada, raso, z1],
    [llegada, y1 + raso, z1],
    [x1, y1 + raso, z1],
  ]
}

/** Hacia dónde mira la cámara cuando sigue el ataque: el salto entero, o el equipo con sus vecinos. */
export function encuadreDelFoco(c: { sitios: ReadonlyMap<string, { base: Vec3 }> }, foco: { desde: string; hasta: string }): { objetivo: Vec3; radio: number } | undefined {
  const [a, b] = [c.sitios.get(foco.desde)?.base, c.sitios.get(foco.hasta)?.base]
  if (!b) return undefined
  const desde = a ?? b
  return {
    objetivo: [(desde[0] + b[0]) / 2, (desde[1] + b[1]) / 2 + 0.8, (desde[2] + b[2]) / 2],
    radio: Math.max(3.4, Math.hypot(b[0] - desde[0], b[2] - desde[2]) / 2 + 2.3),
  }
}
