/**
 * Qué ataque se mira. Es una sola elección para todo el portal y va en la URL (`?caso=dia1`): se conserva al pasar de
 * una página a otra, un enlace enseña lo mismo a otra persona y los botones del navegador funcionan.
 *
 * Cada página dice qué casos admite. Si la URL trae otro, enseña el primero de los suyos, sin borrar la elección.
 */
export type IdCaso = 'dia2' | 'dia1' | 'helios'

export interface Caso {
  id: IdCaso
  titulo: string
  detalle: string
  /** La organización inventada con la que se ensaya; las demás son capturas reales de un laboratorio público. */
  simulado?: boolean
  /** El identificador del escenario en la API. */
  escenario?: string
  /** La captura de la que sale. */
  captura?: string
}

export const CASOS: Record<IdCaso, Caso> = {
  dia2: { id: 'dia2', titulo: 'APT29, día 2', detalle: 'Un ataque de 38 minutos que llega al controlador de dominio', escenario: 'apt29-day2', captura: 'SDWIN-200502035409' },
  dia1: { id: 'dia1', titulo: 'APT29, día 1', detalle: 'El robo de credenciales y el salto de SCRANTON a NASHUA', escenario: 'apt29-day1', captura: 'SDWIN-200501225525' },
  helios: { id: 'helios', titulo: 'Helios', detalle: 'Simulación con una organización inventada', simulado: true },
}

/** El caso de una captura, si es una de las dos con mapa de la red. */
export const casoDeCaptura = (captura: string): IdCaso | undefined => Object.values(CASOS).find((c) => c.captura === captura)?.id

/** Los nombres que tenían los casos en enlaces guardados de antes (`/conciencia?org=dmevals`). */
const ANTERIORES: Record<string, IdCaso> = { dmevals: 'dia1', helios: 'helios' }

/** El valor de la URL si la página lo admite; si no, el primero de los suyos. */
export function leerCaso<T extends string>(p: URLSearchParams, admitidos: readonly T[]): T {
  const pedido = p.get('caso') ?? ANTERIORES[p.get('org') ?? '']
  return admitidos.find((x) => x === pedido) ?? admitidos[0]
}

export type Extra = Record<string, string | undefined>

/** Las páginas que entienden el momento (`?t=`): al ir de una a otra se conserva. */
const CON_MOMENTO = ['/conciencia', '/cronologia', '/ataque', '/grafo', '/inteligencia']

/** Un enlace a otra página sin perder el caso elegido. */
export function enlaceA(ruta: string, actual: URLSearchParams, extra: Extra = {}): string {
  const [camino, suya = ''] = ruta.split('?')
  const p = new URLSearchParams(suya)
  const caso = actual.get('caso')
  if (caso && !p.has('caso')) p.set('caso', caso)
  const t = actual.get('t')
  if (t && CON_MOMENTO.includes(camino) && !p.has('t')) p.set('t', t)
  for (const [clave, valor] of Object.entries(extra)) {
    if (valor === undefined) p.delete(clave)
    else p.set(clave, valor)
  }
  // Los dos puntos y las comas se leen mejor sin codificar, y en una consulta son válidos.
  const consulta = p.toString().replace(/%3A/g, ':').replace(/%2C/g, ',')
  return consulta ? `${camino}?${consulta}` : camino
}
