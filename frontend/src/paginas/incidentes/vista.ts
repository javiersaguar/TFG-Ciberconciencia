/**
 * Lógica de la página de incidentes: grupos por cobertura, filtros y enlaces de la detección de octubre.
 */
import { PATRONES, type IncidentePriorizado, type Patron } from '@/api/prioridad'
import { esListaDeTextos, esObjeto } from '@/componentes/datos/useEstadoSesion'

export interface Filtros {
  texto: string
  patrones: Patron[]
}

/** Los equipos de un incidente; en P2, de dónde a dónde. */
export const equiposDe = (i: Pick<IncidentePriorizado, 'equipos' | 'patron'>) => i.equipos.join(i.patron === 'P2' ? ' → ' : ', ')

export const FILTROS_INICIALES: Filtros = { texto: '', patrones: [...PATRONES] }

export const esFiltros = (v: unknown): v is Filtros =>
  esObjeto(v) && typeof v.texto === 'string' && esListaDeTextos(v.patrones) && v.patrones.every((p) => PATRONES.includes(p as Patron))

/** Busca sin distinguir mayúsculas ni tildes en equipos, captura (con su título) y técnicas. Conserva el orden. */
export function filtrar(lista: readonly IncidentePriorizado[], { texto, patrones }: Filtros, tituloDe: (captura: string) => string): IncidentePriorizado[] {
  const normalizar = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
  const buscado = normalizar(texto.trim())
  return lista.filter((i) => patrones.includes(i.patron) && normalizar([i.id, i.captura, tituloDe(i.captura), ...i.equipos, ...i.tecnicas].join(' ')).includes(buscado))
}

export interface GrupoCobertura {
  cobertura: number
  total: number
  incidentes: IncidentePriorizado[]
}

/**
 * Un grupo por cobertura, de más a menos: la puntuación solo se compara dentro de cada uno. `visibles` es la lista ya
 * filtrada; el total es el de la lista entera.
 */
export function porCobertura(todos: readonly IncidentePriorizado[], visibles: readonly IncidentePriorizado[]): GrupoCobertura[] {
  const coberturas = [...new Set(todos.map((i) => i.cobertura))].sort((a, b) => b - a)
  const de = (lista: readonly IncidentePriorizado[], cobertura: number) => lista.filter((i) => i.cobertura === cobertura)
  return coberturas.map((cobertura) => ({ cobertura, total: de(todos, cobertura).length, incidentes: de(visibles, cobertura) }))
}

/**
 * Campañas de la detección de octubre (las que usan las demás pantallas) → el mismo incidente en la detección actual:
 * mismo patrón, captura y equipos, y con la ventana solapada. Un test lo comprueba con los datos.
 */
export const DE_OCTUBRE: Readonly<Record<string, string>> = {
  'p1-scranton-1': 'bd92a84c8a7746f7cbb7f63bcaaaf568',
  'p1-nashua': '585dd85597067feb6f034d6745061d50',
  'p2-scranton-nashua': '07c1426c17179d180b24073e097edfdc',
  'p1-lsass_campaign_01': '3518e7106d09160e6c6e7727eb71a771',
  'p1-lsass_campaign_02': '759c6b60be9b1c67d38ba021953516c3',
  'p1-lsass_campaign_03': '1b00a9a774cc40ae3e8bdbca8e13a26e',
  'p1-lsass_campaign_04': 'd262a0b1cf8acc11150ec166449bd5dc',
  'p1-lsass_campaign_05': 'b210a1d50d6c20f4d42d06f7f14e37a2',
  'p1-lsass_campaign_06': 'f9e27b311516feab05491ec1f56959ba',
  'p1-lsass_campaign_07': '859c4e8815d2884d234b34fcad50b4cc',
  'p1-sdwin-201018195009': '295d8f322d3914dc748c92b0b73b0099',
}
/** La única que la detección actual ya no da. */
export const SIN_EQUIVALENTE = 'p1-scranton-2'

/** El incidente de `?id=`, también si el enlace es de la detección de octubre. Lo que no exista se ignora. */
export function leerIncidente(id: string | null, lista: readonly IncidentePriorizado[]): IncidentePriorizado | undefined {
  if (!id) return undefined
  const actual = Object.hasOwn(DE_OCTUBRE, id) ? DE_OCTUBRE[id] : id
  return lista.find((i) => i.id === actual)
}

/** El id de octubre de un incidente, para enlazar con las pantallas que siguen con esa detección. */
export const idDeOctubre = (id: string): string | undefined => Object.keys(DE_OCTUBRE).find((viejo) => DE_OCTUBRE[viejo] === id)
