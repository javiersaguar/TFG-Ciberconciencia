/**
 * Validación de lo que llega de la API (o de su copia). Lo que no tiene la forma del contrato es un error que dice qué
 * campo falla, no una fila a medias.
 */
export type Objeto = Record<string, unknown>

const ERROR = 'La respuesta de la API no tiene el formato esperado'

export function objeto(v: unknown): Objeto {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new Error(ERROR)
  return v as Objeto
}

export function campo<T>(o: Objeto, nombre: string, valido: (v: unknown) => v is T): T {
  const v = o[nombre]
  if (!valido(v)) throw new Error(`${ERROR} (${nombre})`)
  return v
}

export const esTexto = (v: unknown): v is string => typeof v === 'string'
export const esTextoONulo = (v: unknown): v is string | null => v === null || esTexto(v)
export const esNumero = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
export const esLogico = (v: unknown): v is boolean => typeof v === 'boolean'
export const esLista = (v: unknown): v is unknown[] => Array.isArray(v)
export const sonTextos = (v: unknown): v is string[] => Array.isArray(v) && v.every(esTexto)
export const esFecha = (v: unknown): v is string => esTexto(v) && !Number.isNaN(Date.parse(v))
export const esUnoDe = <T extends string>(valores: readonly T[]) => (v: unknown): v is T => valores.includes(v as T)
