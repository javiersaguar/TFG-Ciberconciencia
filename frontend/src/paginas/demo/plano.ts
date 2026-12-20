/**
 * Dónde va cada cosa en el mapa del ataque.
 *
 * La pantalla se proyecta o se graba, así que el mapa llena siempre el hueco que hay: en vez de encoger un lienzo fijo
 * (y con él la letra), se reparten las zonas de red en columnas y los equipos en filas, y las tarjetas conservan su
 * tamaño. En un hueco estrecho y alto (un móvil) las zonas pasan a ser filas.
 *
 * Lógica pura, en píxeles y sin navegador: se prueba en `plano.test.ts`.
 */
import type { Organizacion } from '../conciencia/modelo'

export interface Punto {
  x: number
  y: number
}

export interface Medidas {
  ancho: number
  alto: number
  /** Tamaño de la letra base: todo lo demás se mide con ella. */
  rem: number
}

export interface Plano {
  vertical: boolean
  nodo: { ancho: number; alto: number }
  /** Hueco libre entre una zona y la siguiente: hasta dónde puede sobresalir un arco. */
  hueco: number
  /** Centro de la tarjeta de cada activo. */
  centros: ReadonlyMap<string, Punto>
  /** Rótulo de cada zona: alineado con el borde izquierdo de sus tarjetas o, si es una fila, con el margen derecho. */
  zonas: { id: string; titulo: string; x: number; y: number }[]
}

/** Curva cúbica de uno o varios tramos: la salida y, por cada tramo, dos puntos de control y su final. */
export type Trazo = readonly Punto[]

/** Medidas en `rem`. El pie es el hueco de la nota que va bajo cada tarjeta («A un salto»). */
const MARGEN = 2.5
const NODO = { ancho: 13, alto: 4.2, minimo: 3 }
const NODO_ESTRECHO = { ancho: 9, alto: 2.6 }
const ROTULO = 3
const PIE = 2.2

export function disponer(org: Organizacion, { ancho, alto, rem }: Medidas): Plano {
  const zonas = [...org.zonas].sort((a, b) => a.columna - b.columna)
  const enZona = (id: string) => org.activos.filter((a) => a.zona === id).sort((a, b) => a.y - b.y)
  const masPoblada = Math.max(1, ...zonas.map((z) => enZona(z.id).length))
  const centros = new Map<string, Punto>()

  if (ancho < 60 * rem && ancho < alto * 1.3) {
    const margen = rem
    const util = ancho - 2 * margen
    const nodo = { ancho: Math.min(NODO_ESTRECHO.ancho * rem, util / masPoblada - rem * 0.5), alto: NODO_ESTRECHO.alto * rem }
    const paso = (alto - rem) / zonas.length
    const rotulos = zonas.map((zona, i) => {
      const fila = enZona(zona.id)
      const y = paso * i + 1.9 * rem + nodo.alto / 2
      fila.forEach((a, j) => centros.set(a.id, { x: margen + (util * (j + 0.5)) / fila.length, y }))
      return { id: zona.id, titulo: zona.titulo, x: ancho - margen, y: paso * i + 0.4 * rem }
    })
    return { vertical: true, nodo, hueco: paso - nodo.alto, centros, zonas: rotulos }
  }

  const margen = Math.min(MARGEN * rem, ancho * 0.04)
  const util = ancho - 2 * margen
  const nodo = {
    // con cinco zonas en una pantalla pequeña la tarjeta cede ancho para que se sigan viendo las líneas
    ancho: Math.min(NODO.ancho * rem, (util / zonas.length) * 0.76),
    // y con cuatro equipos apilados cede alto, para que debajo de cada uno quepa su nota
    alto: Math.max(NODO.minimo * rem, Math.min(NODO.alto * rem, (alto - ROTULO * rem) / masPoblada - PIE * rem)),
  }
  const paso = zonas.length > 1 ? (util - nodo.ancho) / (zonas.length - 1) : 0
  const ys = org.activos.map((a) => a.y)
  const minimo = Math.min(...ys)
  const recorrido = Math.max(1, Math.max(...ys) - minimo)
  const arriba = ROTULO * rem + nodo.alto / 2
  const abajo = Math.max(arriba, alto - PIE * rem - nodo.alto / 2)
  const rotulos = zonas.map((zona, i) => {
    const x = margen + nodo.ancho / 2 + paso * i
    for (const a of enZona(zona.id)) centros.set(a.id, { x, y: arriba + ((a.y - minimo) / recorrido) * (abajo - arriba) })
    return { id: zona.id, titulo: zona.titulo, x: x - nodo.ancho / 2, y: 0.95 * rem }
  })
  return { vertical: false, nodo, hueco: paso - nodo.ancho, centros, zonas: rotulos }
}

/** Una línea que sale y llega en horizontal, y pasa igual por cada punto de en medio. */
function suave(puntos: Punto[]): Punto[] {
  return puntos.slice(1).reduce(
    (linea, fin, i) => {
      const inicio = puntos[i]
      const tiro = (fin.x - inicio.x) / 2
      return [...linea, { x: inicio.x + tiro, y: inicio.y }, { x: fin.x - tiro, y: fin.y }, fin]
    },
    [puntos[0]],
  )
}

/** Por dónde se cruza una zona sin pasar por detrás de sus tarjetas: el hueco más cercano a la línea recta. */
function huecoEn(filas: number[], alto: number, recta: number): number {
  const ys = [...filas].sort((a, b) => a - b)
  const huecos = [ys[0] - alto, ...ys.slice(1).map((y, i) => (ys[i] + y) / 2), ys[ys.length - 1] + alto]
  return huecos.reduce((mejor, y) => (Math.abs(y - recta) < Math.abs(mejor - recta) ? y : mejor))
}

/**
 * La línea entre dos equipos, de borde a borde. Entre zonas, una curva que sale y llega en horizontal; dentro de la
 * misma zona, un arco por la izquierda: en línea recta quedaría escondida entre las tarjetas, y por la derecha salen
 * las demás. Cuanto más lejos está el otro equipo, más sobresale el arco, para que dos no se pisen.
 */
export function trazar(plano: Plano, desde: string, hasta: string): Trazo | null {
  const inicio = plano.centros.get(desde)
  const final = plano.centros.get(hasta)
  if (!inicio || !final || desde === hasta) return null
  // Se razona siempre en horizontal; en vertical basta con intercambiar los ejes al entrar y al salir.
  const girar = (p: Punto): Punto => (plano.vertical ? { x: p.y, y: p.x } : p)
  const a = girar(inicio)
  const b = girar(final)
  const medio = plano.vertical
    ? { x: plano.nodo.alto / 2, y: plano.nodo.ancho / 2 }
    : { x: plano.nodo.ancho / 2, y: plano.nodo.alto / 2 }

  if (Math.abs(a.x - b.x) > medio.x) {
    const lado = Math.sign(b.x - a.x)
    const todos = [...plano.centros.values()].map(girar)
    const enMedio = [...new Set(todos.map((p) => p.x))].filter((x) => (x - a.x) * lado > medio.x && (b.x - x) * lado > medio.x)
    const cruces = enMedio
      .sort((x1, x2) => (x1 - x2) * lado)
      .flatMap((x) => {
        const recta = a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x)
        const y = huecoEn(todos.filter((p) => p.x === x).map((p) => p.y), medio.y * 2, recta)
        return [{ x: x - lado * medio.x, y }, { x: x + lado * medio.x, y }]
      })
    return suave([{ x: a.x + lado * medio.x, y: a.y }, ...cruces, { x: b.x - lado * medio.x, y: b.y }]).map(girar)
  }

  // sale y llega un poco hacia el otro equipo: el centro del borde es de las líneas que vienen de la zona anterior
  const lado = Math.sign(b.y - a.y) || 1
  const p0 = { x: a.x - medio.x, y: a.y + lado * medio.y * 0.4 }
  const p1 = { x: b.x - medio.x, y: b.y - lado * medio.y * 0.4 }
  const bulto = Math.min(plano.hueco * 0.85, Math.abs(p1.y - p0.y) * 0.62)
  return [p0, { x: p0.x - bulto, y: p0.y }, { x: p1.x - bulto, y: p1.y }, p1].map(girar)
}

const redondo = (n: number) => Math.round(n * 10) / 10
const par = (p: Punto) => `${redondo(p.x)},${redondo(p.y)}`

/** El trazo como atributo `d` de un `<path>` (y como `offset-path` de la punta que lo recorre). */
export function comoCamino([salida, ...resto]: Trazo): string {
  return `M${par(salida)} C${resto.map(par).join(' ')}`
}

/** Punto de la curva en `t` (0 = salida, 1 = llegada). */
export function puntoEn(trazo: Trazo, t: number): Punto {
  const tramos = (trazo.length - 1) / 3
  const i = Math.min(tramos - 1, Math.floor(t * tramos))
  const [p0, c1, c2, p1] = trazo.slice(i * 3, i * 3 + 4)
  const v = t * tramos - i
  const u = 1 - v
  const eje = (k: 'x' | 'y') => u ** 3 * p0[k] + 3 * u * u * v * c1[k] + 3 * u * v * v * c2[k] + v ** 3 * p1[k]
  return { x: eje('x'), y: eje('y') }
}

const MUESTRAS = 48

/** `n` puntos repartidos por la curva a la misma distancia unos de otros, sin pisar los extremos. */
export function repartir(trazo: Trazo, n: number): Punto[] {
  if (n < 1) return []
  const puntos = Array.from({ length: MUESTRAS + 1 }, (_, i) => puntoEn(trazo, i / MUESTRAS))
  const recorrido = [0]
  for (let i = 1; i <= MUESTRAS; i++) recorrido.push(recorrido[i - 1] + Math.hypot(puntos[i].x - puntos[i - 1].x, puntos[i].y - puntos[i - 1].y))
  const total = recorrido[MUESTRAS]
  return Array.from({ length: n }, (_, k) => {
    const meta = (total * (k + 1)) / (n + 1)
    const i = Math.max(1, recorrido.findIndex((d) => d >= meta))
    const tramo = recorrido[i] - recorrido[i - 1] || 1
    const f = (meta - recorrido[i - 1]) / tramo
    return { x: puntos[i - 1].x + (puntos[i].x - puntos[i - 1].x) * f, y: puntos[i - 1].y + (puntos[i].y - puntos[i - 1].y) * f }
  })
}
