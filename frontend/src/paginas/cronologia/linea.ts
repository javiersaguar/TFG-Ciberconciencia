/**
 * Lógica de la cronología: qué tramo se ve, dónde cae cada cosa y cómo se juntan las alertas repetidas. Las horas son
 * milisegundos (UTC de los eventos) y las posiciones, píxeles.
 */
import { saltoDe, type AlertaSuelta, type ConexionVista } from '@/dominio/actividad'
import type { Escenario, IncidenteEscenario } from '@/dominio/escenario'
import { NIVELES, type NivelRegla } from '@/dominio/incidente'
import { hora, horaCorta } from '@/dominio/texto'

export interface Rango {
  desde: number
  hasta: number
}

const SEGUNDO = 1000
const MINUTO = 60 * SEGUNDO
const DIA = 86_400 * SEGUNDO

/** Por debajo no se ve más: hay alertas cuya hora solo llega al segundo. */
export const RANGO_MINIMO = 10 * SEGUNDO

/** El tramo, con un largo razonable y sin salirse de la captura. */
export function dentro(r: Rango, total: Rango): Rango {
  const largo = Math.min(Math.max(r.hasta - r.desde, RANGO_MINIMO), total.hasta - total.desde)
  const centro = (r.desde + r.hasta) / 2
  const desde = Math.min(Math.max(centro - largo / 2, total.desde), total.hasta - largo)
  return { desde, hasta: desde + largo }
}

/** Más cerca (`factor` < 1) o más lejos, sin perder de vista el centro. */
export function acercar(r: Rango, factor: number, total: Rango): Rango {
  const [centro, medio] = [(r.desde + r.hasta) / 2, ((r.hasta - r.desde) / 2) * factor]
  return dentro({ desde: centro - medio, hasta: centro + medio }, total)
}

/** Hacia atrás o hacia delante una parte de lo que se ve. */
export function mover(r: Rango, parte: number, total: Rango): Rango {
  const paso = (r.hasta - r.desde) * parte
  return dentro({ desde: r.desde + paso, hasta: r.hasta + paso }, total)
}

/** Un incidente con un poco de lo que hay antes y después. */
export function alrededorDe({ desde, hasta }: Rango, total: Rango): Rango {
  const margen = Math.max(20 * SEGUNDO, (hasta - desde) * 0.2)
  return dentro({ desde: desde - margen, hasta: hasta + margen }, total)
}

export const mismoRango = (a: Rango, b: Rango) => a.desde === b.desde && a.hasta === b.hasta

/** `03:09` o `03:09:23`, del día de la captura. */
function leerHora(texto: string | null, dia: number): number | undefined {
  const m = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(texto ?? '')
  if (!m) return undefined
  const [h, min, s] = m.slice(1).map((x) => Number(x ?? 0))
  if (h > 23 || min > 59 || s > 59) return undefined
  return Math.floor(dia / DIA) * DIA + ((h * 60 + min) * 60 + s) * SEGUNDO
}

/** `?desde=03:09&hasta=03:18`. Si no se entiende o no toca la captura, nada. */
export function leerRango(p: URLSearchParams, total: Rango): Rango | undefined {
  const desde = leerHora(p.get('desde'), total.desde)
  const hasta = leerHora(p.get('hasta'), total.desde)
  if (desde === undefined || hasta === undefined || hasta <= desde || hasta <= total.desde || desde >= total.hasta) return undefined
  return dentro({ desde: Math.max(desde, total.desde), hasta: Math.min(hasta, total.hasta) }, total)
}

/** Como va en la URL. Al segundo, redondeando hacia fuera. */
export const escribirRango = (r: Rango) => ({ desde: hora(r.desde), hasta: hora(Math.ceil(r.hasta / SEGUNDO) * SEGUNDO) })

export function escala(r: Rango, ancho: number) {
  const largo = Math.max(1, r.hasta - r.desde)
  return { x: (ms: number) => ((ms - r.desde) / largo) * ancho, ms: (x: number) => r.desde + (x / Math.max(1, ancho)) * largo }
}

const PASOS = [5, 10, 15, 30, 60, 120, 300, 600].map((s) => s * SEGUNDO)

/**
 * Las horas del eje: tantas como quepan sin tocarse. Con segundos ocupan más, y las de los extremos se meten hacia
 * dentro media etiqueta, así que el hueco cuenta una y media.
 */
export function marcas(r: Rango, ancho: number): { ms: number; texto: string }[] {
  const largo = r.hasta - r.desde
  const paso = PASOS.find((p) => (p / largo) * ancho >= (p < MINUTO ? 90 : 68)) ?? PASOS[PASOS.length - 1]
  const lista: { ms: number; texto: string }[] = []
  for (let ms = Math.ceil(r.desde / paso) * paso; ms <= r.hasta; ms += paso) lista.push({ ms, texto: paso < MINUTO ? hora(ms) : horaCorta(ms) })
  return lista
}

/* --- Qué se dibuja --------------------------------------------------------------------------------------------- */

/** Las alertas que caen juntas en un equipo. Se pinta con el nivel de la más grave. */
export interface Barra {
  equipo: string
  x: number
  nivel: NivelRegla
  alertas: AlertaSuelta[]
}

/** Agrupa por columnas de `paso` píxeles. */
export function barras(alertas: readonly AlertaSuelta[], r: Rango, ancho: number, paso = 6): Barra[] {
  const { x } = escala(r, ancho)
  const lista = new Map<string, Barra>()
  for (const a of alertas) {
    if (a.en < r.desde || a.en > r.hasta) continue
    const columna = Math.min(Math.floor(x(a.en) / paso), Math.max(0, Math.ceil(ancho / paso) - 1))
    const clave = `${a.equipo}|${columna}`
    const barra = lista.get(clave)
    if (!barra) lista.set(clave, { equipo: a.equipo, x: columna * paso, nivel: a.nivel, alertas: [a] })
    else {
      barra.alertas.push(a)
      if (NIVELES.indexOf(a.nivel) < NIVELES.indexOf(barra.nivel)) barra.nivel = a.nivel
    }
  }
  return [...lista.values()]
}

/** Conexiones seguidas entre los mismos equipos. */
export interface Conector {
  origen: string
  destino: string
  x: number
  /** De un movimiento lateral detectado, no del tráfico corriente. */
  salto: boolean
  conexiones: ConexionVista[]
}

export function conectores(conexiones: readonly ConexionVista[], incidentes: readonly IncidenteEscenario[], r: Rango, ancho: number, paso = 7): Conector[] {
  const { x } = escala(r, ancho)
  const lista = new Map<string, Conector>()
  for (const c of conexiones) {
    if (c.en < r.desde || c.en > r.hasta) continue
    const salto = saltoDe(c, incidentes) !== undefined
    const columna = Math.floor(x(c.en) / paso)
    const clave = `${c.origen}|${c.destino}|${columna}|${salto}`
    const conector = lista.get(clave)
    if (conector) conector.conexiones.push(c)
    else lista.set(clave, { origen: c.origen, destino: c.destino, x: columna * paso + paso / 2, salto, conexiones: [c] })
  }
  return [...lista.values()]
}

/** El equipo en el que se dibuja un incidente: el movimiento lateral, en el de llegada. */
export const equipoDe = (i: IncidenteEscenario) => i.equipos.at(-1)?.nombre ?? ''

/** Los equipos vigilados, en el orden en que el ataque los toca; al final, los que no toca. */
export function ordenDeEquipos(e: Escenario): string[] {
  const vigilados = e.equipos.filter((x) => x.interno && x.vigilado).map((x) => x.nombre)
  const tocados = e.incidentes.toSorted((a, b) => a.desde - b.desde).flatMap((i) => i.equipos.map((x) => x.nombre))
  return [...new Set([...tocados.filter((x) => vigilados.includes(x)), ...vigilados.toSorted()])]
}

export interface Banda {
  incidente: IncidenteEscenario
  fila: number
}

export interface CarrilEquipo {
  equipo: string
  y: number
  alto: number
  /** Sobre qué línea se apoyan las barras. */
  base: number
  bandas: Banda[]
}

export const BANDA = 20
export const ALTO_BARRAS = 36
const MARGEN = 8
const ENTRE_CARRILES = 6

/** El sitio de cada carril. `cabecera` es lo que ocupa su nombre cuando va dentro (en pantallas estrechas). */
export function disponer(equipos: readonly string[], incidentes: readonly IncidenteEscenario[], cabecera = 0): { carriles: CarrilEquipo[]; alto: number } {
  let y = 0
  const carriles = equipos.map((equipo): CarrilEquipo => {
    const bandas: Banda[] = []
    const finales: number[] = []
    for (const incidente of incidentes.filter((i) => equipoDe(i) === equipo).toSorted((a, b) => a.desde - b.desde)) {
      const libre = finales.findIndex((fin) => fin < incidente.desde)
      const fila = libre < 0 ? finales.length : libre
      finales[fila] = incidente.hasta
      bandas.push({ incidente, fila })
    }
    const alto = MARGEN + cabecera + finales.length * (BANDA + 4) + ALTO_BARRAS + MARGEN
    const carril = { equipo, y, alto, base: y + alto - MARGEN, bandas }
    y += alto + ENTRE_CARRILES
    return carril
  })
  return { carriles, alto: Math.max(0, y - ENTRE_CARRILES) }
}

/** Alto de una barra: crece con la raíz del número de alertas, para que una sola se vea al lado de cien. */
export const altoDeBarra = (n: number, maximo: number) => (maximo <= 1 ? 12 : 8 + ((ALTO_BARRAS - 8) * (Math.sqrt(n) - 1)) / (Math.sqrt(maximo) - 1))

/* --- La lista ------------------------------------------------------------------------------------------------- */

/** La misma regla que salta varias veces seguidas en un equipo. */
export interface Racha {
  primera: AlertaSuelta
  alertas: AlertaSuelta[]
}

const SEGUIDAS = 10 * SEGUNDO

export function rachas(alertas: readonly AlertaSuelta[]): Racha[] {
  const abiertas = new Map<string, Racha>()
  const lista: Racha[] = []
  for (const a of alertas) {
    const clave = `${a.equipo}|${a.regla}`
    const racha = abiertas.get(clave)
    if (racha && a.en - racha.alertas[racha.alertas.length - 1].en <= SEGUIDAS) racha.alertas.push(a)
    else {
      const nueva = { primera: a, alertas: [a] }
      abiertas.set(clave, nueva)
      lista.push(nueva)
    }
  }
  return lista
}

/** Las reglas que más saltan, de más a menos. */
export function reglasMasVistas(alertas: readonly AlertaSuelta[], cuantas: number): { regla: string; nivel: NivelRegla; veces: number }[] {
  const cuenta = new Map<string, { regla: string; nivel: NivelRegla; veces: number }>()
  for (const { regla, nivel } of alertas) {
    const r = cuenta.get(regla)
    if (r) r.veces += 1
    else cuenta.set(regla, { regla, nivel, veces: 1 })
  }
  return [...cuenta.values()].sort((a, b) => b.veces - a.veces || NIVELES.indexOf(a.nivel) - NIVELES.indexOf(b.nivel)).slice(0, cuantas)
}

/** `con-12`: la conexión número 12 de la captura. */
export const leerConexion = (sel: string | null): number | undefined => {
  const m = /^con-(\d{1,3})$/.exec(sel ?? '')
  return m ? Number(m[1]) : undefined
}
