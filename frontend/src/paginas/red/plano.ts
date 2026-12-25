/**
 * Dónde va cada equipo en el plano y por dónde pasan los trazos. Son funciones puras: el dibujo está en `Plano.tsx`.
 *
 * Igual que en la maqueta, el sitio de cada equipo solo depende de la red: al mover el tiempo cambia lo que le pasa, no
 * dónde está. Con pocas zonas van en columnas, de Internet a lo más valioso; con muchas, en franjas de arriba abajo. En
 * el móvil, una lista con los trazos en arcos a la derecha, para que ninguno pase por detrás de un equipo que no toca.
 */
import type { Vista } from './vista'

export interface Caja {
  x: number
  y: number
  ancho: number
  alto: number
}

export type Forma = 'columnas' | 'franjas' | 'lista'

export interface Medida {
  ancho: number
  alto: number
}

export interface Disposicion extends Medida {
  forma: Forma
  cajas: ReadonlyMap<string, Caja>
  zonas: { id: string; titulo: string; caja: Caja }[]
}

const CARTA: Record<Exclude<Forma, 'lista'>, Medida> = { columnas: { ancho: 188, alto: 58 }, franjas: { ancho: 156, alto: 50 } }
/** Lo que ocupa el nombre de la zona, encima de sus equipos. */
const CABECERA = 30
const BORDE = 14

const entre = (minimo: number, valor: number, maximo: number) => Math.min(maximo, Math.max(minimo, valor))

/** `hueco`: el sitio que hay. Si no cabe, sale más grande y el dibujo se reduce. */
export function disponer(v: Pick<Vista, 'zonas' | 'nodos'>, hueco: Medida, estrecha: boolean): Disposicion {
  const grupos = v.zonas.map((z) => ({ ...z, nodos: v.nodos.filter((n) => n.zona === z.id) }))
  if (estrecha) return enLista(grupos, hueco.ancho)
  return grupos.length > 3 ? enFranjas(grupos, hueco) : enColumnas(grupos, hueco)
}

type Grupo = Vista['zonas'][number] & { nodos: Vista['nodos'] }

function enColumnas(grupos: readonly Grupo[], hueco: Medida): Disposicion {
  const carta = CARTA.columnas
  const sala = carta.ancho + 2 * BORDE
  const ancho = Math.max(hueco.ancho, grupos.length * sala + (grupos.length - 1) * 64)
  const mayor = Math.max(1, ...grupos.map((g) => g.nodos.length))
  const separacion = entre(14, (hueco.alto - CABECERA - BORDE - mayor * carta.alto) / Math.max(1, mayor - 1), 56)
  const altura = (n: number) => CABECERA + n * (carta.alto + separacion) - separacion + BORDE
  const alto = Math.max(hueco.alto, altura(mayor))
  const cajas = new Map<string, Caja>()
  // Con sitio de sobra las columnas no se van a los bordes: los trazos serían demasiado largos.
  const paso = Math.min((ancho - sala) / Math.max(1, grupos.length - 1), sala + 190)
  const inicio = (ancho - paso * (grupos.length - 1) - sala) / 2
  const zonas = grupos.map(({ id, titulo, nodos }, i) => {
    const caja = { x: inicio + i * paso, y: (alto - altura(nodos.length)) / 2, ancho: sala, alto: altura(nodos.length) }
    nodos.forEach((n, k) => cajas.set(n.id, { x: caja.x + BORDE, y: caja.y + CABECERA + k * (carta.alto + separacion), ...carta }))
    return { id, titulo, caja }
  })
  return { forma: 'columnas', ancho, alto, cajas, zonas }
}

function enFranjas(grupos: readonly Grupo[], hueco: Medida): Disposicion {
  const mayor = Math.max(1, ...grupos.map((g) => g.nodos.length))
  // Primero se ensanchan las cartas, para que quepan los nombres; lo que sobre separa.
  const carta = { ...CARTA.franjas, ancho: entre(CARTA.franjas.ancho, (hueco.ancho - 2 * BORDE - (mayor - 1) * 10) / mayor, 188) }
  const minimo = mayor * carta.ancho + (mayor - 1) * 10 + 2 * BORDE
  const separacion = entre(10, (hueco.ancho - 2 * BORDE - mayor * carta.ancho) / Math.max(1, mayor - 1), 56)
  const anchura = (n: number) => n * (carta.ancho + separacion) - separacion + 2 * BORDE
  const ancho = Math.max(hueco.ancho, minimo)
  const franja = 24 + carta.alto + 10
  const pasillo = entre(30, (hueco.alto - grupos.length * franja) / Math.max(1, grupos.length - 1), 58)
  const alto = Math.max(hueco.alto, grupos.length * (franja + pasillo) - pasillo)
  const arriba = (alto - grupos.length * (franja + pasillo) + pasillo) / 2
  const cajas = new Map<string, Caja>()
  const zonas = grupos.map(({ id, titulo, nodos }, i) => {
    const caja = { x: (ancho - anchura(nodos.length)) / 2, y: arriba + i * (franja + pasillo), ancho: anchura(nodos.length), alto: franja }
    nodos.forEach((n, k) => cajas.set(n.id, { x: caja.x + BORDE + k * (carta.ancho + separacion), y: caja.y + 24, ...carta }))
    return { id, titulo, caja }
  })
  return { forma: 'franjas', ancho, alto, cajas, zonas }
}

function enLista(grupos: readonly Grupo[], ancho: number): Disposicion {
  const carta = { ancho: Math.min(230, Math.round(ancho * 0.68)), alto: 52 }
  const cajas = new Map<string, Caja>()
  let y = 0
  const zonas = grupos.map(({ id, titulo, nodos }) => {
    const caja = { x: 0, y, ancho: carta.ancho, alto: 26 + nodos.length * (carta.alto + 8) }
    nodos.forEach((n, k) => cajas.set(n.id, { x: 0, y: y + 26 + k * (carta.alto + 8), ...carta }))
    y += caja.alto + 10
    return { id, titulo, caja }
  })
  return { forma: 'lista', ancho, alto: y - 18, cajas, zonas }
}

/* --- Los trazos ------------------------------------------------------------------------------------------------- */

export interface Union {
  id: string
  origen: string
  destino: string
}

export interface Trazo {
  id: string
  linea: string
  punta: string
  /** El centro del trazo, para poner encima una marca. */
  medio: { x: number; y: number }
}

type Lado = 'antes' | 'despues'
const PUNTA = 8

/**
 * Todo se calcula como si las zonas fueran columnas: `antes` es la izquierda y `despues` la derecha. En las franjas se
 * cambian los ejes al entrar y al salir, y `antes` pasa a ser arriba.
 */
const girar = ({ x, y, ancho, alto }: Caja): Caja => ({ x: y, y: x, ancho: alto, alto: ancho })

/** De qué lado sale y a qué lado llega. En la misma zona, los dos por delante. */
function lados(a: Caja, b: Caja, lista: boolean): [Lado, Lado] {
  if (lista) return ['despues', 'despues']
  if (Math.abs(a.x - b.x) < 1) return ['antes', 'antes']
  return a.x < b.x ? ['despues', 'antes'] : ['antes', 'despues']
}

/**
 * Los trazos que salen o llegan al mismo lado de un equipo se separan, en el orden en que está el otro extremo.
 * `conPunta`: la línea deja sitio a la punta de flecha; sin ella, llega hasta el equipo.
 */
export function trazar(uniones: readonly Union[], { cajas, forma, ancho }: Disposicion, conPunta = true): Trazo[] {
  const franjas = forma === 'franjas'
  const caja = (id: string) => {
    const c = cajas.get(id)
    return c && franjas ? girar(c) : c
  }
  const visibles = uniones.flatMap((u) => {
    const [a, b] = [caja(u.origen), caja(u.destino)]
    return a && b ? [{ ...u, a, b, lados: lados(a, b, forma === 'lista') }] : []
  })
  const puertos = new Map<string, { clave: string; hacia: number }[]>()
  visibles.forEach(({ origen, destino, a, b, lados: [desde, hasta] }, i) => {
    for (const [nombre, lado, otro, extremo] of [[origen, desde, b, 'a'], [destino, hasta, a, 'b']] as const) {
      const clave = `${nombre}|${lado}`
      puertos.set(clave, [...(puertos.get(clave) ?? []), { clave: `${i}${extremo}`, hacia: otro.y }])
    }
  })
  const desvio = (nombre: string, lado: Lado, clave: string, largo: number) => {
    const lista = puertos.get(`${nombre}|${lado}`)!.toSorted((p, q) => p.hacia - q.hacia)
    return (lista.findIndex((p) => p.clave === clave) - (lista.length - 1) / 2) * Math.min(franjas ? 30 : 15, (largo * 0.7) / lista.length)
  }

  const n = (v: number) => Math.round(v * 10) / 10
  const par = (x: number, y: number) => (franjas ? `${n(y)} ${n(x)}` : `${n(x)} ${n(y)}`)

  return visibles.map(({ id, origen, destino, a, b, lados: [desde, hasta] }, i) => {
    const y1 = a.y + a.alto / 2 + desvio(origen, desde, `${i}a`, a.alto)
    const y2 = b.y + b.alto / 2 + desvio(destino, hasta, `${i}b`, b.alto)
    const x1 = desde === 'despues' ? a.x + a.ancho : a.x
    const borde = hasta === 'despues' ? b.x + b.ancho : b.x
    // La punta toca el equipo y la línea acaba donde empieza la punta.
    const sentido = hasta === 'despues' ? -1 : 1
    const punta = conPunta ? borde - sentido * 2 : borde
    const x2 = conPunta ? punta - sentido * PUNTA : borde
    let c1: number, c2: number
    if (desde === hasta) {
      const sitio = forma === 'lista' ? (ancho - a.x - a.ancho) / 0.8 : 46
      const saliente = -sentido * Math.min(sitio, 26 + Math.abs(y2 - y1) * (forma === 'lista' ? 0.3 : 0.16))
      c1 = x1 + saliente
      c2 = x2 + saliente
    } else {
      const medio = (x2 - x1) / 2
      c1 = x1 + medio
      c2 = x2 - medio
    }
    const [mx, my] = [(x1 + 3 * c1 + 3 * c2 + x2) / 8, (y1 + y2) / 2]
    const base = punta - sentido * PUNTA
    return {
      id,
      linea: `M${par(x1, y1)}C${par(c1, y1)} ${par(c2, y2)} ${par(x2, y2)}`,
      punta: `M${par(punta, y2)}L${par(base, y2 - 4.5)}L${par(base, y2 + 4.5)}z`,
      medio: franjas ? { x: my, y: mx } : { x: mx, y: my },
    }
  })
}
