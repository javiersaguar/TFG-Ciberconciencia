/**
 * La actividad de un ataque, evento a evento: sus alertas sin agrupar y las conexiones entre sus equipos. Es lo que
 * enseñan la cronología, los pulsos de la red en 3D y las gráficas del resumen.
 *
 * Los textos (reglas, equipos, usuarios, procesos) son ENTRADA HOSTIL: se pintan siempre como texto.
 */
import type { IncidenteEscenario } from './escenario'
import { NIVELES, type NivelRegla } from './incidente'

export interface AlertaSuelta {
  id: string
  en: number
  regla: string
  nivel: NivelRegla
  tecnicas: string[]
  /** Nombres de ATT&CK en minúsculas (`credential-access`). Puede ir vacío: hay reglas sin táctica. */
  tacticas: string[]
  equipo: string
  usuario: string | null
  proceso: string | null
  /** Número de evento de Windows. */
  evento: number
  /** La hora se ha reconstruido y solo llega al segundo. */
  aproximada: boolean
  /** Los incidentes que la usan como prueba. */
  incidentes: string[]
}

/** Una conexión entre dos equipos vigilados por un servicio de administración remota. */
export interface ConexionVista {
  en: number
  origen: string
  destino: string
  puerto: number
  servicio: string
  usuario: string | null
  proceso: string | null
}

export interface Actividad {
  escenario: string
  captura: string
  /** Todo lo que se guardó, salte o no alguna regla: cuántos eventos hubo en cada minuto. */
  minutos: { en: number; eventos: number }[]
  /** De qué registro de Windows salen, de más a menos. */
  registros: { nombre: string; eventos: number }[]
  alertas: AlertaSuelta[]
  conexiones: ConexionVista[]
}

/** Desde este número de evento la hora no viene completa en el registro y se reconstruye con resolución de segundo. */
export const PRIMER_EVENTO_APROXIMADO = 1000

const MINUTO = 60_000

export type PorNivel = Record<NivelRegla, number>
const vacio = (): PorNivel => ({ critical: 0, high: 0, medium: 0, low: 0, informational: 0 })

export interface Minuto {
  /** Cuándo empieza. */
  en: number
  total: number
  porNivel: PorNivel
}

/** Las alertas de cada minuto entre dos momentos, también los minutos sin ninguna. */
export function porMinuto(alertas: readonly AlertaSuelta[], inicio: number, fin: number): Minuto[] {
  const primero = Math.floor(inicio / MINUTO)
  const minutos = Array.from({ length: Math.floor(fin / MINUTO) - primero + 1 }, (_, i): Minuto => ({ en: (primero + i) * MINUTO, total: 0, porNivel: vacio() }))
  for (const a of alertas) {
    const m = minutos[Math.floor(a.en / MINUTO) - primero]
    if (!m) continue
    m.total += 1
    m.porNivel[a.nivel] += 1
  }
  return minutos
}

/**
 * Los eventos guardados hasta un momento. Solo se sabe cuántos hay en cada minuto, así que dentro del minuto en curso
 * se reparten por igual.
 */
export function eventosHasta(minutos: Actividad['minutos'], momento: number): number {
  let suma = 0
  for (const m of minutos) suma += m.eventos * Math.min(1, Math.max(0, (momento - m.en) / MINUTO))
  return Math.round(suma)
}

/** Cuántas alertas hay de cada nivel, de más a menos grave, sin los niveles vacíos. */
export function repartoPorNivel(alertas: readonly AlertaSuelta[]): { nivel: NivelRegla; alertas: number }[] {
  const cuenta = vacio()
  for (const a of alertas) cuenta[a.nivel] += 1
  return NIVELES.filter((n) => cuenta[n] > 0).map((nivel) => ({ nivel, alertas: cuenta[nivel] }))
}

export interface MapaTacticas {
  /** De la que más alertas tiene a la que menos. */
  tacticas: string[]
  equipos: string[]
  /** `celdas[táctica][equipo]`. */
  celdas: number[][]
  /** Alertas de cada equipo cuya regla no dice ninguna táctica. */
  sinTactica: number[]
  maximo: number
}

/** Una alerta con dos tácticas cuenta en las dos. */
export function porTacticaYEquipo(alertas: readonly AlertaSuelta[], equipos: readonly string[]): MapaTacticas {
  const filas = new Map<string, number[]>()
  const sinTactica = equipos.map(() => 0)
  for (const a of alertas) {
    const columna = equipos.indexOf(a.equipo)
    if (columna < 0) continue
    if (a.tacticas.length === 0) sinTactica[columna] += 1
    for (const t of a.tacticas) {
      const fila = filas.get(t) ?? equipos.map(() => 0)
      fila[columna] += 1
      filas.set(t, fila)
    }
  }
  const suma = (fila: readonly number[]) => fila.reduce((s, x) => s + x, 0)
  const ordenadas = [...filas].sort((a, b) => suma(b[1]) - suma(a[1]) || a[0].localeCompare(b[0]))
  const celdas = ordenadas.map(([, fila]) => fila)
  return { tacticas: ordenadas.map(([t]) => t), equipos: [...equipos], celdas, sinTactica, maximo: Math.max(0, ...celdas.flat(), ...sinTactica) }
}

/** Las alertas de un incidente. */
export const deIncidente = (alertas: readonly AlertaSuelta[], id: string) => alertas.filter((a) => a.incidentes.includes(id))

/** El movimiento lateral del que forma parte una conexión, si alguno la explica. */
export const saltoDe = (c: ConexionVista, incidentes: readonly IncidenteEscenario[]) =>
  incidentes.find((i) => i.patron === 'P2' && i.equipos[0]?.nombre === c.origen && i.equipos[1]?.nombre === c.destino && c.en >= i.desde - 1000 && c.en <= i.hasta + 1000)
