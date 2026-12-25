/** Qué incidentes se enseñan y en qué grupos. El orden es siempre el de la API. */
import { NOMBRE_ETAPA, type Incidente } from '@/dominio/incidente'
import { tituloIncidente, type Patron } from '@/dominio/patrones'
import { enumerar, mayuscula, sinTildes } from '@/dominio/texto'

/** `Lectura de la memoria de contraseñas y borrado de rastros`. */
export const resumirEtapas = (i: Incidente) => mayuscula(enumerar(i.etapas.map((x) => NOMBRE_ETAPA[x] ?? x)))

export interface Filtro {
  texto: string
  /** `undefined`: todos. */
  patron?: Patron
}

/** Busca en el título, las técnicas, lo que se vio, la captura y el identificador. */
export function filtrarIncidentes(incidentes: readonly Incidente[], { texto, patron }: Filtro, nombreCaptura: (id: string) => string): Incidente[] {
  const palabras = sinTildes(texto).split(/\s+/).filter(Boolean)
  return incidentes.filter((i) => {
    if (patron && i.patron !== patron) return false
    const donde = sinTildes([tituloIncidente(i), ...i.tecnicas, resumirEtapas(i), nombreCaptura(i.captura), i.captura, i.id].join(' '))
    return palabras.every((p) => donde.includes(p))
  })
}

export interface GrupoIncidentes {
  cobertura: number
  incidentes: Incidente[]
}

/** Un grupo por cobertura, de más a menos: la puntuación solo se compara entre incidentes con los mismos datos. */
export function porCobertura(incidentes: readonly Incidente[]): GrupoIncidentes[] {
  const coberturas = [...new Set(incidentes.map((i) => i.cobertura))].sort((a, b) => b - a)
  return coberturas.map((cobertura) => ({ cobertura, incidentes: incidentes.filter((i) => i.cobertura === cobertura) }))
}
