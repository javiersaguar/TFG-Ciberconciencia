/** Qué captura se lista. Va en `?caso=`, como en el resto del portal, y aquí también puede ser cualquier otra captura. */
import type { Captura } from '@/dominio/captura'
import type { FilaAlertas } from '@/dominio/alerta'
import type { OpcionCaso } from '@/componentes/shell/SelectorCaso'
import { CASOS, type IdCaso } from '@/estado/caso'

export const TODAS = 'todas'
const DIAS: readonly IdCaso[] = ['dia2', 'dia1']

/**
 * Lo elegido y el identificador de su captura (`undefined`, todas). Admite los enlaces de antes (`?captura=`). Una que
 * no exista da una lista vacía, y la página lo dice.
 */
export function leerCaptura(params: URLSearchParams): { valor: string; captura: string | undefined } {
  const pedida = params.get('caso') ?? params.get('captura') ?? 'dia2'
  if (pedida === TODAS) return { valor: TODAS, captura: undefined }
  const dia = DIAS.find((d) => d === pedida || CASOS[d].captura === pedida)
  if (dia) return { valor: dia, captura: CASOS[dia].captura }
  // Helios no tiene alertas propias: se enseña el ataque de siempre.
  if (pedida === 'helios' || !/^[\w.-]{1,120}$/.test(pedida)) return { valor: 'dia2', captura: CASOS.dia2.captura }
  return { valor: pedida, captura: pedida }
}

const cuantas = (c: Captura) => `${c.filas} ${c.filas === 1 ? 'fila' : 'filas'}, ${c.alertas} ${c.alertas === 1 ? 'alerta' : 'alertas'}`

/** Primero los dos días de APT29; después, el resto por número de filas. */
export function opcionesDeCaptura(capturas: readonly Captura[]): OpcionCaso<string>[] {
  const detalle = (id: string | undefined) => {
    const c = capturas.find((x) => x.id === id)
    return c && cuantas(c)
  }
  const dias = DIAS.map((d) => ({ id: d, titulo: CASOS[d].titulo, detalle: detalle(CASOS[d].captura) }))
  const suyas = new Set(DIAS.map((d) => CASOS[d].captura))
  return [
    ...dias,
    { id: TODAS, titulo: 'Todas las capturas', detalle: capturas.length ? `${capturas.length} capturas` : undefined },
    ...capturas.filter((c) => !suyas.has(c.id)).map((c) => ({ id: c.id, titulo: c.nombre, detalle: cuantas(c), grupo: 'Otras capturas' })),
  ]
}

/** Las primeras son del mismo equipo y entre la primera y la última no hay ni una regla de diferencia. */
export function casiEmpatan(filas: readonly FilaAlertas[]): boolean {
  const primeras = filas.slice(0, 10)
  const [a, b] = [primeras[0], primeras.at(-1)]
  return primeras.length > 1 && primeras.every((f) => f.captura === a.captura && f.equipo === a.equipo) && a.variedad - b!.variedad < 1
}
