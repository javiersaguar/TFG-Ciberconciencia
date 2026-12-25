/** Los colores de la maqueta: los tokens del tema activo, que three.js no sabe leer del CSS. Ninguno se escribe aquí. */
import { leerPaleta3D, type Paleta3D } from '@/paginas/conciencia/paleta3d'

import type { EstadoVisible } from '@/componentes/mapa/estados'

const PROPIOS = [
  'estado-comprometido', 'estado-riesgo', 'estado-aislado', 'estado-protegido', 'maqueta-peana', 'borde-fuerte', 'texto', 'atacante-borde',
  'relleno-critica', 'relleno-alta', 'relleno-media', 'relleno-baja', 'relleno-info',
] as const

export type PaletaRed = Paleta3D & Record<(typeof PROPIOS)[number], string>
export type Tono = keyof PaletaRed

export function leerPaleta(): PaletaRed {
  const estilo = getComputedStyle(document.documentElement)
  return { ...leerPaleta3D(), ...Object.fromEntries(PROPIOS.map((t) => [t, estilo.getPropertyValue(`--${t}`).trim() || '#8a94a2'])) } as PaletaRed
}

export interface AspectoPeana {
  suelo: Tono
  borde: Tono
  /** Igual que en el plano: el trazo discontinuo es lo que todavía no ha pasado o no se ve. */
  discontinuo?: boolean
  /** Cuánto brilla el borde. */
  brillo: number
}

export const PEANA: Record<EstadoVisible, AspectoPeana> = {
  tomado: { suelo: 'estado-comprometido', borde: 'sev-critica', brillo: 0.9 },
  supuesto: { suelo: 'estado-comprometido', borde: 'sev-critica', discontinuo: true, brillo: 0.6 },
  'tomado-aislado': { suelo: 'estado-aislado', borde: 'acento', brillo: 0.7 },
  aislado: { suelo: 'estado-aislado', borde: 'acento', brillo: 0.7 },
  alcanzable: { suelo: 'estado-riesgo', borde: 'sev-media', discontinuo: true, brillo: 0.6 },
  protegido: { suelo: 'estado-protegido', borde: 'ok', brillo: 0.5 },
  atacante: { suelo: 'atacante-fondo', borde: 'sev-critica', brillo: 0.9 },
  externo: { suelo: 'maqueta-peana', borde: 'maqueta-metal-claro', brillo: 0 },
  normal: { suelo: 'maqueta-peana', borde: 'maqueta-metal-claro', brillo: 0 },
  'sin-vigilar': { suelo: 'maqueta-peana', borde: 'maqueta-metal-claro', discontinuo: true, brillo: 0 },
}
