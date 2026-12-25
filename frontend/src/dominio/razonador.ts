/**
 * Qué tiene el atacante en un momento dado y qué le queda al alcance después de aplicar unas medidas.
 *
 *   const punto = situar(escenario, hora)                                  // lo que demuestran los incidentes
 *   const queda = alcanzar(escenario, punto, [{ tipo: 'aislar', valor: 'UTICA' }])
 *   queda.has('exec:NEWYORK:admin')                                        // ¿sigue pudiendo tomar NEWYORK?
 *
 * Son las mismas reglas que `graph/datalog/contencion.dl`, calculadas en el navegador para que la respuesta sea
 * inmediata. `razonador.test.ts` compara los dos resultados en los 2.118 casos que resuelve Soufflé
 * (`contencion.casos.json`): si alguien cambia una regla aquí o allí, esa prueba falla.
 *
 * Límites: no contempla una entrada nueva desde fuera por otro equipo, y supone que las medidas se aplican enteras y a
 * la vez.
 */
import { ADVERSARIO, credenciales, ejecuta, leerEstado, type Base, type Escenario, type IncidenteEscenario, type Paso } from './escenario'

export type TipoMedida = 'aislar' | 'cuenta' | 'parche'

export interface Medida {
  tipo: TipoMedida
  /** El equipo que se aísla, la cuenta que se restablece o el CVE que se corrige. */
  valor: string
}

export const mismaMedida = (a: Medida, b: Medida) => a.tipo === b.tipo && a.valor === b.valor

/** Todas las medidas que se pueden probar en un escenario. */
export function medidasPosibles(e: Escenario): Medida[] {
  const cves = [...new Set(e.vulnerabilidades.map((v) => v.cve))].sort()
  return [
    ...e.equipos.filter((x) => x.interno).map((x): Medida => ({ tipo: 'aislar', valor: x.nombre })),
    ...e.cuentas.map((x): Medida => ({ tipo: 'cuenta', valor: x.nombre })),
    ...cves.map((cve): Medida => ({ tipo: 'parche', valor: cve })),
  ]
}

export interface Supuestos {
  /** Incidentes que el analista ha descartado: dejan de contar como prueba. */
  descartados?: ReadonlySet<string>
  /** «¿Y si este equipo ya estuviera tomado?» */
  tomados?: readonly string[]
}

/** Lo que se sabe en un momento: la base sobre la que se prueban las medidas. */
export interface Punto {
  momento: number
  /** Incidentes ya conocidos y no descartados. */
  conocidos: IncidenteEscenario[]
  /** Lo que el atacante ya tiene. */
  establecido: ReadonlySet<string>
  /** Pasos que algún incidente demuestra. */
  probados: Paso[]
  /** Pasos posibles con lo que ha ocurrido hasta ahora, demostrados o no. */
  disponibles: Paso[]
}

const internos = (e: Escenario) => new Set(e.equipos.filter((x) => x.interno).map((x) => x.nombre))

/** Quien es administrador de un equipo también puede actuar en él como usuario. */
function conUsuario(estados: Set<string>, propios: ReadonlySet<string>) {
  for (const estado of [...estados]) {
    const s = leerEstado(estado)
    if (s.tipo === 'equipo' && s.privilegio === 'admin' && propios.has(s.equipo)) estados.add(ejecuta(s.equipo, 'user'))
  }
}

export function situar(e: Escenario, momento: number, { descartados, tomados = [] }: Supuestos = {}): Punto {
  const conocidos = e.incidentes.filter((i) => i.hasta <= momento && !descartados?.has(i.id))
  const ids = new Set(conocidos.map((i) => i.id))
  const disponibles = e.pasos.filter((p) => p.desde <= momento)
  // Una dirección solo se sabe que es del atacante cuando ya hay algún incidente.
  const probados = disponibles.filter((p) =>
    p.confirmaciones.some((c) => c.desde <= momento && (c.tipo === 'campana' ? ids.has(c.ref) : ids.size > 0)),
  )
  const establecido = new Set([ADVERSARIO, ...probados.flatMap((p) => [p.concluye, ...p.requiere])])
  for (const i of conocidos) for (const equipo of i.equipos) establecido.add(ejecuta(equipo.nombre, 'user'))
  for (const equipo of tomados) establecido.add(ejecuta(equipo, 'admin'))
  conUsuario(establecido, internos(e))
  return { momento, conocidos, establecido, probados, disponibles }
}

/** Cómo se llega a un estado: el paso que lo concluye o el estado del que se sigue. Sin ninguno, ya lo tenía. */
export interface Via {
  /** Solo sirve para elegir qué camino se enseña: gana el más corto y mejor fundado. No es una probabilidad. */
  coste: number
  paso?: Paso
  /** Equipo desde el que se da el paso, cuando la regla exige uno conectado y no lo nombra. */
  apoyo?: string
  /** Ser administrador implica ser usuario: de qué estado sale. */
  de?: string
}

export type Alcance = ReadonlyMap<string, Via>

const PESO: Record<Base, number> = { observado: 1, inferido: 2, sintetico: 3 }

/** La base de un paso en ese momento: puede empezar como inferido y quedar observado más tarde. */
export function baseEn(paso: Paso, momento: number): { base: Base; detalle: string } {
  const actual = paso.bases.findLast((b) => b.desde <= momento) ?? paso.bases[0]
  return { base: actual?.base ?? 'inferido', detalle: actual?.detalle ?? '' }
}

/** ¿Impide alguna de estas medidas dar este paso? */
export function bloquea(medidas: readonly Medida[], paso: Paso): boolean {
  const valores = (tipo: TipoMedida) => new Set(medidas.filter((m) => m.tipo === tipo).map((m) => m.valor))
  return bloqueado(paso, valores('aislar'), valores('cuenta'), valores('parche'))
}

function bloqueado(paso: Paso, aislados: ReadonlySet<string>, cuentas: ReadonlySet<string>, cves: ReadonlySet<string>): boolean {
  if ([paso.en, paso.origen, paso.destino].some((x) => x !== null && aislados.has(x))) return true
  // Sin sesión abierta no hay permisos que aprovechar ni credenciales que copiar. La réplica del directorio sí daría la
  // contraseña nueva, así que ese paso no se impide.
  if (paso.cuenta !== null && cuentas.has(paso.cuenta) && (paso.regla === 'escalada_sesion_admin' || paso.regla === 'robo_credenciales')) return true
  return paso.cve !== null && cves.has(paso.cve)
}

/** Todo lo que el atacante tiene o puede llegar a tener con esas medidas en marcha, y por qué camino. */
export function alcanzar(e: Escenario, punto: Punto, medidas: readonly Medida[] = []): Alcance {
  const valores = (tipo: TipoMedida) => new Set(medidas.filter((m) => m.tipo === tipo).map((m) => m.valor))
  const aislados = valores('aislar')
  const cuentas = valores('cuenta')
  const cves = valores('parche')
  const propios = internos(e)
  const pasos = punto.disponibles.filter((p) => p.regla !== 'acceso_inicial_usuario' && !bloqueado(p, aislados, cuentas, cves))
  const conectados = [...propios].filter((h) => !aislados.has(h))

  const vias = new Map<string, Via>()
  for (const estado of punto.establecido) vias.set(estado, { coste: 0 })
  for (const cuenta of cuentas) vias.delete(credenciales(cuenta))

  let cambia = true
  const anotar = (estado: string, via: Via) => {
    const actual = vias.get(estado)
    if (actual && actual.coste <= via.coste) return
    vias.set(estado, via)
    cambia = true
  }
  while (cambia) {
    cambia = false
    for (const h of propios) {
      const admin = vias.get(ejecuta(h, 'admin'))
      if (admin) anotar(ejecuta(h, 'user'), { coste: admin.coste, de: ejecuta(h, 'admin') })
    }
    for (const paso of pasos) {
      const previas = paso.requiere.map((r) => vias.get(r))
      if (previas.some((v) => !v)) continue
      let coste = PESO[baseEn(paso, punto.momento).base] + previas.reduce((s, v) => s + v!.coste, 0)
      let apoyo: string | undefined
      if (paso.regla === 'dominio_por_credenciales' || paso.regla === 'dominio_administra_equipos') {
        // Unas credenciales o el control del dominio solo sirven desde un equipo que siga conectado.
        const mejor = conectados
          .filter((h) => (paso.regla === 'dominio_por_credenciales' || h !== paso.en) && vias.has(ejecuta(h, 'user')))
          .map((h) => ({ h, coste: vias.get(ejecuta(h, 'user'))!.coste }))
          .sort((a, b) => a.coste - b.coste)[0]
        if (!mejor) continue
        apoyo = mejor.h
        coste += mejor.coste
      }
      anotar(paso.concluye, { coste, paso, apoyo })
    }
  }
  return vias
}

/** Los pasos que llevan a un estado, en el orden en que habría que darlos. Vacío si el atacante ya lo tiene. */
export function camino(alcance: Alcance, estado: string): Paso[] {
  const pasos: Paso[] = []
  const vistos = new Set<string>()
  const seguir = (actual: string) => {
    if (vistos.has(actual)) return
    vistos.add(actual)
    const via = alcance.get(actual)
    if (!via) return
    if (via.de) seguir(via.de)
    if (!via.paso) return
    via.paso.requiere.forEach(seguir)
    if (via.apoyo) seguir(ejecuta(via.apoyo, 'user'))
    pasos.push(via.paso)
  }
  seguir(estado)
  return pasos
}
