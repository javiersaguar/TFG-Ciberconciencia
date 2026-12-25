/**
 * Cuántos indicadores siguen valiendo con el paso de las semanas, juntando los tipos que caducan a la vez.
 *
 *   const v = vigencia(amenazas.indicadores)
 *   v.capas[0]                  // { nombre: 'Hashes de ficheros', dias: 460, vivos: [53864, …] }
 *   v.total[v.revisada]         // los que valían la última vez que se miró
 */
import type { Indicadores } from '@/dominio/amenazas'

const DIA = 86_400_000
const SEMANA = 7 * DIA

const GRUPOS = [
  { clave: 'ficheros', nombre: 'Hashes de ficheros', tipos: ['sha256_hash', 'sha1_hash', 'md5_hash'] },
  { clave: 'dominios', nombre: 'Dominios', tipos: ['domain'] },
  { clave: 'direcciones', nombre: 'Direcciones y URL', tipos: ['ip:port', 'url'] },
] as const
export type ClaveCapa = (typeof GRUPOS)[number]['clave']

export interface Capa {
  clave: ClaveCapa
  nombre: string
  /** Lo que vale uno desde que se vio. */
  dias: number
  vivos: readonly number[]
}

export interface Vigencia {
  /** Primero la que más dura. */
  capas: readonly Capa[]
  total: readonly number[]
  /** Milisegundos de la semana 0. */
  desde: number
  /** La semana de la última revisión. */
  revisada: number
}

const sumar = (series: readonly (readonly number[])[], semanas: number) => Array.from({ length: semanas }, (_, s) => series.reduce((n, x) => n + (x[s] ?? 0), 0))

export function vigencia({ tipos, foto, revisado }: Indicadores): Vigencia {
  const semanas = Math.max(...tipos.map((t) => t.vivos.length))
  const capas = GRUPOS.map(({ clave, nombre, tipos: suyos }) => {
    const estos = tipos.filter((t) => suyos.some((x) => x === t.tipo))
    return { clave, nombre, dias: Math.max(...estos.map((t) => t.dias ?? 0)), vivos: sumar(estos.map((t) => t.vivos), semanas) }
  })
  const desde = Date.parse(foto)
  return { capas, total: sumar(capas.map((c) => c.vivos), semanas), desde, revisada: Math.min(semanas - 1, Math.ceil((Date.parse(revisado) - desde) / SEMANA)) }
}

export const fechaDe = (v: Vigencia, semana: number) => v.desde + semana * SEMANA

export interface MarcaMes {
  /** Semanas desde el principio, con decimales. */
  en: number
  texto: string
}
const MES = new Intl.DateTimeFormat('es', { month: 'short', timeZone: 'UTC' })

/** El primer día de cada trimestre; en enero, con el año. */
export function marcasDeMes(v: Vigencia): MarcaMes[] {
  const fin = fechaDe(v, v.total.length - 1)
  const marcas: MarcaMes[] = []
  const d = new Date(v.desde)
  for (let mes = d.getUTCMonth() + 1; ; mes++) {
    const en = Date.UTC(d.getUTCFullYear(), mes, 1)
    if (en > fin) return marcas
    const m = new Date(en).getUTCMonth()
    if (m % 3 === 0) marcas.push({ en: (en - v.desde) / SEMANA, texto: m === 0 ? `ene ${new Date(en).getUTCFullYear()}` : MES.format(en) })
  }
}
