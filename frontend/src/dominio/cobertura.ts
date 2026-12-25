/**
 * Qué técnicas de ATT&CK puede ver el sistema y cuáles no.
 *
 *   const tacticas = matriz(catalogo, cobertura)      // una columna por táctica, con sus técnicas
 *   const { vista, con_regla, sin_regla } = contarTecnicas(tacticas)
 *   coberturaDeAtaque(cobertura, actividad.alertas)   // lo mismo, solo con lo que saltó en un ataque
 *
 * «Con regla» es una capacidad, no una garantía: hay alguna regla Sigma cargada que lleva esa técnica. «Vista» es que
 * alguna ha saltado en las capturas.
 */
import type { AlertaSuelta } from './actividad'

export type EstadoTecnica = 'vista' | 'con_regla' | 'sin_regla'

export const NOMBRE_ESTADO: Record<EstadoTecnica, string> = { vista: 'Vista en las capturas', con_regla: 'Con regla, sin ver', sin_regla: 'Sin ninguna regla' }

export interface CoberturaTecnica {
  id: string
  reglas: number
  reglasVistas: number
  alertas: number
  capturas: number
}

export interface Cobertura {
  /** Reglas cargadas y cuántas han saltado alguna vez. */
  reglas: number
  reglasVistas: number
  /** Capturas con las que se ha probado. */
  capturas: number
  tecnicas: CoberturaTecnica[]
  /** Cada técnica junto con sus subtécnicas. Una alerta que lleva varias cuenta una vez: no es la suma. */
  familias: CoberturaTecnica[]
}

export interface Catalogo {
  version: string
  tacticas: { id: string; nombre: string; clave: string }[]
  tecnicas: Record<string, { nombre: string; tacticas: string[]; padre: string | null }>
}

export interface Subtecnica extends CoberturaTecnica {
  nombre: string
  estado: EstadoTecnica
}

/** Las cifras son de la familia entera; las de cada subtécnica, en `variantes`. */
export interface Tecnica extends Subtecnica {
  /** Las que llevan la técnica sin concretar cuál de sus variantes. */
  propias: CoberturaTecnica | undefined
  /** Todas sus subtécnicas (`T1003.001`), primero las que se han visto. */
  variantes: Subtecnica[]
}

export interface Tactica {
  clave: string
  nombre: string
  tecnicas: Tecnica[]
}

/** Lo que un atacante hace antes de entrar: reconocer a la víctima y montar su infraestructura. */
const ANTES_DE_ENTRAR = ['reconnaissance', 'resource-development']

/** ¿Ocurre solo fuera de la red? Desde dentro no se ve, y que no haya reglas no es un hueco (ATT&CK, mitigación M1056). */
export const ocurreFuera = (tacticas: readonly string[]) => tacticas.every((t) => ANTES_DE_ENTRAR.includes(t))

const NADA = { reglas: 0, reglasVistas: 0, alertas: 0, capturas: 0 }
const estadoDe = (c: Omit<CoberturaTecnica, 'id'>): EstadoTecnica => (c.alertas > 0 ? 'vista' : c.reglas > 0 ? 'con_regla' : 'sin_regla')
const ORDEN: Record<EstadoTecnica, number> = { vista: 0, con_regla: 1, sin_regla: 2 }

/** Una técnica se ve si se ve alguna de sus variantes. */
export function matriz(catalogo: Catalogo, cobertura: Cobertura): Tactica[] {
  const datos = new Map(cobertura.tecnicas.map((t) => [t.id, t]))
  const deFamilia = new Map(cobertura.familias.map((t) => [t.id, t]))
  const variantes = new Map<string, Subtecnica[]>()
  for (const [id, { nombre, padre }] of Object.entries(catalogo.tecnicas)) {
    if (!padre) continue
    const dato = datos.get(id) ?? { id, ...NADA }
    variantes.set(padre, [...(variantes.get(padre) ?? []), { ...dato, nombre, estado: estadoDe(dato) }])
  }
  const familias = Object.entries(catalogo.tecnicas)
    .filter(([, t]) => t.padre === null)
    .map(([id, { nombre, tacticas }]) => {
      const dato = deFamilia.get(id) ?? { id, ...NADA }
      const suyas = (variantes.get(id) ?? []).sort((a, b) => ORDEN[a.estado] - ORDEN[b.estado] || a.id.localeCompare(b.id))
      return { tacticas, tecnica: { ...dato, nombre, estado: estadoDe(dato), propias: datos.get(id), variantes: suyas } }
    })
  return catalogo.tacticas.map(({ clave, nombre }) => ({
    clave,
    nombre,
    tecnicas: familias
      .filter((f) => f.tacticas.includes(clave))
      .map((f) => f.tecnica)
      .sort((a, b) => ORDEN[a.estado] - ORDEN[b.estado] || a.nombre.localeCompare(b.nombre)),
  }))
}

const familiaDe = (tecnica: string) => tecnica.slice(0, 5)

/** Cuántas alertas y reglas distintas hay de cada técnica en un ataque. Las reglas que la buscan no cambian. */
export function coberturaDeAtaque(cobertura: Cobertura, alertas: readonly AlertaSuelta[]): Cobertura {
  const contar = (agrupar: (tecnicas: readonly string[]) => Iterable<string>) => {
    const cuenta = new Map<string, { alertas: number; reglas: Set<string> }>()
    for (const a of alertas) {
      for (const id of agrupar(a.tecnicas)) {
        const c = cuenta.get(id) ?? { alertas: 0, reglas: new Set<string>() }
        c.alertas++
        c.reglas.add(a.regla)
        cuenta.set(id, c)
      }
    }
    return (t: CoberturaTecnica): CoberturaTecnica => {
      const c = cuenta.get(t.id)
      return { ...t, alertas: c?.alertas ?? 0, reglasVistas: c?.reglas.size ?? 0, capturas: c ? 1 : 0 }
    }
  }
  return {
    ...cobertura,
    reglasVistas: new Set(alertas.map((a) => a.regla)).size,
    capturas: 1,
    tecnicas: cobertura.tecnicas.map(contar((x) => x)),
    familias: cobertura.familias.map(contar((x) => new Set(x.map(familiaDe)))),
  }
}

/** Cuántas técnicas distintas hay en cada estado: una técnica puede estar en varias tácticas y se cuenta una vez. */
export function contarTecnicas(tacticas: readonly Tactica[]): Record<EstadoTecnica, number> {
  const distintas = new Map(tacticas.flatMap((t) => t.tecnicas).map((t) => [t.id, t.estado]))
  const cuenta = { vista: 0, con_regla: 0, sin_regla: 0 }
  for (const estado of distintas.values()) cuenta[estado]++
  return cuenta
}

/** El nombre de una táctica en español. ATT&CK no publica traducción oficial, así que el original va en el detalle. */
export const TACTICA_ES: Record<string, string> = {
  reconnaissance: 'Reconocimiento',
  'resource-development': 'Preparación de recursos',
  'initial-access': 'Acceso inicial',
  execution: 'Ejecución',
  persistence: 'Permanencia',
  'privilege-escalation': 'Más permisos',
  stealth: 'Ocultación',
  'defense-impairment': 'Ataque a las defensas',
  'credential-access': 'Robo de credenciales',
  discovery: 'Exploración',
  'lateral-movement': 'Movimiento lateral',
  collection: 'Recogida de datos',
  'command-and-control': 'Control remoto',
  exfiltration: 'Salida de datos',
  impact: 'Daño',
}
