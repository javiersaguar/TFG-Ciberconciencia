/**
 * Qué se consigue con unas medidas y cuáles conviene tomar.
 *
 *   const r = evaluar(escenario, punto, medidas)      // qué le queda al alcance y qué se corta
 *   const plan = recomendar(escenario, punto)         // lo mínimo que lo frena y, si es distinto, quitárselo todo
 *
 * El portal deja probar cualquier medida, pero solo RECOMIENDA contener lo que ya está afectado: aislar equipos que el
 * atacante controla y restablecer cuentas que tiene o puede copiar. No propone apagar un servidor sano ni confiarlo
 * todo a corregir una vulnerabilidad, que lleva tiempo y aquí es un dato declarado, no observado.
 *
 * No hay costes inventados: el impacto son los equipos que hablaban con el aislado y las personas que tienen que
 * cambiar la contraseña.
 */
import { credenciales, DOMINIO, ejecuta, esControlador, leerEstado, type Activo, type Escenario } from './escenario'
import { alcanzar, mismaMedida, type Alcance, type Medida, type Punto } from './razonador'

export interface Resultado {
  medidas: Medida[]
  alcance: Alcance
  /** Equipos que aún no tiene y a los que puede llegar; los que no se vigilan, al final. */
  equipos: string[]
  /** Activos que aún no tiene y a los que puede llegar. */
  activos: Activo[]
  /** Puede llegar a controlar el dominio entero. */
  dominio: boolean
  /** Cualquier avance, también ganar permisos en un equipo que ya tiene. */
  avances: string[]
  impacto: Impacto
}

export interface Impacto {
  /** Equipos propios que hablaban con alguno de los aislados. */
  incomunicados: string[]
  /** Personas que tienen que cambiar la contraseña. */
  cuentas: string[]
  /** Aísla el controlador de dominio: nadie podrá iniciar sesión con su cuenta mientras dure. */
  sinInicioDeSesion: boolean
}

const tiene = (estados: { has: (e: string) => boolean }, a: Activo) => estados.has(ejecuta(a.equipo, a.privilegio))

export function impactoDe(e: Escenario, punto: Punto, medidas: readonly Medida[]): Impacto {
  const aislados = new Set(medidas.filter((m) => m.tipo === 'aislar').map((m) => m.valor))
  const propios = new Set(e.equipos.filter((x) => x.interno).map((x) => x.nombre))
  const incomunicados = new Set<string>()
  for (const c of e.conexiones) {
    if (c.desde > punto.momento || !propios.has(c.origen) || !propios.has(c.destino)) continue
    if (aislados.has(c.origen) && !aislados.has(c.destino)) incomunicados.add(c.destino)
    if (aislados.has(c.destino) && !aislados.has(c.origen)) incomunicados.add(c.origen)
  }
  return {
    incomunicados: [...incomunicados].sort(),
    cuentas: medidas.filter((m) => m.tipo === 'cuenta').map((m) => m.valor),
    sinInicioDeSesion: [...aislados].some((h) => esControlador(e, h)),
  }
}

export function evaluar(e: Escenario, punto: Punto, medidas: readonly Medida[] = []): Resultado {
  const alcance = alcanzar(e, punto, medidas)
  const avances = [...alcance.keys()].filter((estado) => !punto.establecido.has(estado))
  const nuevos = new Set<string>()
  for (const estado of avances) {
    const s = leerEstado(estado)
    if (s.tipo === 'equipo' && !punto.establecido.has(ejecuta(s.equipo, 'user'))) nuevos.add(s.equipo)
  }
  const equipos = e.equipos.filter((x) => nuevos.has(x.nombre)).sort((a, b) => Number(b.vigilado) - Number(a.vigilado) || a.nombre.localeCompare(b.nombre))
  return {
    medidas: [...medidas],
    alcance,
    equipos: equipos.map((x) => x.nombre),
    activos: e.activos.filter((a) => tiene(alcance, a) && !tiene(punto.establecido, a)).sort((a, b) => b.criticidad - a.criticidad),
    dominio: alcance.has(DOMINIO) && !punto.establecido.has(DOMINIO),
    avances,
    impacto: impactoDe(e, punto, medidas),
  }
}

/** Lo que queda al alcance, de más a menos grave; después, cuántas medidas son y qué cortan. Menor es mejor. */
function coste(r: Resultado): number[] {
  return [
    r.activos.reduce((s, a) => s + a.criticidad, 0),
    r.equipos.length,
    r.avances.length,
    r.medidas.length,
    r.impacto.sinInicioDeSesion ? 1 : 0,
    r.impacto.incomunicados.length + r.impacto.cuentas.length,
  ]
}

function compararListas(a: readonly number[], b: readonly number[]): number {
  const i = a.findIndex((x, k) => x !== b[k])
  return i < 0 ? 0 : a[i] - b[i]
}
const comparar = (a: Resultado, b: Resultado) => compararListas(coste(a), coste(b))

/** Lo que tiene sentido contener: los equipos que controla y las cuentas que tiene o puede copiar. */
export function medidasDeContencion(e: Escenario, punto: Punto, actual: Resultado): Medida[] {
  const equipos = e.equipos.filter((x) => x.interno && punto.establecido.has(ejecuta(x.nombre, 'user')))
  const cuentas = e.cuentas.filter((c) => actual.alcance.has(credenciales(c.nombre)))
  return [...equipos.map((x): Medida => ({ tipo: 'aislar', valor: x.nombre })), ...cuentas.map((c): Medida => ({ tipo: 'cuenta', valor: c.nombre }))]
}

function* combinaciones<T>(lista: readonly T[], maximo: number): Generator<T[]> {
  for (let i = 0; i < lista.length; i++) {
    yield [lista[i]]
    if (maximo > 1) for (const resto of combinaciones(lista.slice(i + 1), maximo - 1)) yield [lista[i], ...resto]
  }
}

/** Con diez candidatas o menos se prueban todas las combinaciones; con más, hasta tres medidas a la vez. */
const POCAS = 10

function* planes(e: Escenario, punto: Punto, actual: Resultado): Generator<Resultado> {
  const candidatas = medidasDeContencion(e, punto, actual)
  for (const medidas of combinaciones(candidatas, candidatas.length <= POCAS ? candidatas.length : 3)) yield evaluar(e, punto, medidas)
}

export interface Recomendacion {
  /** Sin hacer nada. */
  actual: Resultado
  /** El conjunto más pequeño que más lo frena, según las rutas conocidas. Sin medidas si no hay nada que frenar. */
  minimo: Resultado
  /** Quitarle todo lo que tiene: no depende de conocer todas las rutas. Solo si no coincide con el mínimo. */
  completo?: Resultado
}

export function recomendar(e: Escenario, punto: Punto): Recomendacion {
  const actual = evaluar(e, punto)
  if (punto.conocidos.length === 0) return { actual, minimo: actual }
  let minimo = actual
  for (const r of planes(e, punto, actual)) if (comparar(r, minimo) < 0) minimo = r
  const todo = medidasDeContencion(e, punto, actual).filter((m) => m.tipo === 'aislar' || punto.establecido.has(credenciales(m.valor)))
  return { actual, minimo, completo: todo.length === 0 || mismoPlan(todo, minimo.medidas) ? undefined : evaluar(e, punto, todo) }
}

/** Lo menos que hay que hacer para que no llegue a un equipo; `undefined` si conteniendo lo afectado no basta. */
export function proteger(e: Escenario, punto: Punto, equipo: string): Resultado | undefined {
  const molestia = (r: Resultado) => [r.medidas.length, r.impacto.sinInicioDeSesion ? 1 : 0, r.impacto.incomunicados.length + r.impacto.cuentas.length]
  let mejor: Resultado | undefined
  for (const r of planes(e, punto, evaluar(e, punto))) {
    if (r.alcance.has(ejecuta(equipo, 'user'))) continue
    if (!mejor || compararListas(molestia(r), molestia(mejor)) < 0) mejor = r
  }
  return mejor
}

export const mismoPlan = (a: readonly Medida[], b: readonly Medida[]) => a.length === b.length && a.every((m) => b.some((x) => mismaMedida(m, x)))
