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

/** Una lista de objetos, cada uno leído con `leer`. */
export function lista<T>(o: Objeto, nombre: string, leer: (v: Objeto) => T): T[] {
  return campo(o, nombre, esLista).map((x) => leer(objeto(x)))
}

export const esTexto = (v: unknown): v is string => typeof v === 'string'
export const esTextoONulo = (v: unknown): v is string | null => v === null || esTexto(v)
export const esNumero = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
export const esNumeroONulo = (v: unknown): v is number | null => v === null || esNumero(v)
export const esLogico = (v: unknown): v is boolean => typeof v === 'boolean'
export const esLista = (v: unknown): v is unknown[] => Array.isArray(v)
export const sonTextos = (v: unknown): v is string[] => Array.isArray(v) && v.every(esTexto)
export const esFecha = (v: unknown): v is string => esTexto(v) && !Number.isNaN(Date.parse(v))
export const esUnoDe = <T extends string>(valores: readonly T[]) => (v: unknown): v is T => valores.includes(v as T)

/** Una fecha del contrato en milisegundos. */
export const instante = (o: Objeto, nombre: string): number => Date.parse(campo(o, nombre, esFecha))

/** `SCRANTON.dmevals.local` → `SCRANTON`. Una dirección IP se deja entera. */
export const hostCorto = (fqdn: string): string => (/^[\d.]+$/.test(fqdn) ? fqdn : fqdn.split('.')[0].toUpperCase())
