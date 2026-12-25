/**
 * Lo que se sabe de los atacantes: los grupos de ATT&CK, los informes que leyó ML-2 y los indicadores de ThreatFox.
 *
 *   const uso = usoDe(grupos)                                  // cuántos grupos usan cada técnica
 *   const vistas = vistasHasta(actividad.alertas, momento)     // las técnicas que han saltado hasta ese momento
 *   const orden = parecidos(grupos, uso, vistas)               // a quién se parece, de más a menos
 *   const pistas = queBuscar(orden, uso, vistas, reglas, catalogo)   // lo que usan los más parecidos y aún no se ha visto
 *
 * Compartir técnicas con un grupo no dice quién ha sido: las usan muchos, y de unos grupos hay mucho más documentado que
 * de otros. Las técnicas se comparan tal cual, sin subir las subtécnicas a su familia.
 */
import type { AlertaSuelta } from './actividad'
import { ocurreFuera, type Catalogo, type Cobertura } from './cobertura'

export interface CampanaGrupo {
  id: string
  nombre: string
  /** `2019-08-01`. */
  desde: string | null
  hasta: string | null
}

/** Una técnica que ML-2 encontró en los informes sobre un grupo. */
export interface Leida {
  tecnica: string
  /** De 0 a 100. */
  confianza: number
  frases: number
  metodo: 'model' | 'dictionary' | 'both'
}

export interface GrupoAtaque {
  id: string
  nombre: string
  alias: readonly string[]
  /** El principio de su ficha de ATT&CK, en inglés. */
  resumen: string
  /** Las suyas y las de sus campañas. */
  tecnicas: ReadonlySet<string>
  campanas: readonly CampanaGrupo[]
  programas: readonly string[]
  leidas: readonly Leida[]
}

export interface Programa {
  id: string
  nombre: string
  /** También se usa de forma legítima: Mimikatz, PsExec. */
  herramienta: boolean
  indicadores: number
  vigentes: number
}

export interface Mitigacion {
  id: string
  nombre: string
  tecnicas: readonly string[]
}

export interface Informe {
  id: string
  titulo: string
  /** `2021-03-04`. */
  fecha: string
  url: string | null
  grupo: string | null
  tecnicas: readonly string[]
}

export interface TipoIndicador {
  tipo: string
  total: number
  caducados: number
  /** Días que vale desde que se vio. */
  dias: number | null
  /** Cuántos siguen valiendo cada semana, desde el día de la foto. */
  vivos: readonly number[]
}

export interface FamiliaIndicadores {
  nombre: string
  total: number
  caducados: number
  /** El programa de ATT&CK con el que coincide. */
  programa: string | null
}

export interface Indicadores {
  fuente: string
  /** El día del más nuevo y el día en que se marcaron los caducados. */
  foto: string
  revisado: string
  total: number
  caducados: number
  tipos: readonly TipoIndicador[]
  familias: number
  mayores: readonly FamiliaIndicadores[]
  familiasEnAttack: number
  enAttack: number
  /** Dos con los que probar el comprobador. */
  ejemplos: readonly string[]
  /** Los que se han comparado con los eventos guardados. */
  cruce: { hashes: number; direcciones: number; coinciden: readonly string[] }
}

export interface Amenazas {
  version: string
  grupos: readonly GrupoAtaque[]
  programas: readonly Programa[]
  mitigaciones: readonly Mitigacion[]
  informes: readonly Informe[]
  indicadores: Indicadores
}

/** Un indicador concreto, al comprobar un valor. */
export interface Indicador {
  valor: string
  tipo: string
  familia: string | null
  programa: string | null
  confianza: number
  /** Milisegundos. */
  desde: number
  hasta: number | null
  caducado: boolean
}

/** El grupo al que imita el ejercicio de MITRE del que salen las dos capturas con mapa de la red. */
export const IMITADO = 'G0016'

/** Cuántos grupos usan cada técnica. */
export function usoDe(grupos: readonly GrupoAtaque[]): ReadonlyMap<string, number> {
  const uso = new Map<string, number>()
  for (const g of grupos) for (const t of g.tecnicas) uso.set(t, (uso.get(t) ?? 0) + 1)
  return uso
}

/** Lo que pesa una técnica: la que usan casi todos no distingue a nadie. */
const peso = (tecnica: string, uso: ReadonlyMap<string, number>, cuantos: number) => Math.log((cuantos + 1) / ((uso.get(tecnica) ?? 0) + 1))

export interface Vista {
  /** La primera alerta que la nombra. */
  desde: number
  alertas: number
}

/** Las técnicas de las alertas que han saltado hasta un momento, por orden de llegada. */
export function vistasHasta(alertas: readonly AlertaSuelta[], momento: number): ReadonlyMap<string, Vista> {
  const vistas = new Map<string, Vista>()
  for (const a of alertas) {
    if (a.en > momento) continue
    for (const t of a.tecnicas) {
      const v = vistas.get(t)
      if (!v) vistas.set(t, { desde: a.en, alertas: 1 })
      else {
        v.alertas++
        v.desde = Math.min(v.desde, a.en)
      }
    }
  }
  return new Map([...vistas].sort(([, a], [, b]) => a.desde - b.desde))
}

type Tecnicas = ReadonlySet<string> | ReadonlyMap<string, unknown>

export interface Parecido {
  grupo: GrupoAtaque
  /** De las vistas, las que usa, primero la que usan menos grupos. */
  comunes: readonly string[]
  /** De 0 a 1: qué parte de lo visto usa, contando más lo raro que lo común. */
  explica: number
  /** De 0 a 1: además descuenta lo que el grupo usa y no se ha visto. */
  semejanza: number
}

/** Todos los grupos, primero el que explica más. En un empate, antes el que tiene menos técnicas: acierta con menos. */
export function parecidos(grupos: readonly GrupoAtaque[], uso: ReadonlyMap<string, number>, vistas: Tecnicas): Parecido[] {
  const w = (t: string) => peso(t, uso, grupos.length)
  let [visto, visto2] = [0, 0]
  for (const t of vistas.keys()) {
    visto += w(t)
    visto2 += w(t) ** 2
  }
  return grupos
    .map((grupo): Parecido => {
      const comunes = [...vistas.keys()].filter((t) => grupo.tecnicas.has(t)).sort((a, b) => w(b) - w(a) || a.localeCompare(b))
      const suyo2 = [...grupo.tecnicas].reduce((s, t) => s + w(t) ** 2, 0)
      return {
        grupo,
        comunes,
        explica: visto ? comunes.reduce((s, t) => s + w(t), 0) / visto : 0,
        semejanza: visto2 && suyo2 ? comunes.reduce((s, t) => s + w(t) ** 2, 0) / Math.sqrt(visto2 * suyo2) : 0,
      }
    })
    .sort((a, b) => b.explica - a.explica || a.grupo.tecnicas.size - b.grupo.tecnicas.size || a.grupo.nombre.localeCompare(b.grupo.nombre))
}

/** El puesto de un grupo en el otro orden, el que descuenta lo que usa y no se ha visto. */
export const puestoPorSemejanza = (orden: readonly Parecido[], id: string): number => {
  const suya = orden.find((p) => p.grupo.id === id)?.semejanza ?? 0
  return 1 + orden.filter((p) => p.semejanza > suya).length
}

/** De cuántos parecidos se mira lo que suelen hacer. */
export const CERCANOS = 10
/** Cuántas técnicas se proponen: con más, deja de ser una lista por la que empezar. */
export const PROPUESTAS = 15

export interface Pista {
  tecnica: string
  /** De los más parecidos, cuántos la usan. */
  laUsan: number
  reglas: number
}

/**
 * Lo que usan los más parecidos y aún no se ha visto, primero lo que usan más de ellos. Lo que ocurre fuera de la red solo
 * sale si alguna regla lo busca: no se puede buscar a mano.
 */
export function queBuscar(orden: readonly Parecido[], uso: ReadonlyMap<string, number>, vistas: Tecnicas, reglas: ReadonlyMap<string, number>, catalogo: Catalogo): Pista[] {
  if (vistas.size === 0) return []
  const votos = new Map<string, number>()
  for (const { grupo } of orden.slice(0, CERCANOS)) for (const t of grupo.tecnicas) if (!vistas.has(t)) votos.set(t, (votos.get(t) ?? 0) + 1)
  return [...votos]
    .filter(([t]) => reglas.has(t) || !ocurreFuera(catalogo.tecnicas[t].tacticas))
    .sort(([a, va], [b, vb]) => vb - va || (uso.get(b) ?? 0) - (uso.get(a) ?? 0) || a.localeCompare(b))
    .slice(0, PROPUESTAS)
    .map(([tecnica, laUsan]) => ({ tecnica, laUsan, reglas: reglas.get(tecnica) ?? 0 }))
}

/** Cuántas reglas buscan cada técnica. Las que no están no las busca ninguna. */
export const reglasDe = (cobertura: Cobertura): ReadonlyMap<string, number> => new Map(cobertura.tecnicas.filter((t) => t.reglas > 0).map((t) => [t.id, t.reglas]))

export interface Freno {
  mitigacion: Mitigacion
  /** Técnicas del grupo que frena y no frenaba ninguna de las anteriores. */
  nuevas: number
}

/** Las medidas de ATT&CK que más técnicas de un grupo frenan entre todas: cada una se elige por lo que añade a las anteriores. */
export function frenos(grupo: GrupoAtaque, mitigaciones: readonly Mitigacion[], cuantos = 3): Freno[] {
  const quedan = new Set(grupo.tecnicas)
  const elegidas: Freno[] = []
  while (elegidas.length < cuantos) {
    const mejor = mitigaciones
      .map((mitigacion) => ({ mitigacion, nuevas: mitigacion.tecnicas.filter((t) => quedan.has(t)).length }))
      .reduce<Freno | undefined>((a, b) => (b.nuevas > (a?.nuevas ?? 0) ? b : a), undefined)
    if (!mejor) break
    elegidas.push(mejor)
    for (const t of mejor.mitigacion.tecnicas) quedan.delete(t)
  }
  return elegidas
}

/** `T1059.001` → `T1059`. */
export const familia = (tecnica: string) => tecnica.slice(0, 5)

/** ¿Tiene ya ATT&CK esa técnica en la ficha del grupo? ML-2 no distingue subtécnicas: vale cualquiera de la familia. */
export const enSuFicha = (grupo: GrupoAtaque, tecnica: string) => [...grupo.tecnicas].some((t) => familia(t) === familia(tecnica))

/** Los programas de un grupo, primero los que tienen indicadores vigentes. */
export function programasDe(grupo: GrupoAtaque, programas: readonly Programa[]): Programa[] {
  return programas.filter((p) => grupo.programas.includes(p.id)).sort((a, b) => b.vigentes - a.vigentes || b.indicadores - a.indicadores || a.nombre.localeCompare(b.nombre))
}

export const gruposQueUsan = (programa: string, grupos: readonly GrupoAtaque[]) => grupos.filter((g) => g.programas.includes(programa))

/** La ficha pública de un grupo o de un programa. */
export const urlAttack = (id: string) => `https://attack.mitre.org/${id.startsWith('G') ? 'groups' : 'software'}/${id}/`
