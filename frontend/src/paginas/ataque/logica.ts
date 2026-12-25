/** Qué se ve del grafo y en qué paso va. Sin React ni React Flow, para poder probarlo entero. */
import { EXTERIOR, idIncidente, type Arista, type Fundamento, type GrafoAtaque, type Hito, type Nodo, type TipoRelacion } from './grafo'

export const RELACIONES: readonly TipoRelacion[] = ['conexion', 'exterior', 'cuenta', 'programa', 'evidencia', 'hipotesis', 'dominio']
export const FUNDAMENTOS: readonly Fundamento[] = ['observado', 'inferido', 'hipotesis']

export const NOMBRE_RELACION: Record<TipoRelacion, string> = {
  conexion: 'Saltos entre equipos',
  exterior: 'Contacto con el atacante',
  cuenta: 'Cuenta que lo hace',
  programa: 'Mismo programa',
  evidencia: 'Prueba de un incidente',
  hipotesis: 'Hipótesis',
  dominio: 'Tráfico normal del dominio',
}
export const NOMBRE_FUNDAMENTO: Record<Fundamento, string> = { observado: 'Observado', inferido: 'Deducido', hipotesis: 'Hipótesis' }
export const QUE_ES_FUNDAMENTO: Record<Fundamento, string> = {
  observado: 'Está en los registros: una conexión, un programa, una cuenta.',
  inferido: 'Lo ha concluido la correlación al juntar varias pruebas.',
  hipotesis: 'Es posible con lo que se sabe, pero nadie lo ha visto.',
}

export interface Filtros {
  /** Id del incidente, o `null` para todo el ataque. */
  incidente: string | null
  /** Equipos que se ven; vacío, todos. */
  equipos: string[]
  relaciones: TipoRelacion[]
  fundamentos: Fundamento[]
}

/** El tráfico normal del dominio se oculta de entrada: es ruido de fondo y no ayuda a leer el ataque. */
export const FILTROS_INICIALES: Omit<Filtros, 'incidente'> = {
  equipos: [],
  relaciones: RELACIONES.filter((r) => r !== 'dominio'),
  fundamentos: [...FUNDAMENTOS],
}

export const alternar = <T,>(lista: readonly T[], valor: T): T[] => (lista.includes(valor) ? lista.filter((v) => v !== valor) : [...lista, valor])

/**
 * Lo que queda a la vista. Una pieza solo se ve si se ve su equipo; una relación, si se ven sus dos extremos. Un equipo
 * que no toca el incidente elegido no ocupa sitio.
 */
export function filtrarGrafo(grafo: GrafoAtaque, f: Filtros): { nodos: Nodo[]; aristas: Arista[] } {
  const incidente = f.incidente ? grafo.nodos.find((n) => n.id === idIncidente(f.incidente!)) : undefined
  const equipos = new Set(
    grafo.nodos
      .filter((n) => n.tipo === 'equipo' && (f.equipos.length === 0 || f.equipos.includes(n.titulo)) && (!incidente || n.incidentes.includes(f.incidente!)))
      .filter((n) => f.fundamentos.includes('hipotesis') || (n.tipo === 'equipo' && n.equipo.vigilado))
      .map((n) => n.titulo),
  )
  const visibles = grafo.nodos.filter((n) => {
    if (n.tipo === 'equipo') return equipos.has(n.titulo)
    if (!f.fundamentos.includes(n.fundamento)) return false
    if (n.tipo === 'exterior') return !incidente && f.relaciones.includes('exterior') && grafo.aristas.some((a) => a.destino === n.id && equipos.has(grafo.nodos.find((x) => x.id === a.origen)?.titulo ?? ''))
    if (!equipos.has(n.carril)) return false
    if (n.tipo === 'posible') return !incidente && f.relaciones.includes('hipotesis')
    if (n.tipo === 'cuenta' && !f.relaciones.includes('cuenta')) return false
    if (n.tipo === 'programa' && !f.relaciones.includes('conexion')) return false
    return !incidente || n.incidentes.includes(f.incidente!)
  })
  const ids = new Set(visibles.map((n) => n.id))
  const aristas = grafo.aristas.filter(
    (a) => f.relaciones.includes(a.relacion) && f.fundamentos.includes(a.fundamento) && ids.has(a.origen) && ids.has(a.destino) && (!incidente || a.relacion === 'dominio' || a.incidentes.length === 0 || a.incidentes.includes(f.incidente!)),
  )
  // Sin su equipo ya no se ven, y un equipo sin vigilar solo interesa si se puede llegar a él.
  const conAlgo = visibles.filter((n) => n.tipo !== 'equipo' || n.equipo.vigilado || visibles.some((x) => x.tipo === 'posible' && x.carril === n.titulo))
  return { nodos: conAlgo, aristas }
}

const esEquipo = (id: string) => id.startsWith('host-')

/** Los pasos de un incidente, o los de todo el ataque. */
export function hitosDe(grafo: GrafoAtaque, incidente: string | null): Hito[] {
  if (!incidente) return grafo.hitos
  const suyos = new Set(grafo.nodos.filter((n) => n.incidentes.includes(incidente) && n.tipo !== 'equipo' && n.tipo !== 'incidente').map((n) => n.id))
  return grafo.hitos.filter((h) => h.nodos.some((id) => suyos.has(id)))
}

/** Lo que ya ha aparecido al llegar a un paso, y lo que aparece justo en él. */
export function recorridoHasta(hitos: readonly Hito[], indice: number): { antes: Set<string>; ahora: Set<string> } {
  const antes = new Set(hitos.slice(0, indice).flatMap((h) => [...h.nodos, ...h.aristas]))
  const ahora = new Set([...(hitos[indice]?.nodos ?? []), ...(hitos[indice]?.aristas ?? [])])
  return { antes, ahora }
}

/** El número de cada paso, en la pieza que mejor lo representa: la primera que no sea el equipo. */
export function numerarPasos(hitos: readonly Hito[]): ReadonlyMap<string, number[]> {
  const numeros = new Map<string, number[]>()
  for (const h of hitos) {
    const principal = h.nodos.find((id) => !esEquipo(id)) ?? h.nodos[0]
    if (principal) numeros.set(principal, [...(numeros.get(principal) ?? []), h.numero])
  }
  return numeros
}

/** El paso en el que se está en un momento: el último que ya ha ocurrido. */
export function pasoEn(hitos: readonly Hito[], momento: number): number | null {
  const n = hitos.findLastIndex((h) => !h.hipotesis && h.ms <= momento)
  return n === -1 ? null : n
}

/** Qué mira la cámara en un paso: sus piezas y las del anterior, para ver de dónde viene el atacante. */
export function encuadreDe(hitos: readonly Hito[], paso: number, visibles: readonly Nodo[]): string[] {
  const vistos = new Set(visibles.map((n) => n.id))
  return [...new Set([...hitos[paso].nodos, ...(paso > 0 ? hitos[paso - 1].nodos : [])])].filter((id) => vistos.has(id) && !esEquipo(id))
}

export const buscarElemento = (grafo: GrafoAtaque, id: string | null): Nodo | Arista | undefined =>
  id === null ? undefined : (grafo.nodos.find((n) => n.id === id) ?? grafo.aristas.find((a) => a.id === id))

export const esArista = (x: Nodo | Arista): x is Arista => 'relacion' in x

export const nombreDe = (grafo: GrafoAtaque, id: string): string => grafo.nodos.find((n) => n.id === id)?.titulo ?? id

/** El equipo del que habla un elemento, si es de la red. */
export const equipoDeNodo = (n: Nodo): string | undefined => (n.tipo === 'equipo' ? n.titulo : n.carril === EXTERIOR ? undefined : n.carril)
