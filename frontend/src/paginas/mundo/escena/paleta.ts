/** Los colores del globo: los tokens del tema activo, que three.js no sabe leer del CSS. Ninguno se escribe aquí. */
import type { NivelRegla } from '@/dominio/incidente'

import type { TonoTraza } from '../vista'

const TOKENS = [
  'globo-oceano', 'globo-tierra', 'globo-costa', 'globo-frontera', 'globo-reticula', 'globo-aire', 'acento', 'superficie', 'texto-suave', 'borde-fuerte',
  'sev-critica', 'sev-alta', 'sev-media', 'sev-baja', 'sev-info', 'linea-bloqueada',
  'relleno-critica', 'relleno-alta', 'relleno-media', 'relleno-baja', 'relleno-info',
] as const

export type PaletaMundo = Record<(typeof TOKENS)[number], string>
type Color = keyof PaletaMundo

export function leerPaleta(): PaletaMundo {
  const estilo = getComputedStyle(document.documentElement)
  return Object.fromEntries(TOKENS.map((t) => [t, estilo.getPropertyValue(`--${t}`).trim() || '#8a94a2'])) as PaletaMundo
}

const TINTA: Record<TonoTraza, Color> = {
  critical: 'sev-critica',
  high: 'sev-alta',
  medium: 'sev-media',
  low: 'sev-baja',
  informational: 'sev-info',
  ataque: 'sev-critica',
  cortada: 'linea-bloqueada',
}
export const colorDe = (tono: TonoTraza) => TINTA[tono]

/** Las columnas llevan los mismos colores que en la red. */
export const RELLENO: Record<NivelRegla, Color> = { critical: 'relleno-critica', high: 'relleno-alta', medium: 'relleno-media', low: 'relleno-baja', informational: 'relleno-info' }
