/**
 * Lo que dibujan el globo y el mapa: unos sitios y las trazas entre ellos. El flujo de alertas y un ataque se convierten
 * los dos en esto, así que se ven igual y se pasa de uno a otro sin volver a montar el mundo.
 */
import type { Coordenadas } from '@/componentes/tierra/esfera'
import type { PorNivel } from '@/dominio/actividad'
import { NOMBRE_NIVEL, type NivelRegla } from '@/dominio/incidente'
import { enumerar } from '@/dominio/texto'

export interface Sitio extends Coordenadas {
  id: string
  nombre: string
  /** ISO de tres letras. */
  codigoPais: string
  clase: 'sede' | 'ciudad' | 'atacante'
  /** Lleva su nombre escrito, a ser posible a este lado de su punto. Si no caben todos, primero los de `orden` más bajo. */
  rotulo?: { lado: Lado; orden: number; cifra?: number }
  /** Las alertas que le han llegado: la altura de su columna. */
  llegadas?: Partial<PorNivel>
}

export type TonoTraza = NivelRegla | 'ataque' | 'cortada'

export interface Traza {
  id: string
  desde: Sitio
  hasta: Sitio
  tono: TonoTraza
  /** Qué es, para quien no la ve. */
  nombre: string
  /** Cuándo sale, en el reloj del flujo: vuela, llega y se borra. Sin él, se queda. */
  sale?: number
  /** Lo último que ha pasado. */
  ultima?: boolean
}

export interface VistaMundo {
  nombre: string
  sitios: readonly Sitio[]
  trazas: readonly Traza[]
  /** Los países que se iluminan. */
  iluminados: readonly string[]
  /** El país por el que se filtra. */
  pais?: string
  /** Las alertas del sitio con más, para que las columnas se puedan comparar. */
  maximo: number
}

/** La traza en una frase. */
export function describirTraza({ nombre, desde, hasta, tono }: Traza): string {
  const como = tono === 'cortada' ? '. No llegó a pasar' : tono === 'ataque' ? '' : `. Gravedad ${NOMBRE_NIVEL[tono].toLowerCase()}`
  return `${nombre}, de ${desde.nombre} a ${hasta.nombre}${como}`
}

/** El dibujo entero, para quien no lo ve. */
export function describirMundo({ nombre, trazas }: VistaMundo): string {
  if (trazas.length === 0) return `${nombre}. Ahora mismo no hay ninguna traza`
  return `${nombre}, con ${trazas.length} ${trazas.length === 1 ? 'traza' : 'trazas'}: ${enumerar(trazas.map((t) => `de ${t.desde.nombre} a ${t.hasta.nombre}`))}`
}

export type Lado = 'derecha' | 'izquierda'

/** Cuántos grados hay que ir hacia el este, por el lado corto, de un sitio a otro. */
const alEste = (a: Coordenadas, b: Coordenadas) => ((b.lon - a.lon + 540) % 360) - 180

/**
 * A qué lado de su punto va cada rótulo: al contrario de por donde salen sus trazas, para no taparlas, y nunca dos al
 * mismo lado a menos de `cerca` grados. `otros` son los sitios con los que se une cada uno.
 */
export function ladosDeRotulo(sitios: readonly Coordenadas[], otros: readonly (readonly Coordenadas[])[] = [], cerca = 9): Lado[] {
  const lados: Lado[] = sitios.map((s, i) => (otros[i]?.length && otros[i].every((o) => alEste(s, o) > 0) ? 'izquierda' : 'derecha'))
  const puestos: { s: Coordenadas; lado: Lado }[] = []
  for (const { s, i } of sitios.map((s, i) => ({ s, i })).sort((a, b) => b.s.lon - a.s.lon)) {
    const choca = (lado: Lado) => puestos.some((p) => p.lado === lado && Math.abs(p.s.lon - s.lon) < cerca && Math.abs(p.s.lat - s.lat) < cerca)
    if (choca(lados[i])) lados[i] = lados[i] === 'derecha' ? 'izquierda' : 'derecha'
    puestos.push({ s, lado: lados[i] })
  }
  return lados
}
