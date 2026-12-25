/**
 * En qué momento del ataque se está y qué medidas se prueban, tal como van en la URL. Así un enlace enseña lo mismo a
 * otra persona.
 *
 *   ?t=08:05:52.419        el momento; sin él, el último
 *   ?medidas=aislar:UTICA  lo que se prueba en la red
 *   ?tomados=NASHUA        los equipos que se supone que también ha tomado
 *
 * Lo que venga de la URL se comprueba contra los valores que existen: lo que no exista se ignora.
 */
import type { Escenario } from '@/dominio/escenario'
import { medidasPosibles, mismaMedida, type Medida } from '@/dominio/razonador'
import { hora } from '@/dominio/texto'

const DIA_MS = 86_400_000

/** El momento de la URL, dentro de la captura. Sin él, o si no se entiende, el último. */
export function leerMomento(valor: string | null, e: Pick<Escenario, 'inicio' | 'fin'>): number {
  const m = /^(\d{2}):(\d{2}):(\d{2})(?:\.(\d{3}))?$/.exec(valor ?? '')
  if (!m) return e.fin
  const [h, min, s, ms] = m.slice(1).map((x) => Number(x ?? 0))
  const t = Math.floor(e.inicio / DIA_MS) * DIA_MS + ((h * 60 + min) * 60 + s) * 1000 + ms
  return Math.min(Math.max(t, e.inicio), e.fin)
}

export const escribirMomento = (t: number, e: Pick<Escenario, 'fin'>): string | undefined =>
  t >= e.fin ? undefined : `${hora(t)}${t % 1000 ? `.${String(Math.round(t % 1000)).padStart(3, '0')}` : ''}`

/** «Ninguna» también se escribe: sin nada en la URL, la red empieza con el plan recomendado. */
export const escribirMedidas = (medidas: readonly Medida[]): string => (medidas.length ? medidas.map((m) => `${m.tipo}:${m.valor}`).join(',') : 'ninguna')

export function leerMedidas(valor: string | null, e: Escenario): Medida[] {
  const pedidas = (valor ?? '').split(',')
  return medidasPosibles(e).filter((m) => pedidas.includes(`${m.tipo}:${m.valor}`))
}

export function leerTomados(valor: string | null, e: Escenario): string[] {
  const pedidos = (valor ?? '').split(',')
  return e.equipos.filter((x) => x.interno && pedidos.includes(x.nombre)).map((x) => x.nombre)
}

export const alternarMedida = (medidas: readonly Medida[], m: Medida): Medida[] =>
  medidas.some((x) => mismaMedida(x, m)) ? medidas.filter((x) => !mismaMedida(x, m)) : [...medidas, m]
