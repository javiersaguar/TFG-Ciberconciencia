/**
 * Dónde va cada cosa del grafo: un carril por equipo, en el orden en que el ataque los toca, y el tiempo de izquierda a
 * derecha. Función pura y determinista; no hace falta un algoritmo general de grafos porque la estructura se conoce.
 *
 * El eje «en orden» no es lineal en minutos: cada momento con algo que contar es una COLUMNA, y los minutos en los que
 * no pasa nada no ocupan sitio (se dice cuántos son). El eje «a escala» sí es proporcional al tiempo.
 *
 * La separación entre columnas (o los píxeles por minuto) se elige para que el grafo entero LLENE el lienzo que haya:
 * con columnas juntas las tarjetas se reparten en más filas, con columnas separadas ocupan más ancho, y se queda la
 * que deja el texto más grande.
 */
import { horaCorta } from '@/dominio/texto'

import { EXTERIOR, type Arista, type Nodo, type NodoEquipo } from './grafo'

export const MEDIDAS = {
  /** Columna de la izquierda: nombre del equipo, papel y cuentas. */
  etiqueta: 142,
  inicio: 18,
  fin: 18,
  hecho: { ancho: 194, alto: 66 },
  pastilla: 28,
  banda: { alto: 26, minimo: 112 },
  fila: 8,
  hueco: 10,
  margen: 12,
  entreCarriles: 8,
  minimoCarril: 48,
  cabecera: 28,
} as const

/** Lo que ocurre con menos diferencia comparte columna. */
const SIMULTANEO = 1500
const MINUTO = 60_000

export type Eje = 'orden' | 'escala'

export interface Caja {
  x: number
  y: number
  ancho: number
  alto: number
}
export interface Trazo {
  camino: string
  /** Dónde va su etiqueta. */
  x: number
  y: number
}
export interface Marca {
  x: number
  texto: string
  /** Un hueco entre dos momentos («10 min después»), no una hora. */
  hueco?: boolean
}
export interface Disposicion {
  cajas: ReadonlyMap<string, Caja>
  trazos: ReadonlyMap<string, Trazo>
  marcas: Marca[]
  ancho: number
  alto: number
}

/** Ancho aproximado de un texto monoespaciado de 12 px. */
const enMono = (texto: string) => texto.length * 7.3
export const anchoPrograma = (nombre: string, servicio: string) => Math.round(50 + enMono(nombre) + servicio.length * 6.8)
export const anchoExterior = (ip: string) => Math.round(40 + enMono(ip))
export const anchoPosible = (texto: string) => Math.round(42 + texto.length * 6.7)
/** A la derecha del todo, por donde bajan las flechas de lo que podría venir después. */
const CANAL = 30

/** Reparte elementos ordenados por `x` en filas sin que se solapen: cada uno, en la primera fila donde quepa. */
export function repartirEnFilas(items: readonly { id: string; x: number; ancho: number }[], hueco: number): Map<string, number> {
  const fines: number[] = []
  const filas = new Map<string, number>()
  for (const it of items) {
    let fila = fines.findIndex((fin) => it.x >= fin + hueco)
    if (fila === -1) fila = fines.push(0) - 1
    fines[fila] = it.x + it.ancho
    filas.set(it.id, fila)
  }
  return filas
}

/** Los momentos distintos, en orden, y a cuál pertenece cada elemento. */
export function repartirEnColumnas(items: readonly { id: string; ms: number }[]): { momentos: number[]; columna: Map<string, number> } {
  const momentos: number[] = []
  const columna = new Map<string, number>()
  for (const it of items.toSorted((a, b) => a.ms - b.ms)) {
    if (!momentos.length || it.ms - momentos.at(-1)! >= SIMULTANEO) momentos.push(it.ms)
    columna.set(it.id, momentos.length - 1)
  }
  return { momentos, columna }
}

/** De la hora a la posición, con una recta entre cada dos momentos. */
function interpolar(puntos: readonly { ms: number; x: number }[], ms: number): number {
  if (!puntos.length) return 0
  if (ms <= puntos[0].ms) return puntos[0].x
  for (let i = 1; i < puntos.length; i++) {
    const [a, b] = [puntos[i - 1], puntos[i]]
    if (ms <= b.ms) return b.ms === a.ms ? b.x : a.x + ((ms - a.ms) / (b.ms - a.ms)) * (b.x - a.x)
  }
  return puntos.at(-1)!.x
}

const anchoDe = (n: Nodo) =>
  n.tipo === 'programa' ? anchoPrograma(n.titulo, servicioCorto(n.conexiones)) : n.tipo === 'exterior' ? anchoExterior(n.titulo) : n.tipo === 'posible' ? anchoPosible(n.titulo) : MEDIDAS.hecho.ancho

/** «WinRM ×10»: el servicio que más se repite y cuántas conexiones hay en total. */
export function servicioCorto(conexiones: readonly { servicio: string }[]): string {
  const veces = new Map<string, number>()
  for (const c of conexiones) veces.set(c.servicio, (veces.get(c.servicio) ?? 0) + 1)
  const [mayor] = [...veces].sort((a, b) => b[1] - a[1])
  return mayor ? `${mayor[0]} ×${conexiones.length}` : ''
}

type ConHora = Exclude<Nodo, NodoEquipo> & { ms: number }

/** El sitio libre más alto para una caja, por debajo de `techo`, sin pisar las que ya están. */
export function primerHueco(ocupadas: readonly Caja[], nueva: Omit<Caja, 'y'>, techo: number, separacion: { x: number; y: number }): number {
  const estorban = ocupadas.filter((c) => nueva.x < c.x + c.ancho + separacion.x && c.x < nueva.x + nueva.ancho + separacion.x)
  const cabe = (y: number) => estorban.every((c) => y >= c.y + c.alto + separacion.y || y + nueva.alto + separacion.y <= c.y)
  return Math.min(...[techo, ...estorban.map((c) => c.y + c.alto + separacion.y)].filter((y) => y >= techo && cabe(y)))
}

/**
 * Coloca todo con una separación dada: píxeles entre columnas (en orden) o por minuto (a escala). `holgura` es el alto
 * de más que se da a cada carril.
 */
function colocar(nodos: readonly Nodo[], eje: Eje, paso: number, holgura = 0): Omit<Disposicion, 'trazos'> {
  const m = MEDIDAS
  const x0 = m.etiqueta + m.inicio
  const cajas = new Map<string, Caja>()
  const sueltos = nodos.filter((n): n is ConHora => n.tipo !== 'equipo' && n.tipo !== 'cuenta' && n.tipo !== 'incidente' && n.tipo !== 'posible' && n.ms !== undefined)
  const posibles = nodos.filter((n) => n.tipo === 'posible')
  const incidentes = nodos.filter((n) => n.tipo === 'incidente')
  const { momentos, columna } = repartirEnColumnas(sueltos)
  const inicio = Math.min(...[...sueltos, ...incidentes].map((n) => n.ms ?? 0))
  const escala = (ms: number) => x0 + ((ms - inicio) / MINUTO) * paso
  const xDeNodo = (n: ConHora) => (eje === 'orden' ? x0 + columna.get(n.id)! * paso : escala(n.ms))
  const puntos = momentos.map((ms, c) => ({ ms, x: x0 + c * paso }))
  const xDe = (ms: number) => (eje === 'orden' ? interpolar(puntos, ms) : escala(ms))

  const equipos = nodos.filter((n): n is NodoEquipo => n.tipo === 'equipo')
  const conExterior = nodos.some((n) => n.tipo === 'exterior')
  const carriles = [...(conExterior ? [{ id: EXTERIOR, nombre: EXTERIOR }] : []), ...equipos.map((n) => ({ id: n.id, nombre: n.titulo }))]
  const contenido = Math.max(...sueltos.map((n) => xDeNodo(n) + anchoDe(n)), ...posibles.map((n) => x0 + anchoDe(n)), x0 + m.hecho.ancho)
  const ancho = Math.round(contenido + (posibles.length ? CANAL + 8 : m.fin))

  let y: number = m.cabecera
  for (const { id, nombre } of carriles) {
    const deAqui = sueltos.filter((n) => n.carril === nombre).map((n) => ({ n, id: n.id, x: xDeNodo(n), ancho: anchoDe(n) })).sort((a, b) => a.x - b.x)
    const tarjetas = deAqui.filter((x) => x.n.tipo === 'hecho')
    // Lo que podría pasar va pegado a la derecha: es lo último, y así no ensancha el grafo.
    const pastillas = [
      ...deAqui.filter((x) => x.n.tipo === 'programa' || x.n.tipo === 'exterior'),
      ...posibles.filter((n) => n.carril === nombre).map((n) => ({ n, id: n.id, x: contenido - anchoDe(n), ancho: anchoDe(n) })),
    ]
    let abajo = y + m.margen

    const bandas = incidentes
      .filter((n) => n.tipo === 'incidente' && n.carril === nombre)
      .map((n) => {
        const suyas = tarjetas.filter((t) => t.n.incidentes.includes(n.incidentes[0]))
        const desde = Math.min(xDe(n.ms!), ...suyas.map((t) => t.x))
        const hasta = Math.max(xDe(n.hasta!), ...suyas.map((t) => t.x + t.ancho))
        return { id: n.id, x: desde, ancho: Math.max(m.banda.minimo, hasta - desde) }
      })
      .sort((a, b) => a.x - b.x)
    const filaBanda = repartirEnFilas(bandas, m.hueco)
    for (const b of bandas) cajas.set(b.id, { x: b.x, y: abajo + filaBanda.get(b.id)! * (m.banda.alto + m.fila), ancho: b.ancho, alto: m.banda.alto })
    if (bandas.length) abajo += (Math.max(...filaBanda.values()) + 1) * (m.banda.alto + m.fila)

    const filaTarjeta = repartirEnFilas(tarjetas, m.hueco)
    for (const t of tarjetas) cajas.set(t.id, { x: t.x, y: abajo + filaTarjeta.get(t.id)! * (m.hecho.alto + m.fila), ancho: t.ancho, alto: m.hecho.alto })
    if (tarjetas.length) abajo += (Math.max(...filaTarjeta.values()) + 1) * (m.hecho.alto + m.fila)

    // Las pastillas son bajas: van donde quepan, al lado de las tarjetas si hay sitio.
    const puestas = [...bandas, ...tarjetas].map((x) => cajas.get(x.id)!)
    const techo = y + m.margen + (bandas.length ? (Math.max(...filaBanda.values()) + 1) * (m.banda.alto + m.fila) : 0)
    for (const p of pastillas) {
      const caja = { x: p.x, ancho: p.ancho, alto: m.pastilla }
      const puesta = { ...caja, y: primerHueco(puestas, caja, techo, { x: m.hueco, y: m.fila }) }
      puestas.push(puesta)
      cajas.set(p.id, puesta)
      abajo = Math.max(abajo, puesta.y + m.pastilla + m.fila)
    }

    const cuentas = nodos.filter((n) => n.tipo === 'cuenta' && n.carril === nombre)
    const altoEtiqueta = 46 + cuentas.length * (m.pastilla + 4)
    cuentas.forEach((c, k) => cajas.set(c.id, { x: 10, y: y + 46 + k * (m.pastilla + 4), ancho: m.etiqueta - 20, alto: m.pastilla }))

    const alto = Math.max(nombre === EXTERIOR ? m.pastilla + 2 * m.margen : m.minimoCarril, altoEtiqueta + (cuentas.length ? 6 : 0), abajo - m.fila + m.margen - y) + (nombre === EXTERIOR ? 0 : holgura)
    // Con poca cosa dentro, se centra en vertical.
    const sobra = y + alto - m.margen - (abajo - m.fila)
    if (sobra > 1) for (const x of [...tarjetas, ...pastillas, ...bandas]) cajas.set(x.id, { ...cajas.get(x.id)!, y: cajas.get(x.id)!.y + sobra / 2 })
    cajas.set(id, { x: 0, y, ancho, alto })
    y += alto + m.entreCarriles
  }

  return { cajas, marcas: eje === 'orden' ? marcasEnOrden(momentos, x0, paso) : marcasAEscala(inicio, contenido, escala, paso), ancho, alto: y - m.entreCarriles }
}

function marcasEnOrden(momentos: readonly number[], x0: number, paso: number): Marca[] {
  const marcas: Marca[] = []
  let libre = -Infinity
  momentos.forEach((ms, c) => {
    const x = x0 + c * paso
    const minutos = c > 0 ? Math.round((ms - momentos[c - 1]) / MINUTO) : 0
    if (x < libre || (c > 0 && horaCorta(ms) === horaCorta(momentos[c - 1]))) return
    if (minutos >= 4 && paso >= 92) marcas.push({ x: x - paso / 2, texto: `${minutos} min`, hueco: true })
    marcas.push({ x, texto: horaCorta(ms) })
    libre = x + 46
  })
  return marcas
}

function marcasAEscala(inicio: number, ultimo: number, escala: (ms: number) => number, porMinuto: number): Marca[] {
  const cada = [1, 2, 5, 10, 15, 30].find((n) => n * porMinuto >= 56) ?? 60
  const marcas: Marca[] = []
  for (let ms = Math.ceil(inicio / (cada * MINUTO)) * cada * MINUTO; escala(ms) < ultimo; ms += cada * MINUTO) marcas.push({ x: escala(ms), texto: horaCorta(ms) })
  return marcas
}

/* --- Los trazos ------------------------------------------------------------------------------------------------------ */

const n1 = (v: number) => Math.round(v * 10) / 10
const horizontal = (x1: number, y1: number, x2: number, y2: number): Trazo => {
  const d = Math.max(18, Math.abs(x2 - x1) / 2)
  return { camino: `M${n1(x1)} ${n1(y1)}C${n1(x1 + d)} ${n1(y1)} ${n1(x2 - d)} ${n1(y2)} ${n1(x2)} ${n1(y2)}`, x: (x1 + x2) / 2, y: (y1 + y2) / 2 }
}
const vertical = (x1: number, y1: number, x2: number, y2: number): Trazo => {
  const d = (y2 - y1) / 2
  return Math.abs(x1 - x2) < 1
    ? { camino: `M${n1(x1)} ${n1(y1)}L${n1(x2)} ${n1(y2)}`, x: x1, y: (y1 + y2) / 2 }
    : { camino: `M${n1(x1)} ${n1(y1)}C${n1(x1)} ${n1(y1 + d)} ${n1(x2)} ${n1(y2 - d)} ${n1(x2)} ${n1(y2)}`, x: (x1 + x2) / 2, y: (y1 + y2) / 2 }
}
const entre = (v: number, a: number, b: number) => Math.min(Math.max(v, a), Math.max(a, b))

/** De una tarjeta a otra: de lado a lado si hay sitio, y si no, de abajo arriba. */
function unir(a: Caja, b: Caja): Trazo {
  if (b.x >= a.x + a.ancho - 4) return horizontal(a.x + a.ancho, a.y + a.alto / 2, b.x, b.y + b.alto / 2)
  const x = entre(b.x + 22, a.x + 12, a.x + a.ancho - 12)
  return b.y > a.y ? vertical(x, a.y + a.alto, entre(x, b.x + 12, b.x + b.ancho - 12), b.y) : vertical(x, a.y, entre(x, b.x + 12, b.x + b.ancho - 12), b.y + b.alto)
}

/** Del borde del carril de salida, por el canal de la derecha, hasta el final de la pastilla. */
function porElCanal(o: Caja, d: Caja, orden: number): Trazo {
  const x = o.x + o.ancho - 9 - orden * 6
  const [y1, y2] = [d.y > o.y ? o.y + o.alto - 14 : o.y + 14, d.y + d.alto / 2]
  const r = (d.y > o.y ? 1 : -1) * 8
  return { camino: `M${n1(x)} ${n1(y1)}L${n1(x)} ${n1(y2 - r)}Q${n1(x)} ${n1(y2)} ${n1(x - 8)} ${n1(y2)}L${n1(d.x + d.ancho)} ${n1(y2)}`, x: x - 60, y: (y1 + y2) / 2 }
}

function trazar(a: Arista, cajas: ReadonlyMap<string, Caja>, xDeHora: number, orden: number): Trazo | undefined {
  const [o, d] = [cajas.get(a.origen), cajas.get(a.destino)]
  if (!o || !d) return undefined
  const baja = d.y > o.y
  switch (a.relacion) {
    case 'evidencia': {
      const x = entre(o.x + 20 + orden * 16, d.x + 8, d.x + d.ancho - 8)
      return baja ? vertical(x, o.y + o.alto, x, d.y) : vertical(x, o.y, x, d.y + d.alto)
    }
    case 'cuenta':
      return horizontal(o.x + o.ancho, o.y + o.alto / 2, d.x, d.y + d.alto / 2)
    case 'conexion': {
      const x = o.x + o.ancho / 2
      return vertical(x, baja ? o.y + o.alto : o.y, entre(x, d.x + 20, d.x + d.ancho - 20), baja ? d.y : d.y + d.alto)
    }
    case 'exterior': {
      // Del borde del carril del equipo, a la hora del primer contacto, a la dirección de fuera.
      const x = entre(xDeHora, o.x + MEDIDAS.etiqueta + 10, o.x + o.ancho - 10)
      return vertical(x, o.y, entre(x, d.x + 14, d.x + d.ancho - 14), d.y + d.alto)
    }
    case 'dominio': {
      const x = entre(xDeHora, o.x + MEDIDAS.etiqueta + 10, o.x + o.ancho - 10)
      return vertical(x, baja ? o.y + o.alto : o.y, x, baja ? d.y : d.y + d.alto)
    }
    case 'hipotesis':
      return a.origen.startsWith('host-') ? porElCanal(o, d, orden) : unir(o, d)
    case 'programa':
      return unir(o, d)
  }
}

export interface Lienzo {
  ancho: number
  alto: number
}

const PASOS: Record<Eje, readonly number[]> = {
  orden: Array.from({ length: 21 }, (_, n) => 60 + n * 7),
  escala: Array.from({ length: 15 }, (_, n) => 12 + n * 6),
}

/** A qué tamaño se vería entero en ese lienzo. */
export const ajuste = (d: { ancho: number; alto: number }, lienzo: Lienzo) => Math.min(lienzo.ancho / d.ancho, lienzo.alto / d.alto)

export function disponer(nodos: readonly Nodo[], aristas: readonly Arista[], eje: Eje, lienzo: Lienzo): Disposicion {
  let mejor = colocar(nodos, eje, PASOS[eje][0])
  let paso = PASOS[eje][0]
  for (const otro of PASOS[eje].slice(1)) {
    const otra = colocar(nodos, eje, otro)
    if (Math.min(1.15, ajuste(otra, lienzo)) >= Math.min(1.15, ajuste(mejor, lienzo))) [mejor, paso] = [otra, otro]
  }
  // Si manda el ancho y sobra alto, se reparte entre los carriles para llenar el lienzo.
  const equipos = nodos.filter((n) => n.tipo === 'equipo').length
  const sobra = Math.min((mejor.ancho * lienzo.alto) / lienzo.ancho - mejor.alto, mejor.alto * 0.3)
  if (equipos > 0 && sobra > equipos * 4) mejor = colocar(nodos, eje, paso, Math.floor(sobra / equipos))

  // La posición de una hora que no es la de ninguna tarjeta (un contacto, el tráfico de fondo) se saca de las vecinas.
  const puntos = nodos
    .flatMap((n) => (n.tipo !== 'equipo' && n.tipo !== 'cuenta' && n.tipo !== 'incidente' && n.tipo !== 'posible' && n.ms !== undefined ? [{ ms: n.ms, x: mejor.cajas.get(n.id)!.x + 14 }] : []))
    .sort((a, b) => a.ms - b.ms || a.x - b.x)
  const trazos = new Map<string, Trazo>()
  const pruebas = new Map<string, number>()
  for (const a of aristas) {
    const varias = a.relacion === 'evidencia'
    const orden = varias ? (pruebas.get(a.origen) ?? 0) : 0
    if (varias) pruebas.set(a.origen, orden + 1)
    const trazo = trazar(a, mejor.cajas, interpolar(puntos, a.ms ?? 0), orden)
    if (trazo) trazos.set(a.id, trazo)
  }
  return { ...mejor, trazos }
}
