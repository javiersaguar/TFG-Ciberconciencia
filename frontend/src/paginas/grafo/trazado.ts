/**
 * La geometría del dibujo para el hueco que haya en pantalla. Lógica pura.
 *
 * Las tarjetas miden siempre lo mismo y lo que se estira es la distancia entre ellas, así que la letra no se encoge.
 * Solo cuando sobra mucho sitio crece todo a la vez, para que se lea desde lejos.
 */
import { claveTramo, PIEZAS, TRAMOS, ZONAS, type IdPieza, type Pieza, type Tramo, type Zona } from './piezas'

export interface Medida {
  ancho: number
  alto: number
}
export interface Caja extends Medida {
  x: number
  y: number
}
type Punto = readonly [number, number]

const TARJETA: Medida = { ancho: 188, alto: 96 }
/** Lo que la zona asoma alrededor de sus tarjetas; arriba, además, va su nombre. */
const BORDE = { lado: 14, arriba: 30, abajo: 12 }
/** Por debajo de esto las líneas no tendrían sitio. */
const MINIMO: Medida = { ancho: 1000, alto: 606 }
/** A partir de aquí, en vez de separar más las tarjetas, crece todo. */
const COMODO: Medida = { ancho: 1156, alto: 660 }
const ESCALA = { minima: 0.7, maxima: 1.35 }
/** Lo que se deja libre alrededor, y abajo para la leyenda y los botones. */
const AIRE = 12
const PIE = 46

const entre = (minimo: number, n: number, maximo: number) => Math.min(maximo, Math.max(minimo, n))

export interface Lienzo extends Medida {
  escala: number
}

/** El tamaño del dibujo, en sus propias unidades, y cuánto se amplía al ponerlo en el marco. */
export function medirLienzo(marco: Medida): Lienzo {
  const [ancho, alto] = [marco.ancho - AIRE * 2, marco.alto - AIRE * 2 - PIE]
  const crece = Math.min(ancho / COMODO.ancho, alto / COMODO.alto)
  const cabe = Math.min(ancho / MINIMO.ancho, alto / MINIMO.alto)
  const escala = crece > 1 ? Math.min(crece, ESCALA.maxima) : entre(ESCALA.minima, cabe, 1)
  return {
    escala,
    ancho: Math.round(entre(MINIMO.ancho, ancho / escala, COMODO.ancho * 1.25)),
    alto: Math.round(entre(MINIMO.alto, alto / escala, COMODO.alto * 1.15)),
  }
}

export interface Rotulo {
  x: number
  y: number
  ancla: 'middle' | 'start'
  lineas: string[]
  /** El nombre de un canal o de una tabla. */
  mono: boolean
}

export interface Linea {
  tramo: Tramo
  clave: string
  d: string
  rotulo: Rotulo | undefined
}

export interface Trazado {
  cajas: Record<IdPieza, Caja>
  zonas: { zona: Zona; caja: Caja }[]
  lineas: Linea[]
}

export function trazar(lienzo: Medida): Trazado {
  const paso = {
    x: (lienzo.ancho - BORDE.lado * 2 - TARJETA.ancho) / 3,
    y: (lienzo.alto - BORDE.arriba - BORDE.abajo - TARJETA.alto) / 3,
  }
  const cajaDe = (p: Pieza): Caja => ({
    x: BORDE.lado + p.columna * paso.x,
    y: BORDE.arriba + p.fila * paso.y,
    ancho: TARJETA.ancho,
    alto: ((p.filas ?? 1) - 1) * paso.y + TARJETA.alto,
  })
  const cajaDeZona = (z: Zona): Caja => ({
    x: z.columna * paso.x,
    y: z.fila * paso.y,
    ancho: (z.columnas - 1) * paso.x + TARJETA.ancho + BORDE.lado * 2,
    alto: (z.filas - 1) * paso.y + TARJETA.alto + BORDE.arriba + BORDE.abajo,
  })
  const cajas = Object.fromEntries(PIEZAS.map((p) => [p.id, cajaDe(p)])) as Record<IdPieza, Caja>
  // Las que rodean pasan por el hueco que queda entre la fila de arriba y las demás.
  const calle = (TARJETA.alto + BORDE.arriba + BORDE.abajo + paso.y) / 2
  return {
    cajas,
    zonas: ZONAS.map((zona) => ({ zona, caja: cajaDeZona(zona) })),
    lineas: TRAMOS.map((tramo) => {
      const clave = claveTramo(tramo)
      const camino = (RODEOS[clave] ?? directo)(cajas[tramo.desde], cajas[tramo.hasta], calle)
      return { tramo, clave, d: redondear(camino.puntos), rotulo: rotular(tramo, camino) }
    }),
  }
}

/* --- Los caminos --------------------------------------------------------------------------------------------------- */

interface Camino {
  puntos: Punto[]
  /** Dónde va el nombre y cuánto sitio tiene. */
  nombre: { x: number; y: number; ancla: Rotulo['ancla']; sitio: number }
}

/** La punta de la flecha se queda a un paso de la tarjeta. */
const HOLGURA = 3

/** De una tarjeta a la de al lado: por el medio de la más baja, para que las que salen del almacén lleguen rectas. */
function directo(a: Caja, b: Caja): Camino {
  if (a.x === b.x) {
    const x = a.x + a.ancho / 2
    const [y0, y1] = b.y > a.y ? [a.y + a.alto, b.y - HOLGURA] : [a.y, b.y + b.alto + HOLGURA]
    return { puntos: [[x, y0], [x, y1]], nombre: { x: x + 9, y: (y0 + y1) / 2, ancla: 'start', sitio: a.ancho / 2 + BORDE.lado - 12 } }
  }
  const baja = a.alto <= b.alto ? a : b
  const y = baja.y + baja.alto / 2
  const [x0, x1] = b.x > a.x ? [a.x + a.ancho, b.x - HOLGURA] : [a.x, b.x + b.ancho + HOLGURA]
  return { puntos: [[x0, y], [x1, y]], nombre: { x: (x0 + x1) / 2, y: y - 12, ancla: 'middle', sitio: Math.abs(x1 - x0) - 6 } }
}

/** Las que no van a la tarjeta de al lado. */
const RODEOS: Record<string, (a: Caja, b: Caja, calle: number) => Camino> = {
  'normalizador-clickhouse': (a, b, calle) => {
    const [x0, x1] = [a.x + 30, b.x + b.ancho - 40]
    return { puntos: [[x0, a.y + a.alto], [x0, calle], [x1, calle], [x1, b.y - HOLGURA]], nombre: { x: (x0 + x1) / 2, y: calle - 10, ancla: 'middle', sitio: x0 - x1 - 24 } }
  },
  'deteccion-dlq': (a, b, calle) => {
    const [y, x0, x1] = [a.y + a.alto / 2, (a.x + a.ancho + b.x) / 2, b.x + 60]
    return { puntos: [[a.x + a.ancho, y], [x0, y], [x0, calle], [x1, calle], [x1, b.y + b.alto + HOLGURA]], nombre: { x: (x0 + x1) / 2, y: calle - 10, ancla: 'middle', sitio: x1 - x0 - 16 } }
  },
  'grafo-scoring': (a, b) => {
    const [y0, y1, x] = [a.y + a.alto - 20, b.y + b.alto / 2, (b.x + b.ancho + a.x) / 2]
    return { puntos: [[a.x, y0], [x, y0], [x, y1], [b.x + b.ancho + HOLGURA, y1]], nombre: { x: x + 9, y: (y0 + y1) / 2, ancla: 'start', sitio: 60 } }
  },
}

/** Una línea quebrada con las esquinas redondeadas. */
export function redondear(puntos: readonly Punto[], radio = 12): string {
  const n = (v: number) => Number(v.toFixed(1))
  const partes = [`M${n(puntos[0][0])},${n(puntos[0][1])}`]
  for (let i = 1; i < puntos.length; i += 1) {
    const [a, b, c] = [puntos[i - 1], puntos[i], puntos.at(i + 1)]
    if (!c) {
      partes.push(`L${n(b[0])},${n(b[1])}`)
      continue
    }
    const entra = Math.hypot(b[0] - a[0], b[1] - a[1])
    const sale = Math.hypot(c[0] - b[0], c[1] - b[1])
    const r = Math.min(radio, entra / 2, sale / 2)
    partes.push(
      `L${n(b[0] - ((b[0] - a[0]) / entra) * r)},${n(b[1] - ((b[1] - a[1]) / entra) * r)}`,
      `Q${n(b[0])},${n(b[1])} ${n(b[0] + ((c[0] - b[0]) / sale) * r)},${n(b[1] + ((c[1] - b[1]) / sale) * r)}`,
    )
  }
  return partes.join(' ')
}

/** Lo que ocupa un texto, aproximado: a 12 px la letra de ancho fijo y a 13 la normal. */
const mide = (texto: string, mono: boolean) => texto.length * (mono ? 7.3 : 6.6)

/** El canal por el que viaja, si cabe; si no, qué lleva, aunque sea en dos líneas. */
function rotular({ canal, que }: Tramo, { nombre: { sitio, ...donde } }: Camino): Rotulo | undefined {
  if (canal && mide(canal, true) <= sitio) return { ...donde, lineas: [canal], mono: true }
  if (mide(que, false) <= sitio) return { ...donde, lineas: [que], mono: false }
  if (donde.ancla === 'middle') return undefined
  const palabras = que.split(' ')
  const mitad = Math.ceil(palabras.length / 2)
  return { ...donde, lineas: [palabras.slice(0, mitad).join(' '), palabras.slice(mitad).join(' ')], mono: false }
}

/* --- La cámara ----------------------------------------------------------------------------------------------------- */

/** Las piezas a las que da o de las que recibe. */
export const vecinas = (id: IdPieza): ReadonlySet<IdPieza> => new Set(TRAMOS.flatMap((t) => (t.desde === id ? [t.hasta] : t.hasta === id ? [t.desde] : [])))

/**
 * Dónde se pone la esquina del dibujo, en píxeles del marco. Si cabe entero, en el centro. Si no (al abrir la ficha de
 * una pieza queda menos sitio), se mueve hasta que la pieza y sus vecinas quedan en medio, sin enseñar los bordes.
 */
export function encuadrar(lienzo: Lienzo, visible: Medida, cajas: Record<IdPieza, Caja>, elegida?: IdPieza): { x: number; y: number } {
  const miradas = elegida ? [elegida, ...vecinas(elegida)].map((id) => cajas[id]) : [{ x: 0, y: 0, ancho: lienzo.ancho, alto: lienzo.alto }]
  const colocar = (total: number, hueco: number, desde: number, hasta: number) => {
    const sobra = hueco - total * lienzo.escala
    if (sobra >= 0) return AIRE + sobra / 2
    return AIRE + entre(sobra, hueco / 2 - ((desde + hasta) / 2) * lienzo.escala, 0)
  }
  return {
    x: colocar(lienzo.ancho, visible.ancho - AIRE * 2, Math.min(...miradas.map((c) => c.x)), Math.max(...miradas.map((c) => c.x + c.ancho))),
    y: colocar(lienzo.alto, visible.alto - AIRE * 2 - PIE, Math.min(...miradas.map((c) => c.y)), Math.max(...miradas.map((c) => c.y + c.alto))),
  }
}
