/**
 * Lógica de la página de alertas: qué captura se abre, qué filtros guardados valen y cómo se escribe cada hora.
 */
import { esNivel, type CapturaAlertas, type FilaAlertas, type OrdenAlertas } from '@/api/alertas'
import type { NivelRegla } from '@/api/tipos'
import { esObjeto } from '@/componentes/datos/useEstadoSesion'

/** Valor de «todas las capturas» en el selector y en la URL. */
export const TODAS = 'todas'
/** APT29 day1: es la captura del resto del portal. */
const CAPTURA_INICIAL = 'SDWIN-200501225525'

export interface Filtros {
  orden: OrdenAlertas
  captura: string | null
  nivel: NivelRegla | null
}

/** La lista empieza por variedad: es el orden que se midió mejor (`scoring/protocolo-ataque-normal.md`). */
export const FILTROS_INICIALES: Filtros = { orden: 'variedad', captura: null, nivel: null }

export const esFiltros = (v: unknown): v is Filtros =>
  esObjeto(v) &&
  (v.orden === 'variedad' || v.orden === 'severidad') &&
  (v.captura === null || typeof v.captura === 'string') &&
  (v.nivel === null || esNivel(v.nivel))

/**
 * La captura que se enseña: la primera candidata que exista (la de la URL, la última elegida) o la inicial. Sin filtrar
 * mandaría un solo equipo que ejecutaba pruebas de ataque seguidas, así que «todas» solo sale si se pide.
 */
export function elegirCaptura(capturas: readonly CapturaAlertas[], ...candidatas: (string | null)[]): string {
  const existe = (id: string | null): id is string => id === TODAS || capturas.some((c) => c.id === id)
  return [...candidatas, CAPTURA_INICIAL].find(existe) ?? capturas[0]?.id ?? TODAS
}

/** Las primeras filas son del mismo equipo y entre la primera y la última no hay ni una regla de diferencia. */
export function casiEmpatan(filas: readonly FilaAlertas[]): boolean {
  const primeras = filas.slice(0, 10)
  const [a, b] = [primeras[0], primeras.at(-1)]
  return primeras.length > 1 && primeras.every((f) => f.captura === a.captura && f.equipo === a.equipo) && a.variedad - b!.variedad < 1
}

const dia = (iso: string) => new Date(iso).toISOString().slice(0, 10)

/** `2020-05-02T03:08:34.120Z` → `03:08:34`. Al segundo: la lista junta eventos con y sin milisegundos. */
export const horaUtc = (iso: string) => new Date(iso).toISOString().slice(11, 19)

/** El día y el tramo horario (UTC) de una fila. El día del final solo se escribe si es otro. */
export function tramo(desde: string, hasta: string): { dia: string; horas: string } {
  const [a, b] = [dia(desde), dia(hasta)]
  if (a === b && horaUtc(desde) === horaUtc(hasta)) return { dia: a, horas: horaUtc(desde) }
  return { dia: a, horas: `${horaUtc(desde)} → ${a === b ? '' : `${b} `}${horaUtc(hasta)}` }
}
