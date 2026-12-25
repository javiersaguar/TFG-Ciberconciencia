/**
 * Cómo está la red en un momento: qué tiene el atacante, qué le queda al alcance y cómo se cuenta en una frase.
 *
 *   const actual = evaluar(escenario, punto)                       // sin hacer nada
 *   const s = componer(escenario, punto, actual, conMedidas)       // lo que pinta el mapa
 *   const { titulo, detalle } = titular(escenario, punto, actual)  // «El atacante ha tomado UTICA»
 */
import { ejecuta, momentosClave, type Conexion, type Equipo, type Escenario, type Paso, type Privilegio } from './escenario'
import type { Resultado } from './plan'
import { situar, type Alcance, type Punto, type Supuestos } from './razonador'
import { enumerar } from './texto'

/**
 * `tomado`: un incidente demuestra que el atacante actúa en él. `alcanzable`: puede llegar con lo que tiene.
 * `protegido`: podría llegar, pero las medidas que se prueban lo impiden. `atacante` y `externo` están fuera de la red.
 */
export type EstadoEquipo = 'tomado' | 'alcanzable' | 'protegido' | 'normal' | 'atacante' | 'externo'

export interface EquipoSituado {
  equipo: Equipo
  estado: EstadoEquipo
  aislado: boolean
  /** Lo tiene solo porque se ha supuesto. */
  supuesto: boolean
  privilegio?: Privilegio
  /** Desde cuándo se sabe que lo tiene. */
  desde?: number
}

/** `confirmado`: lo demuestra un incidente. `posible`: el siguiente paso. `cortado`: era posible sin las medidas. */
export interface Enlace {
  origen: string
  destino: string
  tipo: 'confirmado' | 'posible' | 'cortado'
  paso: Paso
}

export interface Situacion {
  equipos: EquipoSituado[]
  enlaces: Enlace[]
}

/** El primer momento en que se sabe que el atacante tiene cada cosa. */
export function primeraVez(e: Escenario, momento: number, supuestos: Supuestos = {}): Map<string, number> {
  const veces = new Map<string, number>()
  for (const t of momentosClave(e)) {
    if (t > momento) break
    for (const estado of situar(e, t, { descartados: supuestos.descartados }).establecido) if (!veces.has(estado)) veces.set(estado, t)
  }
  return veces
}

/** El salto con el que llegaría a un equipo que aún no tiene, y desde dónde lo daría. */
function saltoA(alcance: Alcance, equipo: string): { origen: string; paso: Paso } | undefined {
  const directa = alcance.get(ejecuta(equipo, 'user'))
  const via = directa?.de ? alcance.get(directa.de) : (directa ?? alcance.get(ejecuta(equipo, 'admin')))
  const origen = via?.paso?.origen ?? via?.apoyo ?? via?.paso?.en
  return via?.paso && origen && origen !== equipo ? { origen, paso: via.paso } : undefined
}

const saltos = (r: Resultado) =>
  r.equipos.flatMap((destino) => {
    const s = saltoA(r.alcance, destino)
    return s ? [{ ...s, destino }] : []
  })

/** Los saltos que ya ha dado, según los incidentes: uno por pareja de equipos. */
function confirmados(punto: Punto): Enlace[] {
  const enlaces = new Map<string, Enlace>()
  const anotar = (origen: string, destino: string, paso: Paso) => {
    const clave = `${origen}>${destino}`
    if (!enlaces.has(clave)) enlaces.set(clave, { origen, destino, tipo: 'confirmado', paso })
  }
  for (const paso of punto.probados) {
    if (paso.origen && paso.destino) anotar(paso.origen, paso.destino, paso)
    for (const c of paso.confirmaciones) if (c.tipo === 'primer_contacto' && c.desde <= punto.momento && paso.en) anotar(c.ref, paso.en, paso)
  }
  return [...enlaces.values()]
}

/** `actual` es lo que pasa sin hacer nada; `resultado`, con las medidas que se prueban (o el mismo, si no hay ninguna). */
export function componer(e: Escenario, punto: Punto, actual: Resultado, resultado: Resultado = actual, supuestos: Supuestos = {}): Situacion {
  const desde = primeraVez(e, punto.momento, supuestos)
  const aislados = new Set(resultado.medidas.filter((m) => m.tipo === 'aislar').map((m) => m.valor))
  const conocidas = new Set(e.conexiones.filter((c) => c.desde <= punto.momento).flatMap((c) => [c.origen, c.destino]))

  const equipos = e.equipos.flatMap((equipo): EquipoSituado[] => {
    const { nombre } = equipo
    const base = { equipo, aislado: aislados.has(nombre), supuesto: false }
    if (!equipo.interno) {
      if (equipo.papel === 'internet' || !conocidas.has(nombre)) return []
      // Que una dirección es del atacante solo se sabe cuando hay algún incidente.
      return [{ ...base, estado: equipo.atacante && punto.conocidos.length > 0 ? 'atacante' : 'externo' }]
    }
    const privilegio = (['admin', 'user'] as const).find((p) => punto.establecido.has(ejecuta(nombre, p)))
    if (privilegio) {
      const cuando = desde.get(ejecuta(nombre, 'user'))
      return [{ ...base, estado: 'tomado', privilegio, desde: cuando, supuesto: cuando === undefined }]
    }
    if (resultado.equipos.includes(nombre)) return [{ ...base, estado: 'alcanzable' }]
    return [{ ...base, estado: actual.equipos.includes(nombre) ? 'protegido' : 'normal' }]
  })

  const enlaces = confirmados(punto)
  const hechos = new Set(enlaces.map((x) => `${x.origen}>${x.destino}`))
  const posibles = saltos(resultado).filter((s) => !hechos.has(`${s.origen}>${s.destino}`))
  const quedan = new Set(posibles.map((s) => s.destino))
  return {
    equipos,
    enlaces: [
      ...enlaces,
      ...posibles.map((s): Enlace => ({ ...s, tipo: 'posible' })),
      ...saltos(actual)
        .filter((s) => !quedan.has(s.destino) && !resultado.equipos.includes(s.destino))
        .map((s): Enlace => ({ ...s, tipo: 'cortado' })),
    ],
  }
}

/** Con qué equipos se ha visto hablar a este, y por qué servicios. */
export function conexionesDe(e: Escenario, equipo: string, momento: number): { con: string; servicios: string[]; entrante: boolean }[] {
  const grupos = new Map<string, { con: string; servicios: string[]; entrante: boolean }>()
  for (const c of e.conexiones as readonly Conexion[]) {
    if (c.desde > momento || (c.origen !== equipo && c.destino !== equipo)) continue
    const entrante = c.destino === equipo
    const con = entrante ? c.origen : c.destino
    const clave = `${entrante}|${con}`
    const grupo = grupos.get(clave) ?? { con, servicios: [], entrante }
    if (!grupo.servicios.includes(c.servicio)) grupo.servicios.push(c.servicio)
    grupos.set(clave, grupo)
  }
  return [...grupos.values()].sort((a, b) => a.con.localeCompare(b.con))
}

/** Los equipos propios que tiene el atacante, con el controlador de dominio primero. */
export function tomados(e: Escenario, punto: Punto): Equipo[] {
  return e.equipos
    .filter((x) => x.interno && punto.establecido.has(ejecuta(x.nombre, 'user')))
    .sort((a, b) => Number(b.papel === 'controlador') - Number(a.papel === 'controlador'))
}

/** Las cuentas cuya contraseña tiene el atacante. */
export const cuentasRobadas = (punto: Punto) =>
  [...punto.establecido]
    .filter((s) => s.startsWith('creds:'))
    .map((s) => s.slice(6))
    .sort()

/** Un equipo sin vigilar solo se conoce por su dirección: se dice. */
export const llamar = (e: Escenario, nombre: string) => (e.equipos.some((x) => x.nombre === nombre && x.interno && !x.vigilado) ? `${nombre} (sin vigilar)` : nombre)

/** La situación en una frase y su explicación. Solo dice lo que indican los incidentes, que son detecciones. */
export function titular(e: Escenario, punto: Punto, actual: Resultado): { titulo: string; detalle: string } {
  const n = punto.conocidos.length
  if (n === 0) return { titulo: 'Todavía no se ha detectado nada', detalle: 'En este momento de la captura no hay ningún incidente. Avanza en el tiempo para ver cómo empieza el ataque.' }
  const lista = tomados(e, punto)
  const otros = lista.filter((x) => x.papel !== 'controlador')
  const titulo =
    lista.length === 0
      ? 'Hay incidentes, pero el atacante no ha tomado ningún equipo'
      : lista[0].papel !== 'controlador'
        ? `El atacante ha tomado ${lista.length > 2 ? `${lista.length} equipos` : enumerar(lista.map((x) => x.nombre))}`
        : `El atacante ha tomado el controlador de dominio${otros.length > 1 ? ` y ${otros.length} equipos más` : otros.length === 1 ? ` y ${otros[0].nombre}` : ''}`
  const segun = n === 1 ? 'Lo indica un incidente.' : `Lo indican ${n} incidentes.`
  const alcance = actual.equipos.length
    ? `Con lo que tiene puede llegar a ${enumerar(actual.equipos.map((x) => llamar(e, x)))}.`
    : 'No se conoce ninguna forma de que llegue a más equipos.'
  return { titulo, detalle: `${segun} ${alcance}` }
}

/** Lo que tiene el atacante y a dónde puede llegar con ello. */
export function loConseguido(e: Escenario, punto: Punto, actual: Resultado): string {
  const equipos = tomados(e, punto).map((x) => x.nombre)
  const cuentas = cuentasRobadas(punto)
  const suyas = cuentas.length ? `${cuentas.length === 1 ? 'la contraseña' : 'las contraseñas'} de ${enumerar(cuentas)}` : ''
  const tiene = equipos.length ? `El atacante tiene ${enumerar(equipos)}${suyas && `, y también ${suyas}`}.` : suyas ? `El atacante tiene ${suyas}.` : 'El atacante no ha tomado ningún equipo.'
  return `${tiene} ${actual.equipos.length ? `Desde ahí puede llegar a ${enumerar(actual.equipos.map((x) => llamar(e, x)))}.` : 'No se conoce ninguna forma de que llegue a más equipos.'}`
}

/** Qué consiguen unas medidas, en una frase. `actual` es lo que pasa sin ninguna. */
export function conclusion(e: Escenario, actual: Resultado, r: Resultado): string {
  const lista = enumerar(r.equipos.map((x) => llamar(e, x)))
  if (actual.avances.length === 0) return 'El atacante no puede avanzar más con lo que tiene'
  if (r.avances.length === 0) return 'Con estas medidas no puede avanzar más'
  if (r.medidas.length === 0) return lista ? `Sin medidas puede llegar a ${lista}` : 'Sin medidas puede ganar más permisos'
  if (r.avances.length === actual.avances.length) return r.medidas.length === 1 ? 'Esta medida no le impide nada' : 'Estas medidas no le impiden nada'
  return lista ? `Con estas medidas aún puede llegar a ${lista}` : 'Con estas medidas ya no puede llegar a más equipos'
}

/** Los pasos demostrados que explican cómo se hizo con un equipo, en orden. Vacío si ningún incidente lo muestra. */
export function comoLlego(punto: Punto, equipo: string): Paso[] {
  const cuando = (p: Paso) => Math.min(...p.confirmaciones.map((c) => c.desde))
  const mejor = new Map<string, Paso>()
  for (const p of punto.probados) {
    const otro = mejor.get(p.concluye)
    if (!otro || cuando(p) < cuando(otro)) mejor.set(p.concluye, p)
  }
  const pasos: Paso[] = []
  const vistos = new Set<string>()
  const seguir = (estado: string) => {
    if (vistos.has(estado)) return
    vistos.add(estado)
    const paso = mejor.get(estado)
    if (!paso) return
    paso.requiere.forEach(seguir)
    pasos.push(paso)
  }
  seguir(ejecuta(equipo, 'user'))
  seguir(ejecuta(equipo, 'admin'))
  return pasos
}
