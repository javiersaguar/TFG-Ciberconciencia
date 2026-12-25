/** Los instantes que importan en la línea de tiempo y cómo se avanza por ella. Lógica pura. */
import { momentosClave, type Escenario } from '@/dominio/escenario'
import { tituloIncidente } from '@/dominio/patrones'

type Tramo = Pick<Escenario, 'inicio' | 'fin'>

/** Cuándo se conoce un incidente. Los que no caben por separado van juntos. */
export interface Marca {
  /** El último de los que agrupa: al ir a él se ven todos. */
  en: number
  /** Posición, de 0 a 1. */
  donde: number
  titulos: string[]
}

/** Separación mínima entre dos marcas, como parte del ancho. */
const JUNTAS = 0.035

export const posicion = ({ inicio, fin }: Tramo, t: number) => Math.min(1, Math.max(0, (t - inicio) / (fin - inicio)))

export function marcas(e: Escenario): Marca[] {
  const lista: Marca[] = []
  for (const i of e.incidentes.toSorted((a, b) => a.hasta - b.hasta)) {
    const ultima = lista.at(-1)
    const donde = posicion(e, i.hasta)
    const titulo = tituloIncidente({ patron: i.patron, equipos: i.equipos.map((x) => x.nombre) })
    if (ultima && donde - ultima.donde < JUNTAS) {
      ultima.titulos.push(titulo)
      ultima.en = i.hasta
    } else lista.push({ en: i.hasta, donde, titulos: [titulo] })
  }
  return lista
}

/** Dos cambios con menos tiempo entre ellos se ven como uno. */
const PEGADOS_MS = 3000

/** Los instantes en los que cambia lo que se sabe: por ellos se avanza con las flechas. */
export function cambios(e: Escenario): number[] {
  const claves = momentosClave(e)
  return claves.filter((t, i) => i === claves.length - 1 || claves[i + 1] - t >= PEGADOS_MS)
}

/* --- Reproducir ------------------------------------------------------------------------------------------------- */

export interface Marcha {
  momento: number
  /** Lo que queda de la parada en curso, en milisegundos de reloj. */
  quieto: number
}

export interface Ritmo {
  fin: number
  /** Milisegundos de ataque por cada milisegundo de reloj. */
  ritmo: number
  /** Momentos en los que se detiene para que dé tiempo a leer lo que ha cambiado. */
  paradas: readonly number[]
  espera: number
}

/** Dónde está la reproducción después de `ms` de reloj: gasta la parada, avanza y se detiene en la siguiente. */
export function avanzar({ momento, quieto }: Marcha, ms: number, { fin, ritmo, paradas, espera }: Ritmo): Marcha {
  if (ms <= quieto) return { momento, quieto: quieto - ms }
  const destino = Math.min(fin, momento + (ms - quieto) * ritmo)
  const parada = paradas.find((p) => p > momento && p <= destino)
  return parada === undefined ? { momento: destino, quieto: 0 } : { momento: parada, quieto: espera }
}
