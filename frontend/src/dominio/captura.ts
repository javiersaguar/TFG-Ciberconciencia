/** El nombre con el que se enseña una captura. Los títulos originales llevan identificadores y notas de trabajo. */
import { dia, mayuscula } from './texto'

export interface Captura {
  id: string
  nombre: string
  /** El título completo, con sus notas. */
  titulo: string
  /** Filas de la lista de alertas. */
  filas: number
  alertas: number
  /** Equipos con alguna alerta. */
  equipos: number
}

/**
 *   nombreCaptura('COMISET-REAL-v2-host-fed53e099f40-20220705-h18 (desktop-…)')   // «COMISET, 5 de julio de 2022 a las 18 h»
 *   nombreCaptura('covenant_psremoting_grunt')                                    // «Covenant psremoting grunt»
 */
export function nombreCaptura(titulo: string): string {
  const apt29 = /^APT29 day(\d)/.exec(titulo)
  if (apt29) return `APT29, día ${apt29[1]}`
  if (titulo.startsWith('COMISET')) {
    const nombre = /^COMISET[ -]LAB/.test(titulo) ? 'COMISET, laboratorio' : 'COMISET'
    const cuando = /(\d{4})-?(\d{2})-?(\d{2})[ -]h(\d{2})/.exec(titulo)
    return cuando ? `${nombre}, ${dia(Date.UTC(Number(cuando[1]), Number(cuando[2]) - 1, Number(cuando[3])))} a las ${Number(cuando[4])} h` : nombre
  }
  if (titulo.startsWith('Laboratorio propio')) return /l[ií]nea base/.test(titulo) ? 'Laboratorio propio, actividad normal' : 'Laboratorio propio, sesión de ataque'
  return titulo.includes(' ') ? titulo : mayuscula(titulo.replaceAll('_', ' '))
}
