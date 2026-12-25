/**
 * Los nombres de los sitios sin pisarse. Se colocan por orden de importancia: cada uno al lado que prefiere, si está
 * libre; si no, al otro; y el que no cabe en ninguno no se escribe (sigue en la lista del panel).
 */
import type { Margen } from './encuadres'
import type { Lado, Sitio } from './vista'

export interface PorColocar {
  id: string
  /** Su punto en el lienzo, en píxeles desde la esquina de arriba a la izquierda. */
  x: number
  y: number
  /** Lo que mide el rótulo de largo. */
  ancho: number
  lado: Lado
}

/** Lo que mide de alto, con un poco de aire. */
const ALTO = 28
/** Lo que se separa de su punto. */
export const SEPARACION = 11

/** Por debajo de este ancho, los nombres van sin lo que llevan entre paréntesis. */
export const ESTRECHO = 480
/** «Ashburn (Virginia)» en dos partes: el nombre y lo que sobra si no hay sitio. */
export function partir(nombre: string): [string, string] {
  const [corto, resto] = nombre.split(/(?= \()/, 2)
  return [corto, resto ?? '']
}
/** Lo que mide el rótulo de un sitio, a ojo: preguntárselo al navegador en cada fotograma saldría caro. */
export function anchoDe({ nombre, rotulo }: Sitio, lienzo: number): number {
  const letras = (lienzo < ESTRECHO ? partir(nombre)[0] : nombre).length + (rotulo?.cifra === undefined ? 0 : 1 + String(rotulo.cifra).length)
  return 18 + letras * 7.4
}

/** De más a menos importante. */
export const porOrden = (sitios: readonly Sitio[]) => sitios.filter((s) => s.rotulo).toSorted((a, b) => a.rotulo!.orden - b.rotulo!.orden)

/**
 * A qué lado va cada uno. Los que no están en el resultado no caben. Con `hueco` se quedan dentro de él, cambiando de lado
 * si hace falta; sin él, ninguno cambia de lado.
 */
export function colocar(rotulos: readonly PorColocar[], hueco?: { ancho: number; margen: Margen }): Map<string, Lado> {
  const puestas: { x0: number; x1: number; y: number }[] = []
  const lados = new Map<string, Lado>()
  for (const r of rotulos) {
    const otro: Lado = r.lado === 'derecha' ? 'izquierda' : 'derecha'
    for (const lado of hueco ? [r.lado, otro] : [r.lado]) {
      const x0 = lado === 'derecha' ? r.x + SEPARACION : r.x - SEPARACION - r.ancho
      const x1 = x0 + r.ancho
      if (hueco && (x0 < hueco.margen.izquierda || x1 > hueco.ancho - hueco.margen.derecha)) continue
      if (puestas.some((p) => x0 < p.x1 && p.x0 < x1 && Math.abs(p.y - r.y) < ALTO)) continue
      puestas.push({ x0, x1, y: r.y })
      lados.set(r.id, lado)
      break
    }
  }
  return lados
}
