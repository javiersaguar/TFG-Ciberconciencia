/** Piezas de texto que comparten los módulos de `src/dominio/`. */

/** `['A', 'B', 'C']` → `A, B y C`. */
export function enumerar(partes: readonly string[]): string {
  if (partes.length < 2) return partes[0] ?? ''
  const ultima = partes[partes.length - 1]
  const nexo = /^(i|hi)(?!e)/i.test(ultima) ? 'e' : 'y'
  return `${partes.slice(0, -1).join(', ')} ${nexo} ${ultima}`
}

/** Lo que queda de una lista de grupos o programas que no se nombra entera. */
export const yMas = (n: number) => (n === 1 ? ' y otro más' : ` y ${miles(n)} más`)

/** Sin mayúsculas ni tildes, para buscar y comparar. */
export const sinTildes = (texto: string) => texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

const dos = (n: number) => String(n).padStart(2, '0')

/** `08:05:52`, en UTC: todas las horas del portal son las del evento. */
export function hora(ms: number): string {
  const d = new Date(ms)
  return `${dos(d.getUTCHours())}:${dos(d.getUTCMinutes())}:${dos(d.getUTCSeconds())}`
}

/** `08:05`. */
export const horaCorta = (ms: number) => hora(ms).slice(0, 5)

/** `08:04 a 08:06`, o una sola hora si empieza y acaba en la misma. */
export function tramo(desde: number, hasta: number, comoHora: (ms: number) => string = hora): string {
  const [a, b] = [comoHora(desde), comoHora(hasta)]
  return a === b ? a : `${a} a ${b}`
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** `2 de mayo de 2020`. */
export function dia(ms: number): string {
  const d = new Date(ms)
  return `${d.getUTCDate()} de ${MESES[d.getUTCMonth()]} de ${d.getUTCFullYear()}`
}

/** `2 may 2020`, para las tablas. */
export function diaCorto(ms: number): string {
  const d = new Date(ms)
  return `${d.getUTCDate()} ${MESES[d.getUTCMonth()].slice(0, 3)} ${d.getUTCFullYear()}`
}

/** `2 min 14 s`, `41 s`, `1 h 5 min`. Por debajo de un segundo, `menos de 1 s`. */
export function duracion(ms: number): string {
  const s = Math.round(ms / 1000)
  if (s < 1) return 'menos de 1 s'
  if (s < 60) return `${s} s`
  const min = Math.floor(s / 60)
  if (min < 60) return s % 60 ? `${min} min ${s % 60} s` : `${min} min`
  const h = Math.floor(min / 60)
  return min % 60 ? `${h} h ${min % 60} min` : `${h} h`
}

/** `3.560.644`: puntos cada tres cifras a partir de cinco, como pide la norma española. */
export const miles = (n: number) => new Intl.NumberFormat('es-ES').format(n)

/** `5,9 %` a partir de la fracción. */
export const porciento = (v: number, cifras = 0) => `${(v * 100).toLocaleString('es-ES', { minimumFractionDigits: cifras, maximumFractionDigits: cifras })} %`

const UNIDADES = ['B', 'kB', 'MB', 'GB', 'TB']
/** `17,5 GB`: tres cifras y la unidad que toque. */
export function tamano(bytes: number): string {
  const n = bytes < 1000 ? 0 : Math.min(UNIDADES.length - 1, Math.floor(Math.log10(bytes) / 3))
  return `${(bytes / 1000 ** n).toLocaleString('es-ES', { maximumSignificantDigits: 3 })} ${UNIDADES[n]}`
}

/** Con la primera letra en mayúscula. */
export const mayuscula = (s: string) => s && s[0].toUpperCase() + s.slice(1)
