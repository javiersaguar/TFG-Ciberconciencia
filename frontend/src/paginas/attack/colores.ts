import type { EstadoTecnica } from '@/dominio/cobertura'

const CALOR = ['bg-superficie text-texto', 'bg-calor-1 text-texto', 'bg-calor-2 text-texto', 'bg-calor-3 text-texto', 'bg-calor-4 text-texto', 'bg-calor-5 text-sobre-acento']

/** El aspecto de una casilla, igual en la matriz, en el mapa de tácticas y en la leyenda. */
export function claseCasilla(estado: EstadoTecnica, nivel: number): string {
  if (estado === 'sin_regla') return 'border-dashed border-borde-discontinuo bg-transparent text-texto-suave'
  return `${CALOR[nivel]} ${nivel === 0 ? 'border-borde-fuerte' : 'border-transparent'}`
}
