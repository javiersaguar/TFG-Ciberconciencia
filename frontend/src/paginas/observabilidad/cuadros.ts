/** Lo que se calcula para dibujar los cuadros de observabilidad. Sin React: se prueba aparte. */
import type { ConexionVista } from '@/dominio/actividad'
import type { Calidad, Carga, Punto, TipoEvento } from '@/dominio/cuadros'

/** Los cuatro cuadros. El `uid` es el del mismo cuadro en Grafana (`infra/grafana/dashboards`) y el que va en la dirección. */
export const CUADROS = [
  { uid: 'tfg-pipeline-health', titulo: 'Salud' },
  { uid: 'tfg-security-overview', titulo: 'Detección' },
  { uid: 'tfg-data-quality', titulo: 'Calidad' },
  { uid: 'tfg-lateral-movement', titulo: 'Conexiones' },
] as const
export type Cuadro = (typeof CUADROS)[number]['uid']

export const leerCuadro = (valor: string | null): Cuadro => CUADROS.find((c) => c.uid === valor)?.uid ?? CUADROS[0].uid

/** El mismo cuadro en Grafana, para cambiarlo o mirar otro periodo. */
export const enGrafana = (uid: Cuadro) => `http://localhost:3001/d/${uid}`

const suma = <T,>(cosas: readonly T[], de: (c: T) => number) => cosas.reduce((n, c) => n + de(c), 0)

/** Todas las cargas juntas. `perdidos`: lo leído que ni se tradujo ni se apartó. */
export function totalCargas(cargas: readonly Carga[]) {
  const leidos = suma(cargas, (c) => c.leidos)
  const normalizados = suma(cargas, (c) => c.normalizados)
  const apartados = suma(cargas, (c) => c.apartados)
  return { leidos, normalizados, apartados, perdidos: leidos - normalizados - apartados }
}

/** Los tipos de evento de cada canal, del canal con más eventos al que menos. */
export function porCanal(tipos: readonly TipoEvento[]): { canal: string; eventos: number; tipos: TipoEvento[] }[] {
  const canales = new Map<string, TipoEvento[]>()
  for (const t of tipos) canales.set(t.canal, [...(canales.get(t.canal) ?? []), t])
  return [...canales].map(([canal, suyos]) => ({ canal, eventos: suma(suyos, (t) => t.eventos), tipos: suyos })).sort((a, b) => b.eventos - a.eventos)
}

/** De los eventos sin proceso, cuántos son de tipos que nunca lo traen y cuántos tipos son. */
export function sinProcesoDeSerie(c: Calidad): { eventos: number; tipos: number } {
  const siempre = c.tipos.filter((t) => t.sinProceso === t.eventos)
  return { eventos: suma(siempre, (t) => t.eventos), tipos: siempre.length }
}

/** Cuánto tiempo comparten todos los canales de una captura, de 0 a 1 sobre lo que cubre el que más. */
export function solape(tramos: readonly { desde: number; hasta: number }[]): number {
  const largo = Math.max(...tramos.map((t) => t.hasta - t.desde))
  const comun = Math.min(...tramos.map((t) => t.hasta)) - Math.max(...tramos.map((t) => t.desde))
  return largo > 0 ? Math.max(0, comun) / largo : 0
}

export interface Caudal {
  clave: string
  origen: string
  servicio: string
  destino: string
  conexiones: ConexionVista[]
}
/** Las conexiones con el mismo origen, servicio y destino, juntas. De más a menos. */
export function caudales(conexiones: readonly ConexionVista[]): Caudal[] {
  const grupos = new Map<string, Caudal>()
  for (const c of conexiones) {
    const clave = `${c.origen}|${c.servicio}|${c.destino}`
    const grupo = grupos.get(clave)
    if (grupo) grupo.conexiones.push(c)
    else grupos.set(clave, { clave, origen: c.origen, servicio: c.servicio, destino: c.destino, conexiones: [c] })
  }
  return [...grupos.values()].sort((a, b) => b.conexiones.length - a.conexiones.length || a.clave.localeCompare(b.clave))
}

export interface Bloque {
  nombre: string
  cuantas: number
  arriba: number
  alto: number
}
export interface Cinta {
  clave: string
  servicio: string
  /** Lo que ocupa en cada columna: origen, servicio y destino. */
  en: readonly [Tramo, Tramo, Tramo]
}
type Tramo = readonly [arriba: number, alto: number]

/**
 * Reparte las conexiones en tres columnas (origen, servicio y destino) de `alto` px, con `hueco` px entre bloques. El
 * grosor de cada cinta es proporcional a cuántas conexiones lleva y es el mismo en las tres columnas.
 */
export function repartirCaudal(grupos: readonly Caudal[], alto: number, hueco: number): { columnas: readonly [Bloque[], Bloque[], Bloque[]]; cintas: Cinta[] } {
  const total = suma(grupos, (g) => g.conexiones.length)
  const de = [(g: Caudal) => g.origen, (g: Caudal) => g.servicio, (g: Caudal) => g.destino] as const
  const cuentas = de.map((campo) => {
    const n = new Map<string, number>()
    for (const g of grupos) n.set(campo(g), (n.get(campo(g)) ?? 0) + g.conexiones.length)
    return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  })
  // La misma escala en las tres: la que menos deja la columna con más bloques.
  const px = (alto - hueco * (Math.max(...cuentas.map((c) => c.length)) - 1)) / Math.max(1, total)
  const columnas = cuentas.map((cuenta) => {
    let y = (alto - total * px - hueco * (cuenta.length - 1)) / 2
    return cuenta.map(([nombre, cuantas]): Bloque => {
      const bloque = { nombre, cuantas, arriba: y, alto: cuantas * px }
      y += bloque.alto + hueco
      return bloque
    })
  }) as [Bloque[], Bloque[], Bloque[]]

  // Dentro de un bloque, las cintas van en el orden de los bloques de al lado para que se crucen lo menos posible.
  const orden = columnas.map((c) => new Map(c.map((b, i) => [b.nombre, i])))
  const cintas = new Map(grupos.map((g) => [g.clave, [] as Tramo[]]))
  columnas.forEach((bloques, i) => {
    const vecina = i === 1 ? 0 : 1
    for (const b of bloques) {
      let y = b.arriba
      const suyas = grupos.filter((g) => de[i](g) === b.nombre).sort((a, z) => orden[vecina].get(de[vecina](a))! - orden[vecina].get(de[vecina](z))! || orden[2].get(a.destino)! - orden[2].get(z.destino)!)
      for (const g of suyas) {
        const grosor = g.conexiones.length * px
        cintas.get(g.clave)![i] = [y, grosor]
        y += grosor
      }
    }
  })
  return { columnas, cintas: grupos.map((g) => ({ clave: g.clave, servicio: g.servicio, en: cintas.get(g.clave) as unknown as Cinta['en'] })) }
}

/** La forma de una cinta entre dos columnas, de `x0` a `x1`. */
export function trazoCinta([a, altoA]: Tramo, [b, altoB]: Tramo, x0: number, x1: number): string {
  const m = (x0 + x1) / 2
  return `M${x0},${a}C${m},${a} ${m},${b} ${x1},${b}L${x1},${b + altoB}C${m},${b + altoB} ${m},${a + altoA} ${x0},${a + altoA}Z`
}

/** El punto de una serie más cercano a un momento. */
export function masCercano(puntos: readonly Punto[], en: number): Punto | undefined {
  let mejor = puntos[0]
  for (const p of puntos) if (Math.abs(p[0] - en) < Math.abs(mejor[0] - en)) mejor = p
  return mejor
}
