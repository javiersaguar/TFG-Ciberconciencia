/** La cola de los detectores y lo que tarda cada alerta, minuto a minuto, para dibujarlas sobre la misma línea de tiempo. */
import type { Reproduccion } from '@/dominio/evaluacion'

/** Alertas que se cuentan como de un momento: las de medio minuto antes y después. */
const CERCA_S = 30

/** Dónde la cola es más larga. */
export const puntaDe = ({ cola }: Reproduccion): number => cola.reduce((mayor, [, n], i) => (n > cola[mayor][1] ? i : mayor), 0)

export interface Lectura {
  /** Milisegundos UTC. */
  momento: number
  enCola: number
  /** Las alertas de alrededor y lo que tardó la más lenta, en segundos. */
  alertas: number
  espera?: number
}

export function lecturaEn(r: Reproduccion, i: number): Lectura {
  const [segundo, enCola] = r.cola[i]
  const cerca = r.esperas.filter(([s]) => Math.abs(s - segundo) <= CERCA_S).map(([, espera]) => espera)
  return { momento: r.desde + segundo * 1000, enCola, alertas: cerca.length, espera: cerca.length ? Math.max(...cerca) : undefined }
}

/** Las marcas del eje, cada tantos minutos en punto. */
export function marcasDeHora(desde: number, segundos: number, cada: number): { segundo: number; momento: number }[] {
  const paso = cada * 60_000
  const marcas = []
  for (let m = Math.ceil(desde / paso) * paso; m <= desde + segundos * 1000; m += paso) marcas.push({ segundo: (m - desde) / 1000, momento: m })
  return marcas
}
