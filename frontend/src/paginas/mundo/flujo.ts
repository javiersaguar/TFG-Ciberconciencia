/**
 * El flujo de alertas en un instante de su reloj. Es una función del tiempo: ir a cualquier momento es volver a
 * calcular, y nunca se acumulan alertas.
 *
 *   const ventana = alertasEnVentana(FLUJO_HELIOS, 62_100)
 *   titularFlujo(resumir(filtrar(ventana, 'critical', '')), 'critical')  // «7 alertas críticas en el último minuto»
 */
import type { PorNivel } from '@/dominio/actividad'
import { NIVELES, type NivelRegla } from '@/dominio/incidente'

import type { Flujo, Ruta, Ubicacion } from './ejemplo'
import { ladosDeRotulo, type Sitio, type VistaMundo } from './vista'

/** De qué se habla: el último minuto. */
export const VENTANA_MS = 60_000
/** Lo que tarda una alerta en ir de su origen a su destino. */
export const VUELO_MS = 3600
/** Lo que se ve su traza, contando el vuelo. */
export const RASTRO_MS = 9000
/** Se empieza con un minuto ya hecho: si no, el mundo saldría vacío. */
export const INICIO_MS = 62_100

export interface Alerta extends Omit<Ruta, 'origen' | 'destino'> {
  /** Cuándo sale, en el reloj del flujo. */
  sale: number
  desde: Ubicacion
  hasta: Ubicacion
}

export type FiltroNivel = NivelRegla | 'todos'

/** Las del último minuto, de la más nueva a la más antigua. */
export function alertasEnVentana({ cada, ubicaciones, rutas }: Flujo, tiempo: number): Alerta[] {
  if (!Number.isFinite(tiempo) || tiempo < 0 || cada <= 0 || rutas.length === 0) return []
  const lugares = new Map(ubicaciones.map((u) => [u.id, u]))
  const ultima = Math.floor(tiempo / cada)
  const primera = Math.max(0, Math.floor((tiempo - VENTANA_MS) / cada) + 1)
  const alertas: Alerta[] = []
  for (let i = ultima; i >= primera; i--) {
    // De siete en siete se pasa por todas las rutas antes de repetir, y dos seguidas no se parecen.
    const { origen, destino, ...ruta } = rutas[(i * 7) % rutas.length]
    const [desde, hasta] = [lugares.get(origen), lugares.get(destino)]
    if (desde && hasta) alertas.push({ ...ruta, id: `alerta-${i}`, sale: i * cada, desde, hasta })
  }
  return alertas
}

/** El último momento en el que cambió algo: salió una alerta o llegó a su destino. */
export function ultimoCambio(cada: number, tiempo: number): number {
  const salida = Math.floor(tiempo / cada) * cada
  const llegada = tiempo < VUELO_MS ? 0 : Math.floor((tiempo - VUELO_MS) / cada) * cada + VUELO_MS
  return Math.max(salida, llegada)
}

export function filtrar(alertas: readonly Alerta[], nivel: FiltroNivel, pais: string): Alerta[] {
  return alertas.filter((a) => (nivel === 'todos' || a.nivel === nivel) && (!pais || a.desde.codigoPais === pais || a.hasta.codigoPais === pais))
}

export interface Resumen {
  total: number
  /** De gravedad alta o crítica. */
  graves: number
  origenes: number
  destinos: number
}

export function resumir(alertas: readonly Alerta[]): Resumen {
  return {
    total: alertas.length,
    graves: alertas.filter((a) => a.nivel === 'critical' || a.nivel === 'high').length,
    origenes: new Set(alertas.map((a) => a.desde.codigoPais)).size,
    destinos: new Set(alertas.map((a) => a.hasta.codigoPais)).size,
  }
}

const ADJETIVO: Record<NivelRegla, [string, string]> = {
  critical: ['crítica', 'críticas'],
  high: ['alta', 'altas'],
  medium: ['media', 'medias'],
  low: ['baja', 'bajas'],
  informational: ['informativa', 'informativas'],
}

/** Cuántas, en una frase. */
export function titularFlujo({ total }: Resumen, nivel: FiltroNivel): string {
  const varias = total > 1
  const cual = nivel === 'todos' ? '' : ` ${ADJETIVO[nivel][varias ? 1 : 0]}`
  return `${total === 0 ? 'Ninguna' : total} ${varias ? 'alertas' : 'alerta'}${cual} en el último minuto`
}

/** Lo graves que son y entre cuántos países, en otra. */
export function detalleFlujo({ total, graves, origenes, destinos }: Resumen, nivel: FiltroNivel): string {
  if (total === 0) return 'Nada coincide con los filtros.'
  const paises = (n: number) => `${n} ${n === 1 ? 'país' : 'países'}`
  const camino = `Salen de ${paises(origenes)} y llegan a ${origenes > 1 && destinos > 1 ? destinos : paises(destinos)}.`
  if (nivel !== 'todos') return camino
  const cuantas = graves === 0 ? 'Ninguna es alta ni crítica.' : graves === total ? 'Todas son altas o críticas.' : `${graves} ${graves === 1 ? 'es alta o crítica' : 'son altas o críticas'}.`
  return `${cuantas} ${camino}`
}

/** Los países que salen en el flujo, por orden alfabético. */
export function paisesDe({ ubicaciones }: Flujo): (readonly [codigo: string, nombre: string])[] {
  return [...new Map(ubicaciones.map((u) => [u.codigoPais, u.pais]))].sort((a, b) => a[1].localeCompare(b[1], 'es'))
}

/** La URL solo elige entre lo que hay. */
export function leerNivel(valor: string | null): FiltroNivel {
  return NIVELES.includes(valor as NivelRegla) ? (valor as NivelRegla) : 'todos'
}
export function leerPais(flujo: Flujo, valor: string | null): string {
  return flujo.ubicaciones.some((u) => u.codigoPais === valor) ? valor! : ''
}

/** Cuántos destinos llevan su nombre escrito cuando no se ha elegido ninguna alerta. */
const CON_NOMBRE = 3

/** Lo que se dibuja: las trazas de los últimos segundos y, en cada ciudad, una columna con las que le han llegado. */
export function vistaFlujo({ ubicaciones }: Flujo, alertas: readonly Alerta[], tiempo: number, elegida?: Alerta, pais = ''): VistaMundo {
  const llegadas = new Map<string, Partial<PorNivel>>()
  for (const a of alertas) {
    if (a.sale + VUELO_MS > tiempo) continue
    const suyas = llegadas.get(a.hasta.id) ?? {}
    suyas[a.nivel] = (suyas[a.nivel] ?? 0) + 1
    llegadas.set(a.hasta.id, suyas)
  }
  const cuantas = (id: string) => Object.values(llegadas.get(id) ?? {}).reduce((s, n) => s + n, 0)
  const conMas = ubicaciones
    .filter((u) => cuantas(u.id) > 0)
    .toSorted((a, b) => cuantas(b.id) - cuantas(a.id) || a.id.localeCompare(b.id))
    .slice(0, CON_NOMBRE)
  const nombradas = elegida ? [...new Set([elegida.desde, elegida.hasta])] : conMas
  const lados = ladosDeRotulo(nombradas, elegida ? [[elegida.hasta], [elegida.desde]] : [])
  const sitios = new Map(
    ubicaciones.map((u): [string, Sitio] => {
      const i = nombradas.findIndex((n) => n.id === u.id)
      return [
        u.id,
        {
          id: u.id,
          nombre: u.ciudad,
          codigoPais: u.codigoPais,
          lat: u.lat,
          lon: u.lon,
          clase: 'ciudad',
          llegadas: llegadas.get(u.id),
          rotulo: i < 0 ? undefined : { lado: lados[i], orden: i, cifra: elegida ? undefined : cuantas(u.id) },
        },
      ]
    }),
  )
  const vivas = alertas.filter((a) => tiempo - a.sale < RASTRO_MS && a.id !== elegida?.id)
  const trazar = (a: Alerta, fija = false) => ({ id: a.id, desde: sitios.get(a.desde.id)!, hasta: sitios.get(a.hasta.id)!, tono: a.nivel, nombre: a.titulo, sale: fija ? undefined : a.sale, ultima: fija })
  return {
    nombre: 'El flujo de alertas',
    sitios: [...sitios.values()],
    trazas: [...vivas.map((a) => trazar(a)), ...(elegida ? [trazar(elegida, true)] : [])],
    iluminados: elegida ? [elegida.desde.codigoPais, elegida.hasta.codigoPais] : pais ? [pais] : [],
    pais: pais || undefined,
    maximo: Math.max(6, ...ubicaciones.map((u) => cuantas(u.id))),
  }
}
