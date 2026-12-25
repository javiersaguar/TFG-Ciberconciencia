/**
 * Lo que dibujan las dos vistas de la red, el plano y la maqueta 3D: los equipos por zonas, los cables y los saltos.
 *
 *   vistaReal({ escenario, situacion, momento, alertas, hito })   // un ataque real en un momento
 *   vistaSimulada(org, evaluacion, ruta, riesgo)                  // la simulación de Helios
 *
 * Las dos dan lo mismo, así que un ataque real y uno simulado se ven y se manejan igual. Función pura.
 */
import type { EstadoVisible } from '@/componentes/mapa/estados'
import { estadoDe } from '@/componentes/mapa/estados'
import type { AlertaSuelta, PorNivel } from '@/dominio/actividad'
import type { Escenario } from '@/dominio/escenario'
import { NIVELES } from '@/dominio/incidente'
import { tituloPaso } from '@/dominio/pasos'
import type { Hito } from '@/dominio/relato'
import type { Situacion } from '@/dominio/situacion'
import type { Organizacion, TipoActivo } from '@/paginas/conciencia/modelo'
import type { RutaProbable } from '@/paginas/conciencia/razonamiento'
import type { Evaluacion } from '@/paginas/conciencia/simulacion'

import { paradosPorMedida } from './simulada'

/** `desconocido`: está en la red pero no envía eventos; solo se sabe su dirección. */
export type TipoNodo = TipoActivo | 'desconocido'

export interface Nodo {
  id: string
  nombre: string
  tipo: TipoNodo
  zona: string
  estado: EstadoVisible
  /** Lo más valioso de la organización. */
  joya: boolean
  criticidad: number
  /** Aún no se sabe que existe: su sitio está guardado para que nada se mueva cuando aparezca. */
  oculto: boolean
  /** Las alertas de este equipo hasta ahora. */
  alertas?: PorNivel
}

/** `confirmado`: ya ha pasado. `posible`: puede ser lo siguiente. `cortado`: las medidas lo impiden. */
export type TipoSalto = 'confirmado' | 'posible' | 'cortado'

export interface Salto {
  id: string
  origen: string
  destino: string
  tipo: TipoSalto
  /** El último que ha dado. */
  ultimo: boolean
  textos: string[]
}

export interface Cable {
  id: string
  extremos: readonly [string, string]
  servicios: string[]
}

export interface Vista {
  id: string
  nombre: string
  zonas: { id: string; titulo: string }[]
  nodos: Nodo[]
  saltos: Salto[]
  cables: Cable[]
  /** Dónde está pasando lo último: a eso mira la cámara cuando sigue el ataque. */
  foco?: Foco
  /** Las alertas que acaba teniendo el equipo con más: la escala de sus columnas, que así no cambia con el tiempo. */
  maximoAlertas: number
}

export interface Foco {
  clave: string
  desde: string
  hasta: string
}

/* --- Un ataque real --------------------------------------------------------------------------------------------- */

const ZONAS_REALES = [
  { id: 'fuera', titulo: 'Internet' },
  { id: 'puestos', titulo: 'Puestos de trabajo' },
  { id: 'dominio', titulo: 'Controlador de dominio' },
]

const cero = (): PorNivel => ({ critical: 0, high: 0, medium: 0, low: 0, informational: 0 })
export const totalDe = (p: PorNivel | undefined) => (p ? NIVELES.reduce((s, n) => s + p[n], 0) : 0)

export function alertasPorEquipo(alertas: readonly AlertaSuelta[], momento: number): Map<string, PorNivel> {
  const cuenta = new Map<string, PorNivel>()
  for (const a of alertas) {
    if (a.en > momento) continue
    const suya = cuenta.get(a.equipo) ?? cero()
    suya[a.nivel] += 1
    cuenta.set(a.equipo, suya)
  }
  return cuenta
}

const clavePareja = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`)

interface Real {
  escenario: Escenario
  situacion: Situacion
  momento: number
  alertas: readonly AlertaSuelta[]
  hito?: Hito
}

export function vistaReal({ escenario: e, situacion, momento, alertas, hito }: Real): Vista {
  const situados = new Map(situacion.equipos.map((x) => [x.equipo.nombre, x]))
  const cuentas = alertasPorEquipo(alertas, momento)
  const equipos = e.equipos.filter((x) => x.papel !== 'internet')
  const orden = (nombre: string) => {
    const x = equipos.find((y) => y.nombre === nombre)!
    return [x.atacante ? 0 : 1, x.vigilado || !x.interno ? 0 : 1, nombre] as const
  }
  const nodos = equipos
    .map(({ nombre, papel, interno, vigilado, atacante }): Nodo => {
      const situado = situados.get(nombre)
      const estado = situado ? estadoDe(situado) : atacante ? 'externo' : interno ? 'normal' : 'externo'
      const tipo: TipoNodo = !interno ? (estado === 'atacante' ? 'atacante' : 'web') : !vigilado ? 'desconocido' : papel === 'controlador' ? 'dc' : 'estacion'
      const activo = e.activos.filter((a) => a.equipo === nombre)
      return {
        id: nombre,
        nombre,
        tipo,
        zona: !interno ? 'fuera' : papel === 'controlador' ? 'dominio' : 'puestos',
        estado,
        joya: papel === 'controlador',
        criticidad: Math.ceil(Math.max(0, ...activo.map((a) => a.criticidad)) / 2),
        oculto: !situado,
        alertas: interno && vigilado ? (cuentas.get(nombre) ?? cero()) : undefined,
      }
    })
    .sort((a, b) => {
      const [x, y] = [orden(a.nombre), orden(b.nombre)]
      return x[0] - y[0] || x[1] - y[1] || x[2].localeCompare(y[2])
    })
  const existe = new Set(nodos.map((n) => n.id))

  const ultimo = hito?.origen ? `${hito.origen}>${hito.equipo}` : undefined
  const saltos = situacion.enlaces
    .filter((x) => existe.has(x.origen) && existe.has(x.destino))
    .map(({ origen, destino, tipo, paso }): Salto => {
      const pareja = `${origen}>${destino}`
      return { id: `${tipo} ${pareja}`, origen, destino, tipo, ultimo: tipo === 'confirmado' && pareja === ultimo, textos: [tituloPaso(paso)] }
    })

  const cables = new Map<string, Cable>()
  for (const c of e.conexiones) {
    if (c.desde > momento || !existe.has(c.origen) || !existe.has(c.destino)) continue
    const id = clavePareja(c.origen, c.destino)
    const cable = cables.get(id) ?? { id, extremos: [c.origen, c.destino] as const, servicios: [] }
    if (!cable.servicios.includes(c.servicio)) cable.servicios.push(c.servicio)
    cables.set(id, cable)
  }

  return {
    id: e.id,
    nombre: e.titulo,
    zonas: ZONAS_REALES.filter((z) => nodos.some((n) => n.zona === z.id)),
    nodos,
    saltos,
    cables: [...cables.values()],
    foco: hito && { clave: hito.id, desde: hito.origen ?? hito.equipo, hasta: hito.equipo },
    maximoAlertas: Math.max(0, ...[...alertasPorEquipo(alertas, Infinity).values()].map(totalDe)),
  }
}

/* --- La simulación ---------------------------------------------------------------------------------------------- */

function estadoSimulado(ev: Evaluacion, riesgo: ReadonlySet<string>, id: string, tipo: TipoActivo): EstadoVisible {
  if (tipo === 'atacante') return 'atacante'
  switch (ev.estado.get(id)) {
    case 'aislado':
      return ev.comprometidos.has(id) ? 'tomado-aislado' : 'aislado'
    case 'comprometido':
      return 'tomado'
    case 'protegido':
      return 'protegido'
    default:
      return riesgo.has(id) ? 'alcanzable' : 'normal'
  }
}

export function vistaSimulada(org: Organizacion, ev: Evaluacion, ruta: RutaProbable | null, riesgo: ReadonlySet<string>): Vista {
  const nodos = org.activos.toSorted((a, b) => a.y - b.y).map(
    (a): Nodo => ({
      id: a.id,
      nombre: a.nombre,
      tipo: a.tipo,
      zona: a.zona,
      estado: estadoSimulado(ev, riesgo, a.id, a.tipo),
      joya: Boolean(a.joya),
      criticidad: a.criticidad,
      oculto: false,
    }),
  )
  const fin = ev.ocurridos.at(-1)
  const parados = paradosPorMedida(ev)
  const saltos = new Map<string, Salto>()
  for (const { paso, ocurrido } of ev.pasos) {
    // Solo se ve dónde se cortó el ataque: lo que venía detrás ya no iba a pasar.
    if (paso.desde === paso.hasta || (!ocurrido && !parados.has(paso.id))) continue
    const pareja = `${paso.desde}>${paso.hasta}`
    const previo = saltos.get(pareja)
    const tipo: TipoSalto = ocurrido || previo?.tipo === 'confirmado' ? 'confirmado' : 'cortado'
    saltos.set(pareja, { id: `${tipo} ${pareja}`, origen: paso.desde, destino: paso.hasta, tipo, ultimo: Boolean(previo?.ultimo) || paso === fin, textos: [...(previo?.textos ?? []), paso.titulo] })
  }
  for (const [i, destino] of (ruta?.camino ?? []).entries()) {
    if (i === 0) continue
    const origen = ruta!.camino[i - 1]
    const pareja = `${origen}>${destino}`
    if (!saltos.has(pareja)) saltos.set(pareja, { id: `posible ${pareja}`, origen, destino, tipo: 'posible', ultimo: false, textos: ['Es lo siguiente en su ruta más corta'] })
  }
  return {
    id: org.id,
    nombre: org.nombre,
    zonas: org.zonas.toSorted((a, b) => a.columna - b.columna).map(({ id, titulo }) => ({ id, titulo })),
    nodos,
    saltos: [...saltos.values()],
    cables: org.enlaces.filter((x) => x.desde !== 'atacante').map((x) => ({ id: clavePareja(x.desde, x.hasta), extremos: [x.desde, x.hasta] as const, servicios: [x.servicio] })),
    foco: fin && { clave: fin.id, desde: fin.desde, hasta: fin.hasta },
    maximoAlertas: 0,
  }
}

/* --- En palabras ------------------------------------------------------------------------------------------------ */

const QUE: Record<TipoSalto, string> = { confirmado: 'ya ha pasado', posible: 'podría pasar', cortado: 'lo impiden las medidas' }

/** Cada salto en una frase, para quien no ve el dibujo. */
export const describirSalto = (v: Vista, s: Salto): string => {
  const nombre = (id: string) => v.nodos.find((n) => n.id === id)?.nombre ?? id
  return `De ${nombre(s.origen)} a ${nombre(s.destino)}: ${QUE[s.tipo]}`
}
