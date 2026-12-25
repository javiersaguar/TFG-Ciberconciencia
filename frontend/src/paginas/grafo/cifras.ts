/**
 * Lo que ha pasado por cada pieza hasta un momento del ataque. Lógica pura: las cuentas salen de los datos de la API y
 * no hay ninguna animada.
 */
import { eventosHasta, type Actividad } from '@/dominio/actividad'
import type { Escenario, IncidenteEscenario } from '@/dominio/escenario'
import type { Incidente } from '@/dominio/incidente'
import { situar } from '@/dominio/razonador'
import { miles } from '@/dominio/texto'

import type { IdPieza } from './piezas'

/**
 * Líneas de cada captura y las que no se supo traducir. No están en el almacén, que solo guarda lo traducido: se
 * apuntaron al cargarlas (`docs/demo/d1.md` el día 1 y `docs/encargos/notas-datasets-fa.md` el día 2).
 */
const LECTURA: Record<string, { lineas: number; rechazadas: number }> = {
  'apt29-day1': { lineas: 196_081, rechazadas: 1_252 },
  'apt29-day2': { lineas: 587_286, rechazadas: 1_807 },
}

export interface Estado {
  momento: number
  lectura?: { lineas: number; rechazadas: number }
  eventos: number
  /** Las alertas van en orden: estas son las primeras de la lista. */
  alertas: number
  /** Los que ya se conocen, el último al final. */
  incidentes: IncidenteEscenario[]
  /** Pasos del atacante que algún incidente demuestra. */
  pasos: number
  /** De más a menos urgente. */
  prioridades: Incidente[]
}

export function estadoEn(e: Escenario, actividad: Actividad, incidentes: readonly Incidente[], momento: number): Estado {
  const conocidos = e.incidentes.filter((i) => i.hasta <= momento).toSorted((a, b) => a.hasta - b.hasta)
  const ids = new Set(conocidos.map((i) => i.id))
  const despues = actividad.alertas.findIndex((a) => a.en > momento)
  return {
    momento,
    lectura: LECTURA[e.id],
    // La captura sigue unos segundos después del último hecho del ataque: al final cuentan todos.
    eventos: momento >= e.fin ? actividad.minutos.reduce((n, m) => n + m.eventos, 0) : eventosHasta(actividad.minutos, momento),
    alertas: despues < 0 || momento >= e.fin ? actividad.alertas.length : despues,
    incidentes: conocidos,
    pasos: situar(e, momento).probados.length,
    prioridades: incidentes.filter((i) => ids.has(i.id)).toSorted((a, b) => b.puntuacion - a.puntuacion),
  }
}

export interface Cifra {
  valor: string
  texto: string
}

export const dosDecimales = (n: number) => n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const cuantos = (n: number, uno: string, varios: string): Cifra => ({ valor: miles(n), texto: n === 1 ? uno : varios })

/** La cifra de cada tarjeta. Las piezas que no están no cuentan nada del ataque, o todavía no tienen nada que contar. */
export function cifras(s: Estado): Partial<Record<IdPieza, Cifra>> {
  const [primero] = s.prioridades
  return {
    telemetria: s.lectura && cuantos(s.lectura.lineas, 'registro en la captura', 'registros en la captura'),
    normalizador: cuantos(s.eventos, 'evento traducido', 'eventos traducidos'),
    dlq: s.lectura && cuantos(s.lectura.rechazadas, 'en toda la captura', 'en toda la captura'),
    deteccion: cuantos(s.alertas, 'alerta', 'alertas'),
    cep: cuantos(s.incidentes.length, 'incidente', 'incidentes'),
    grafo: cuantos(s.pasos, 'paso demostrado', 'pasos demostrados'),
    scoring: primero && { valor: dosDecimales(primero.puntuacion), texto: `el primero, en ${primero.equipos.at(-1)}` },
  }
}
