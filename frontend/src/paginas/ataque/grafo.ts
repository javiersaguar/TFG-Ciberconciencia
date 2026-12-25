/**
 * El grafo de un ataque: quién hizo qué, en qué equipo y qué lleva a qué.
 *
 *   const grafo = construirGrafo(escenario, actividad, evidencias)   // { nodos, aristas, hitos }
 *
 * Todo sale de los mismos datos que las demás páginas: los hechos, de la evidencia de cada incidente; las conexiones,
 * de la telemetría de red; y lo que podría venir después, del razonador. Cada elemento dice su FUNDAMENTO, que es lo
 * primero que hay que saber de él:
 *   - observado: está en la telemetría;
 *   - inferido:  lo ha deducido la correlación (los incidentes y qué les sirve de prueba);
 *   - hipotesis: es posible con lo que se sabe, pero nadie lo ha visto.
 *
 * Función pura: no lee el reloj ni la URL.
 */
import { saltoDe, type Actividad, type ConexionVista } from '@/dominio/actividad'
import { ejecuta, leerEstado, type Conexion, type Equipo, type Escenario, type Paso } from '@/dominio/escenario'
import { contar, nombreFichero, nombreUsuario, type Momento, type Tema } from '@/dominio/historia'
import { NIVELES, type Evidencia, type NivelRegla } from '@/dominio/incidente'
import { incidenteEnFrase, tituloIncidente, type Patron } from '@/dominio/patrones'
import { evaluar } from '@/dominio/plan'
import { tituloPaso } from '@/dominio/pasos'
import { situar } from '@/dominio/razonador'
import { componer, primeraVez } from '@/dominio/situacion'
import { enumerar, miles } from '@/dominio/texto'
import { ordenDeEquipos } from '@/paginas/cronologia/linea'

export type Fundamento = 'observado' | 'inferido' | 'hipotesis'
export type TipoRelacion = 'conexion' | 'cuenta' | 'programa' | 'exterior' | 'evidencia' | 'hipotesis' | 'dominio'

interface Comun {
  id: string
  titulo: string
  fundamento: Fundamento
  /** Incidentes de los que forma parte. Vacío: es contexto de la red. */
  incidentes: string[]
  ms?: number
  hasta?: number
}

/** Un carril: el equipo, con sus cuentas a la izquierda y lo que pasó en él a lo largo del tiempo. */
export interface NodoEquipo extends Comun {
  tipo: 'equipo'
  equipo: Equipo
  /** Desde cuándo se sabe que el atacante actúa en él. */
  tomadoDesde?: number
}
interface EnCarril extends Comun {
  /** El equipo en cuyo carril se dibuja; `EXTERIOR` si está fuera de la red. */
  carril: string
}
export interface NodoHecho extends EnCarril {
  tipo: 'hecho'
  tema: Tema
  momentos: Momento[]
  veces: number
  nivel?: NivelRegla
  cuenta?: string
}
export interface NodoPrograma extends EnCarril {
  tipo: 'programa'
  conexiones: ConexionVista[]
  destino: string
}
export interface NodoCuenta extends EnCarril {
  tipo: 'cuenta'
  cuenta: string
}
export interface NodoIncidente extends EnCarril {
  tipo: 'incidente'
  patron: Patron
}
export interface NodoExterior extends EnCarril {
  tipo: 'exterior'
}
export interface NodoPosible extends EnCarril {
  tipo: 'posible'
  paso: Paso
  desdeEquipo: string
}
export type Nodo = NodoEquipo | NodoHecho | NodoPrograma | NodoCuenta | NodoIncidente | NodoExterior | NodoPosible
export type TipoNodo = Nodo['tipo']

export interface Arista extends Comun {
  origen: string
  destino: string
  relacion: TipoRelacion
  /** Qué significa esta relación, para quien no conoce el grafo. */
  explicacion: string
  conexiones?: ConexionVista[]
  contactos?: Conexion[]
}

/** Un paso de la secuencia del ataque: lo que aparece a la vez en el grafo cuando se reproduce. */
export interface Hito {
  id: string
  /** Su puesto en todo el ataque: no cambia aunque se mire solo un incidente. */
  numero: number
  ms: number
  titulo: string
  detalle?: string
  equipo?: string
  nodos: string[]
  aristas: string[]
  hipotesis?: boolean
}

export interface GrafoAtaque {
  nodos: Nodo[]
  aristas: Arista[]
  hitos: Hito[]
}

export const EXTERIOR = 'exterior'
export const idEquipo = (nombre: string) => `host-${nombre.toLowerCase()}`
export const idIncidente = (id: string) => `camp-${id}`

/** Por debajo de este peso un hecho no entra en el grafo: se lee en la historia del incidente y en la cronología. */
const PESO_MINIMO = 60
/** Aunque pesen menos, de cada incidente se enseñan al menos los dos hechos que más pesan (si llegan a esto). */
const PESO_DE_APOYO = 45
const SEGUNDO = 1000

/** Programas de Windows que hablan solos con el controlador de dominio en cualquier red. */
const DEL_SISTEMA = new Set(['lsass.exe', 'dsregcmd.exe', 'backgroundtaskhost.exe', 'svchost.exe', 'system'])

const esPersona = (cuenta: string) => !/\$$|^(system|network service|local service|servicio de red)$/i.test(cuenta)

/** «WinRM, 10 conexiones» o «WinRM y RPC/DCOM, 11 conexiones». */
export function enConexiones(conexiones: readonly ConexionVista[]): string {
  const veces = new Map<string, number>()
  for (const c of conexiones) veces.set(c.servicio, (veces.get(c.servicio) ?? 0) + 1)
  const servicios = [...veces].sort((a, b) => b[1] - a[1]).map(([s]) => s)
  return `${enumerar(servicios)}, ${miles(conexiones.length)} ${conexiones.length === 1 ? 'conexión' : 'conexiones'}`
}

interface Suelto {
  momento: Momento
  incidentes: string[]
  nivel?: NivelRegla
}

const peor = (niveles: readonly NivelRegla[]) => NIVELES.find((n) => niveles.includes(n))

/** Lo importante de un incidente: lo que pesa y, si hay poco, lo mejor que haya. */
function importantes(momentos: readonly Momento[]): Momento[] {
  const deApoyo = momentos.toSorted((a, b) => b.peso - a.peso).slice(0, 2).filter((m) => m.peso >= PESO_DE_APOYO)
  return momentos.filter((m) => m.peso >= PESO_MINIMO || deApoyo.includes(m))
}

/** Los hechos de todos los incidentes, sin repetir los que son prueba de dos y juntando lo que es la misma acción. */
function reunirHechos(e: Escenario, evidencias: ReadonlyMap<string, Evidencia>): NodoHecho[] {
  const sueltos: Suelto[] = []
  for (const i of e.incidentes) {
    const evidencia = evidencias.get(i.id)
    if (!evidencia) continue
    const nivelDe = new Map(evidencia.reglas.map((r) => [r.id, r.nivel]))
    for (const momento of importantes(contar(evidencia.hechos))) {
      const nivel = peor(momento.reglas.flatMap((r) => nivelDe.get(r) ?? []))
      const mismo = sueltos.find((s) => s.momento.equipo === momento.equipo && s.momento.frase === momento.frase && Math.abs(s.momento.desde - momento.desde) < SEGUNDO)
      if (mismo) mismo.incidentes.push(i.id)
      else sueltos.push({ momento, incidentes: [i.id], nivel })
    }
  }
  sueltos.sort((a, b) => a.momento.desde - b.momento.desde || b.momento.peso - a.momento.peso)

  const grupos: { sueltos: Suelto[]; incidentes: Set<string> }[] = []
  for (const s of sueltos) {
    const grupo = grupos.findLast((g) => {
      const [primero] = g.sueltos
      if (primero.momento.equipo !== s.momento.equipo || !s.incidentes.some((i) => g.incidentes.has(i))) return false
      const separados = s.momento.desde - Math.max(...g.sueltos.map((x) => x.momento.desde))
      const mismaFrase = g.sueltos.every((x) => x.momento.frase === s.momento.frase)
      return mismaFrase || separados < 1.5 * SEGUNDO || (primero.momento.tema === s.momento.tema && separados < 10 * SEGUNDO)
    })
    if (!grupo) grupos.push({ sueltos: [s], incidentes: new Set(s.incidentes) })
    else {
      grupo.sueltos.push(s)
      s.incidentes.forEach((i) => grupo.incidentes.add(i))
    }
  }

  return grupos.map(({ sueltos: g, incidentes }) => {
    const principal = g.reduce((m, x) => (x.momento.peso > m.momento.peso ? x : m))
    const cuenta = g.flatMap((x) => x.momento.hechos.flatMap((h) => (h.usuario ? [nombreUsuario(h.usuario)] : []))).find(esPersona)
    const ms = Math.min(...g.map((x) => x.momento.desde))
    return {
      tipo: 'hecho',
      id: `hecho-${principal.momento.id}`,
      titulo: principal.momento.frase,
      fundamento: 'observado',
      incidentes: [...incidentes],
      carril: principal.momento.equipo,
      ms,
      hasta: Math.max(...g.map((x) => x.momento.hasta)),
      tema: principal.momento.tema,
      momentos: g.map((x) => x.momento),
      veces: g.every((x) => x.momento.frase === principal.momento.frase) ? g.length : 1,
      nivel: peor(g.flatMap((x) => x.nivel ?? [])),
      cuenta,
    }
  })
}

export function construirGrafo(e: Escenario, actividad: Actividad, evidencias: ReadonlyMap<string, Evidencia>): GrafoAtaque {
  const controlador = e.equipos.find((x) => x.papel === 'controlador')?.nombre
  const orden = ordenDeEquipos(e)
  const veces = primeraVez(e, e.fin)
  const aristas: Arista[] = []

  // --- Lo que pasó en cada equipo y los incidentes a los que sirve de prueba ---------------------------------------
  const hechos = reunirHechos(e, evidencias)
  const incidentes = e.incidentes.toSorted((a, b) => a.desde - b.desde).map((i): NodoIncidente => {
    const conocido = { patron: i.patron, equipos: i.equipos.map((x) => x.nombre) }
    return { tipo: 'incidente', id: idIncidente(i.id), titulo: tituloIncidente(conocido), fundamento: 'inferido', incidentes: [i.id], carril: conocido.equipos.at(-1)!, ms: i.desde, hasta: i.hasta, patron: i.patron }
  })
  for (const h of hechos) {
    for (const id of h.incidentes) {
      const i = e.incidentes.find((x) => x.id === id)!
      aristas.push({
        id: `prueba-${h.id}-${id}`,
        origen: h.id,
        destino: idIncidente(id),
        relacion: 'evidencia',
        fundamento: 'inferido',
        titulo: 'Es una de sus pruebas',
        explicacion: `La correlación ha usado este hecho para concluir que hubo ${incidenteEnFrase({ patron: i.patron, equipos: i.equipos.map((x) => x.nombre) })}. Es una deducción, no una relación vista en la red.`,
        incidentes: [id],
        ms: h.ms,
      })
    }
  }

  // --- Las cuentas con las que se hizo ------------------------------------------------------------------------------
  const cuentas: NodoCuenta[] = []
  for (const h of hechos) {
    if (!h.cuenta) continue
    const id = `cuenta-${h.cuenta.toLowerCase()}-${h.carril.toLowerCase()}`
    const ya = cuentas.find((c) => c.id === id)
    if (ya) {
      ya.incidentes = [...new Set([...ya.incidentes, ...h.incidentes])]
      continue
    }
    cuentas.push({ tipo: 'cuenta', id, titulo: h.cuenta, cuenta: h.cuenta, fundamento: 'observado', incidentes: [...h.incidentes], carril: h.carril, ms: h.ms })
    aristas.push({
      id: `usa-${id}`,
      origen: id,
      destino: h.id,
      relacion: 'cuenta',
      fundamento: 'observado',
      titulo: `Lo hace ${h.cuenta}`,
      explicacion: `El registro dice que quien lo hace es la cuenta ${h.cuenta}. Que se use su cuenta no quiere decir que sea esa persona.`,
      incidentes: h.incidentes,
      ms: h.ms,
    })
  }

  // --- Los saltos entre equipos y el tráfico de fondo ---------------------------------------------------------------
  const programas: NodoPrograma[] = []
  const deFondo = new Map<string, ConexionVista[]>()
  const deSalto = new Map<string, { incidente: string; conexiones: ConexionVista[] }>()
  for (const c of actividad.conexiones) {
    const salto = saltoDe(c, e.incidentes)
    const programa = c.proceso ? nombreFichero(c.proceso) : 'un programa'
    const rutina = c.destino === controlador && DEL_SISTEMA.has(programa.toLowerCase())
    if (salto && !rutina) {
      const clave = `${c.origen}>${c.destino}>${programa.toLowerCase()}`
      const grupo = deSalto.get(clave) ?? { incidente: salto.id, conexiones: [] }
      grupo.conexiones.push(c)
      deSalto.set(clave, grupo)
    } else if (c.destino === controlador) {
      deFondo.set(c.origen, [...(deFondo.get(c.origen) ?? []), c])
    }
  }
  for (const [clave, { incidente, conexiones }] of deSalto) {
    const [origen, destino] = clave.split('>')
    const programa = conexiones[0].proceso ? nombreFichero(conexiones[0].proceso) : 'un programa'
    const id = `programa-${clave.toLowerCase().replaceAll('>', '-')}`
    const llegada = hechos.find((h) => h.carril === destino && h.tema === 'lateral' && conexiones.some((c) => c.en >= h.ms! - 5 * SEGUNDO && c.en <= h.hasta! + 5 * SEGUNDO))
    // El salto es la conexión tras la que empieza algo al otro lado; puede haber tanteos anteriores.
    const ms = (conexiones.find((c) => llegada && c.en >= llegada.ms! - 5 * SEGUNDO) ?? conexiones[0]).en
    programas.push({ tipo: 'programa', id, titulo: programa, fundamento: 'observado', incidentes: [incidente], carril: origen, ms, hasta: conexiones.at(-1)!.en, conexiones, destino })
    aristas.push({
      id: `conexion-${id}`,
      origen: id,
      destino: llegada?.id ?? idEquipo(destino),
      relacion: 'conexion',
      fundamento: 'observado',
      titulo: enConexiones(conexiones),
      explicacion: `${programa} abre conexiones desde ${origen} hacia ${destino}${llegada ? ', y al otro lado empieza lo que se ve a continuación' : ''}.`,
      incidentes: [incidente],
      ms,
      hasta: conexiones.at(-1)!.en,
      conexiones,
    })
  }
  for (const [origen, conexiones] of deFondo) {
    if (!orden.includes(origen) || !controlador) continue
    aristas.push({
      id: `dominio-${origen.toLowerCase()}`,
      origen: idEquipo(origen),
      destino: idEquipo(controlador),
      relacion: 'dominio',
      fundamento: 'observado',
      titulo: enConexiones(conexiones),
      explicacion: `Programas de Windows de ${origen} hablan con el controlador de dominio. Pasa en cualquier red y no dice nada del ataque; por eso está oculto de entrada.`,
      incidentes: [],
      ms: conexiones[0].en,
      hasta: conexiones.at(-1)!.en,
      conexiones,
    })
  }

  // --- El mismo programa haciendo dos cosas seguidas ----------------------------------------------------------------
  for (const equipo of orden) {
    const suyos = hechos.filter((h) => h.carril === equipo)
    for (let n = 1; n < suyos.length; n++) {
      const de = (h: NodoHecho) => new Set(h.momentos.flatMap((m) => m.hechos.flatMap((x) => (x.proceso ? [nombreFichero(x.proceso).toLowerCase()] : []))))
      const antes = de(suyos[n - 1])
      const comun = [...de(suyos[n])].find((p) => antes.has(p) && !DEL_SISTEMA.has(p) && p !== 'explorer.exe')
      if (!comun) continue
      aristas.push({
        id: `programa-${suyos[n - 1].id}-${suyos[n].id}`,
        origen: suyos[n - 1].id,
        destino: suyos[n].id,
        relacion: 'programa',
        fundamento: 'observado',
        titulo: `Sigue ${comun}`,
        explicacion: `En los dos hechos actúa ${comun}, en el mismo equipo y uno detrás de otro.`,
        incidentes: suyos[n].incidentes.filter((i) => suyos[n - 1].incidentes.includes(i)),
        ms: suyos[n].ms,
      })
    }
  }

  // --- El contacto con los servidores del atacante ------------------------------------------------------------------
  const exteriores: NodoExterior[] = []
  for (const x of e.equipos.filter((y) => y.atacante)) {
    const suyas = e.conexiones.filter((c) => c.origen === x.nombre || c.destino === x.nombre)
    if (!suyas.length) continue
    const id = `exterior-${x.nombre}`
    exteriores.push({ tipo: 'exterior', id, titulo: x.nombre, fundamento: 'observado', incidentes: [], carril: EXTERIOR, ms: Math.min(...suyas.map((c) => c.desde)) })
    for (const equipo of new Set(suyas.map((c) => (c.destino === x.nombre ? c.origen : c.destino)))) {
      const contactos = suyas.filter((c) => c.origen === equipo || c.destino === equipo).toSorted((a, b) => a.desde - b.desde)
      const eventos = contactos.reduce((s, c) => s + c.eventos, 0)
      aristas.push({
        id: `contacto-${equipo.toLowerCase()}-${x.nombre}`,
        origen: idEquipo(equipo),
        destino: id,
        relacion: 'exterior',
        fundamento: 'observado',
        titulo: `${eventos === 1 ? 'Un contacto' : `${miles(eventos)} contactos`} con el atacante`,
        explicacion: `${equipo} se conecta a ${x.nombre}, una dirección que en este laboratorio es del atacante. Por ahí recibe órdenes y saca lo que encuentra.`,
        incidentes: [],
        ms: contactos[0].desde,
        contactos,
      })
    }
  }

  // --- Lo que nadie ha visto: de dónde salió la contraseña del salto y qué podría venir después ----------------------
  for (const paso of e.pasos) {
    if (paso.regla !== 'movimiento_lateral_credenciales' || !paso.cuenta || !paso.origen || !paso.destino) continue
    const salto = programas.find((p) => p.carril === paso.origen && p.destino === paso.destino && paso.desde <= p.ms! + SEGUNDO)
    const llegada = salto && aristas.find((a) => a.id === `conexion-${salto.id}`)?.destino
    if (!salto || !llegada?.startsWith('hecho-')) continue
    // De cada pareja de equipos, solo el primer salto: para los siguientes ya tenía la contraseña.
    if (aristas.some((a) => a.relacion === 'conexion' && a.incidentes.some((i) => salto.incidentes.includes(i)) && a.ms! < salto.ms!)) continue
    const robo = e.pasos
      .filter((p) => p.concluye === `creds:${paso.cuenta}`)
      .flatMap((p) => p.confirmaciones.map((c) => c.ref))
      .flatMap((ref) => hechos.filter((h) => h.tema === 'credenciales' && h.incidentes.includes(ref) && h.ms! < salto.ms!))
      .toSorted((a, b) => a.ms! - b.ms!)[0]
    const id = robo && `credencial-${robo.id}-${llegada}`
    if (!id || aristas.some((a) => a.id === id)) continue
    aristas.push({
      id,
      origen: robo.id,
      destino: llegada,
      relacion: 'hipotesis',
      fundamento: 'hipotesis',
      titulo: `Con la contraseña de ${paso.cuenta}`,
      explicacion: `Es lo más probable: el atacante había robado contraseñas justo antes, ${paso.cuenta} administra ${paso.destino} y la sesión se abre con su cuenta. Ningún registro lo demuestra.`,
      incidentes: [...new Set([...robo.incidentes, ...salto.incidentes])],
      ms: salto.ms,
    })
  }

  const punto = situar(e, e.fin)
  const actual = evaluar(e, punto, [])
  const posibles = componer(e, punto, actual)
    .enlaces.filter((x) => x.tipo === 'posible')
    .map((x): NodoPosible => ({ tipo: 'posible', id: `posible-${x.destino.toLowerCase()}`, titulo: tituloPaso(x.paso), fundamento: 'hipotesis', incidentes: [], carril: x.destino, paso: x.paso, desdeEquipo: x.origen, ms: e.fin }))
  for (const p of posibles) {
    aristas.push({
      id: `siguiente-${p.id}`,
      origen: idEquipo(p.desdeEquipo),
      destino: p.id,
      relacion: 'hipotesis',
      fundamento: 'hipotesis',
      titulo: 'Podría seguir por aquí',
      explicacion: `Con lo que tiene al final de la captura, desde ${p.desdeEquipo} le bastaría un paso más para llegar a ${p.carril}. No ha ocurrido: lo calcula el razonador.`,
      incidentes: [],
      ms: e.fin,
    })
  }

  // --- Los carriles --------------------------------------------------------------------------------------------------
  const conCarril = [...orden, ...posibles.map((p) => p.carril).filter((c) => !orden.includes(c)).toSorted()]
  const equipos = conCarril.map((nombre): NodoEquipo => ({
    tipo: 'equipo',
    id: idEquipo(nombre),
    titulo: nombre,
    fundamento: 'observado',
    incidentes: e.incidentes.filter((i) => i.equipos.some((x) => x.nombre === nombre)).map((i) => i.id),
    equipo: e.equipos.find((x) => x.nombre === nombre)!,
    tomadoDesde: veces.get(ejecuta(nombre, 'user')),
  }))

  const nodos: Nodo[] = [...equipos, ...exteriores, ...cuentas, ...programas, ...hechos, ...incidentes, ...posibles]
  return { nodos, aristas, hitos: secuencia({ nodos, aristas }) }
}

/** La secuencia del ataque: cada contacto, cada hecho y cada salto, en orden. Un salto junta la conexión y su llegada. */
function secuencia({ nodos, aristas }: Omit<GrafoAtaque, 'hitos'>): Hito[] {
  const de = (id: string) => nodos.find((n) => n.id === id)
  const conectadas = (ids: readonly string[]) =>
    aristas.filter((a) => a.relacion !== 'dominio' && ids.includes(a.destino) && (a.relacion !== 'conexion' || ids.includes(a.origen))).map((a) => a.id)
  const pruebas = (id: string) => aristas.filter((a) => a.relacion === 'evidencia' && a.origen === id)
  const hitos: Omit<Hito, 'numero'>[] = []
  const contados = new Set<string>()

  const saltos = new Map<string, { programas: NodoPrograma[]; llegada?: NodoHecho }>()
  for (const p of nodos.filter((n): n is NodoPrograma => n.tipo === 'programa')) {
    const llegada = de(aristas.find((a) => a.id === `conexion-${p.id}`)?.destino ?? '')
    const hecho = llegada?.tipo === 'hecho' ? llegada : undefined
    const clave = hecho?.id ?? p.id
    const grupo = saltos.get(clave) ?? { programas: [], llegada: hecho }
    grupo.programas.push(p)
    saltos.set(clave, grupo)
  }
  for (const [clave, { programas, llegada }] of saltos) {
    const [primero] = programas
    const suyas = programas.flatMap((p) => p.conexiones)
    const evidencias = llegada ? pruebas(llegada.id) : []
    const ids = [...programas.map((p) => p.id), ...(llegada ? [llegada.id] : []), ...evidencias.map((a) => a.destino)]
    if (llegada) contados.add(llegada.id)
    hitos.push({
      id: `hito-${clave}`,
      ms: Math.min(...programas.map((p) => p.ms!), llegada?.ms ?? Infinity),
      titulo: `Salta de ${primero.carril} a ${primero.destino}`,
      detalle: `${enumerar([...new Set(programas.map((p) => p.titulo))])}: ${enConexiones(suyas)}.${llegada ? ` ${llegada.titulo}${llegada.cuenta ? ` con la cuenta ${llegada.cuenta}` : ''}.` : ''}`,
      equipo: primero.destino,
      nodos: ids,
      aristas: [...new Set([...conectadas(ids), ...evidencias.map((a) => a.id), ...programas.map((p) => `conexion-${p.id}`)])],
    })
  }
  for (const a of aristas.filter((x) => x.relacion === 'exterior')) {
    const equipo = de(a.origen)!.titulo
    hitos.push({ id: `hito-${a.id}`, ms: a.ms!, titulo: `${equipo} contacta con el atacante`, detalle: `Se conecta a ${de(a.destino)!.titulo}.`, equipo, nodos: [a.origen, a.destino], aristas: [a.id] })
  }
  for (const h of nodos.filter((n): n is NodoHecho => n.tipo === 'hecho' && !contados.has(n.id))) {
    const evidencias = pruebas(h.id)
    const ids = [h.id, ...evidencias.map((a) => a.destino)]
    const otros = [...new Set(h.momentos.map((m) => m.frase))].filter((f) => f !== h.titulo)
    hitos.push({
      id: `hito-${h.id}`,
      ms: h.ms!,
      titulo: h.titulo,
      detalle: [h.veces > 1 && `${h.veces} veces.`, h.cuenta && `Con la cuenta ${h.cuenta}.`, ...otros.map((f) => `${f}.`)].filter(Boolean).join(' ') || undefined,
      equipo: h.carril,
      nodos: [...ids, ...aristas.filter((a) => a.relacion === 'cuenta' && a.destino === h.id).map((a) => a.origen)],
      aristas: [...new Set([...conectadas([h.id]), ...evidencias.map((a) => a.id)])],
    })
  }
  hitos.sort((a, b) => a.ms - b.ms)
  const posibles = nodos.filter((n): n is NodoPosible => n.tipo === 'posible')
  if (posibles.length) {
    hitos.push({
      id: 'hito-siguiente',
      ms: posibles[0].ms!,
      titulo: 'Lo que podría hacer después',
      detalle: `Con lo que tiene al final, puede llegar a ${enumerar(posibles.map((p) => p.carril))}.`,
      nodos: posibles.map((p) => p.id),
      aristas: posibles.map((p) => `siguiente-${p.id}`),
      hipotesis: true,
    })
  }
  return hitos.map((h, n) => ({ ...h, numero: n + 1 }))
}

/** El activo o el estado que concluye un paso, en palabras cortas: «administrador de NEWYORK». */
export function loQueConsigue(paso: Paso): string {
  const estado = leerEstado(paso.concluye)
  if (estado.tipo === 'equipo') return estado.privilegio === 'admin' ? `ser administrador de ${estado.equipo}` : `entrar en ${estado.equipo}`
  if (estado.tipo === 'cuenta') return `la contraseña de ${estado.cuenta}`
  return 'el control del dominio'
}
