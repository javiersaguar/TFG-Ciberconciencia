/**
 * Lógica de la página de alertas: qué captura se abre y qué filtros de la URL y de la sesión valen.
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

/** `?incidente=`: solo un identificador con la forma de los de la API. */
export const leerIncidente = (v: string | null): string | undefined => (v && /^[0-9a-f]{32}$/.test(v) ? v : undefined)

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
