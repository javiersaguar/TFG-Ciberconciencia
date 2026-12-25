/** Lo que necesita la gráfica de alertas por minuto: la escala, las horas del eje y cuándo cae cada equipo. */
import { avancesReales } from '@/dominio/retrospectiva'
import { leerEstado, type Escenario } from '@/dominio/escenario'
import { tituloPaso } from '@/dominio/pasos'

/** Las marcas del eje, de cero al primer número redondo que cubre el máximo. Entre dos y cuatro tramos. */
export function escalones(maximo: number): number[] {
  if (maximo <= 0) return [0, 1]
  const decena = 10 ** Math.floor(Math.log10(maximo))
  const paso = [0.5, 1, 2, 2.5, 5].map((p) => p * decena).find((p) => Number.isInteger(p) && maximo / p <= 4) ?? 10 * decena
  return Array.from({ length: Math.ceil(maximo / paso) + 1 }, (_, i) => i * paso)
}

export interface Caida {
  equipo: string
  en: number
  /** `Entra en`, `Salta a`. */
  como: string
}

/** La primera vez que el atacante consigue cada equipo. */
export function caidas(e: Escenario): Caida[] {
  const vistos = new Set<string>()
  return avancesReales(e).flatMap(({ paso, en }) => {
    const estado = leerEstado(paso.concluye)
    if (estado.tipo !== 'equipo' || vistos.has(estado.equipo)) return []
    vistos.add(estado.equipo)
    const titulo = tituloPaso(paso)
    return [{ equipo: estado.equipo, en, como: titulo.slice(0, titulo.indexOf(estado.equipo)).trim() }]
  })
}
