/** Lo que decide quien revisa un incidente. */
export type EstadoTriaje = 'confirmado' | 'descartado'

export interface Triaje {
  estado: EstadoTriaje
  nota?: string
  /** Cuándo se decidió, en milisegundos. */
  cuando: number
}

export const NOMBRE_TRIAJE: Record<EstadoTriaje, string> = { confirmado: 'Confirmado', descartado: 'Descartado' }
