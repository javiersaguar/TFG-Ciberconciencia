/**
 * Qué enseña cada casilla de la matriz ATT&CK, con qué fuerza y en qué orden.
 *
 *   const columnas = ver(tacticas, { cuales: 'vista', texto: '', orden: 'alertas' })
 *   nivelDeCalor(valorDe(tecnica, 'alertas'), maximoDe(tacticas, 'alertas'))   // 0-5
 */
import type { AlertaSuelta } from '@/dominio/actividad'
import type { FilaAlertas } from '@/dominio/alerta'
import { NOMBRE_ESTADO, type Cobertura, type CoberturaTecnica, type EstadoTecnica, type Tactica, type Tecnica } from '@/dominio/cobertura'
import { sinTildes } from '@/dominio/texto'

/** Lo que cuenta el número de cada casilla y da su color. */
export type Capa = 'alertas' | 'reglas'
export type Orden = Capa | 'codigo'
export type Cuales = 'todas' | EstadoTecnica

export const ORDENES: readonly (readonly [Orden, string])[] = [
  ['alertas', 'Por alertas'],
  ['reglas', 'Por reglas'],
  ['codigo', 'Por código'],
]
export const leerOrden = (v: string | null): Orden => ORDENES.find(([o]) => o === v)?.[0] ?? 'alertas'

const CUALES: readonly Cuales[] = ['todas', 'vista', 'con_regla', 'sin_regla']
export const leerCuales = (v: string | null): Cuales => CUALES.find((x) => x === v) ?? 'todas'

/** Al ordenar por código, el número y el color siguen siendo las alertas. */
export const capaDe = (orden: Orden): Capa => (orden === 'reglas' ? 'reglas' : 'alertas')

export const valorDe = (t: Pick<CoberturaTecnica, 'alertas' | 'reglas'>, capa: Capa) => t[capa]
export const maximoDe = (tacticas: readonly Tactica[], capa: Capa) => Math.max(0, ...tacticas.flatMap((t) => t.tecnicas.map((x) => x[capa])))

/** De 1 a 5 en escala logarítmica, porque los valores van de uno a más de mil. 0 es que no hay nada que contar. */
export function nivelDeCalor(valor: number, maximo: number): number {
  if (valor <= 0 || maximo <= 0) return 0
  return Math.min(5, Math.max(1, Math.ceil((5 * Math.log1p(valor)) / Math.log1p(maximo))))
}

/** Los límites de cada nivel, para la leyenda: `[1, 4, 13, 62, 320]` es de cada uno el valor más pequeño. */
export function escalones(maximo: number): number[] {
  return [0, 1, 2, 3, 4].map((n) => (n === 0 ? 1 : Math.floor(Math.expm1((n * Math.log1p(maximo)) / 5)) + 1))
}

export interface Filtro {
  cuales: Cuales
  texto: string
  orden: Orden
}

const POR_ESTADO: Record<EstadoTecnica, number> = { vista: 0, con_regla: 1, sin_regla: 2 }

/** Las técnicas de cada táctica que pasan el filtro. Se busca por código o por nombre, también en sus variantes. */
export function ver(tacticas: readonly Tactica[], f: Filtro): Tactica[] {
  const buscado = sinTildes(f.texto.trim())
  const coincide = (t: { id: string; nombre: string }) => sinTildes(t.id).startsWith(buscado) || sinTildes(t.nombre).includes(buscado)
  const comparar = (a: Tecnica, b: Tecnica) => (f.orden === 'codigo' ? 0 : b[f.orden] - a[f.orden] || POR_ESTADO[a.estado] - POR_ESTADO[b.estado]) || a.id.localeCompare(b.id)
  return tacticas.map((t) => ({
    ...t,
    tecnicas: t.tecnicas.filter((x) => (f.cuales === 'todas' || x.estado === f.cuales) && (!buscado || coincide(x) || x.variantes.some(coincide))).toSorted(comparar),
  }))
}

/** «9 vistas de 20»; con un filtro puesto, cuántas quedan: «4 de 20». */
export function cuantas(t: Tactica, total: number, filtrada: boolean): string {
  if (filtrada) return `${t.tecnicas.length} de ${total}`
  const vistas = t.tecnicas.filter((x) => x.estado === 'vista').length
  return `${vistas} ${vistas === 1 ? 'vista' : 'vistas'} de ${total}`
}

/** Si lo que se busca solo aparece en alguna variante, la técnica se enseña desplegada. */
export function seDespliega(t: Tecnica, texto: string): boolean {
  const buscado = sinTildes(texto.trim())
  return buscado !== '' && t.variantes.some((v) => sinTildes(v.id).startsWith(buscado) || sinTildes(v.nombre).includes(buscado))
}

const ID_TECNICA = /^T\d{4}(\.\d{3})?$/

/** `?tecnica=`: la técnica o la subtécnica, y su familia. Solo las que están en el catálogo. */
export function buscarTecnica(tacticas: readonly Tactica[], id: string | null) {
  if (!id || !ID_TECNICA.test(id)) return undefined
  const familia = tacticas.flatMap((t) => t.tecnicas).find((t) => t.id === id.slice(0, 5))
  if (!familia) return undefined
  if (familia.id === id) return { familia, variante: undefined }
  const variante = familia.variantes.find((v) => v.id === id)
  return variante && { familia, variante }
}

export interface ReglaVista {
  titulo: string
  alertas: number
}

/** `T1003` abarca sus variantes; `T1003.001`, solo a ella. */
export const lleva = (tecnicas: readonly string[], id: string) => tecnicas.some((t) => t === id || t.startsWith(`${id}.`))

function sumar(filas: Iterable<{ regla: string; alertas: number }>): ReglaVista[] {
  const suma = new Map<string, number>()
  for (const f of filas) suma.set(f.regla, (suma.get(f.regla) ?? 0) + f.alertas)
  return [...suma].map(([titulo, alertas]) => ({ titulo, alertas })).sort((a, b) => b.alertas - a.alertas || a.titulo.localeCompare(b.titulo))
}

/** Las reglas que han saltado por una técnica, primero las que más. */
export const reglasDeFilas = (filas: readonly FilaAlertas[], id: string) => sumar(filas.filter((f) => lleva(f.tecnicas, id)))
export const reglasDeAlertas = (alertas: readonly AlertaSuelta[], id: string) => sumar(alertas.filter((a) => lleva(a.tecnicas, id)).map((a) => ({ regla: a.regla, alertas: 1 })))

/** En qué equipos se vio, primero en el que más. */
export function equiposDe(alertas: readonly AlertaSuelta[], id: string): { equipo: string; alertas: number }[] {
  return sumar(alertas.filter((a) => lleva(a.tecnicas, id)).map((a) => ({ regla: a.equipo, alertas: 1 }))).map(({ titulo, alertas: n }) => ({ equipo: titulo, alertas: n }))
}

/** La ficha pública de una técnica (T1003.001 está en /techniques/T1003/001/). */
export function urlTecnica(id: string): string {
  const [familia, sub] = id.split('.')
  return `https://attack.mitre.org/techniques/${familia}/${sub ? `${sub}/` : ''}`
}

/** Una capa de ATT&CK Navigator: se abre en su página para superponerla con las de otros. */
export function capaNavigator(cobertura: Cobertura, capa: Capa, version: string, titulo: string) {
  const datos = cobertura.tecnicas.filter((t) => t[capa] > 0)
  const unidad = capa === 'reglas' ? 'reglas' : 'alertas'
  return {
    name: `Cobertura por ${unidad}. ${titulo}`,
    versions: { attack: version.split('.')[0], navigator: '5.1.0', layer: '4.5' },
    domain: 'enterprise-attack',
    description: capa === 'reglas' ? 'Cuántas reglas cargadas buscan cada técnica.' : 'Cuántas alertas ha dado cada técnica.',
    techniques: datos.map((t) => ({ techniqueID: t.id, score: t[capa], comment: `${t[capa]} ${unidad}`, enabled: true })),
    gradient: { colors: ['#e3ebfe', '#3457eb'], minValue: 0, maxValue: Math.max(1, ...datos.map((t) => t[capa])) },
    legendItems: [],
    showTacticRowBackground: true,
    tacticRowBackground: '#dbe2ea',
    sorting: 3,
    layout: { layout: 'side', showID: true, showName: true },
    hideDisabled: false,
  }
}

/** Lo que dice una casilla a quien no ve el color. */
export function describir(t: Pick<Tecnica, 'id' | 'nombre' | 'estado' | 'alertas' | 'reglas'>): string {
  const cuantas = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`
  return `${t.nombre}, ${t.id}. ${NOMBRE_ESTADO[t.estado]}${t.reglas ? `: ${cuantas(t.reglas, 'regla', 'reglas')}, ${cuantas(t.alertas, 'alerta', 'alertas')}` : ''}`
}
