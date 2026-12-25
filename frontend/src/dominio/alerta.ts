/**
 * La lista de alertas agrupadas: una fila son las alertas de la misma regla en el mismo equipo, sin huecos de más de
 * una hora (`scoring/model.md`, «Lista de alertas»). Tiene dos órdenes: por variedad, primero las que saltan rodeadas de
 * más reglas distintas (es lo que mejor separa un ataque de una alerta suelta), y por severidad.
 *
 * Los textos (reglas, equipos) son ENTRADA HOSTIL: se pintan siempre como texto.
 */
import type { NivelRegla } from './incidente'
import { sinTildes } from './texto'

export interface FilaAlertas {
  id: string
  captura: string
  equipo: string
  regla: string
  nivel: NivelRegla
  /** De 1 a 5, como la define OCSF. */
  severidad: number
  /** Reglas distintas a menos de 30 minutos en el mismo equipo, contando más las más cercanas. Como mínimo, 1. */
  variedad: number
  /** El momento de mayor variedad. */
  pico: number
  /** Las reglas más cercanas a ese momento, de más a menos cercana. */
  cercanas: string[]
  cercanasTotal: number
  alertas: number
  desde: number
  hasta: number
  tecnicas: string[]
  incidentes: string[]
}

export type OrdenAlertas = 'variedad' | 'severidad'

/** Los dos órdenes de la API (`api/datos.py`): cada uno desempata con el otro; después, lo más reciente. */
export function ordenarAlertas(filas: readonly FilaAlertas[], orden: OrdenAlertas): FilaAlertas[] {
  return [...filas].sort((a, b) => {
    const variedad = b.variedad - a.variedad
    const severidad = b.severidad - a.severidad
    const principal = orden === 'variedad' ? variedad || severidad : severidad || variedad
    return principal || b.hasta - a.hasta || (a.id < b.id ? -1 : 1)
  })
}

export interface FiltroAlertas {
  texto: string
  /** `undefined`: todos los niveles. */
  nivel?: NivelRegla
  /** Solo las que ningún incidente explica. */
  sueltas?: boolean
  /** Solo las que son prueba de este incidente. */
  incidente?: string
}

/** Conserva el orden de las filas. */
export function filtrarAlertas(filas: readonly FilaAlertas[], { texto, nivel, sueltas, incidente }: FiltroAlertas): FilaAlertas[] {
  const palabras = sinTildes(texto).split(/\s+/).filter(Boolean)
  return filas.filter((f) => {
    if (nivel && f.nivel !== nivel) return false
    if (sueltas && f.incidentes.length > 0) return false
    if (incidente && !f.incidentes.includes(incidente)) return false
    const donde = sinTildes([f.regla, f.equipo, ...f.tecnicas].join(' '))
    return palabras.every((p) => donde.includes(p))
  })
}
