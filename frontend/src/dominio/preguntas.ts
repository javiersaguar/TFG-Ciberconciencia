/**
 * Responde preguntas sobre la situación actual con los datos y el razonador, y dice de dónde sale cada respuesta.
 *
 *   entender('¿Y si aíslo UTICA?', contexto)    // { tipo: 'medidas', medidas: [aislar UTICA] } o undefined
 *   contestar(peticion, contexto)               // { titulo, parrafos, citas, accion }
 *   responder('¿Y si aíslo UTICA?', contexto)   // las dos cosas seguidas
 *   ejemplos(contexto)                          // preguntas que ahora mismo tienen sentido
 *
 * No hay ningún modelo de lenguaje: se reconocen unas formas de preguntar y los nombres que aparecen (equipos, cuentas,
 * técnicas), y la respuesta se calcula. Por eso la misma pregunta da siempre lo mismo y, si no se entiende, se dice.
 */
import type { Catalogo, Cobertura } from './cobertura'
import { ejecuta, type Escenario } from './escenario'
import type { Incidente } from './incidente'
import { nombreMedida, tituloPaso } from './pasos'
import { tituloIncidente } from './patrones'
import { evaluar, proteger, recomendar, type Impacto, type Resultado } from './plan'
import { camino, situar, type Medida, type Punto } from './razonador'
import { comoLlego, cuentasRobadas, llamar, primeraVez, titular, tomados } from './situacion'
import { enumerar, hora, sinTildes } from './texto'
import { wilson } from './wilson'

/** A dónde lleva una cita o una acción. La pantalla lo convierte en un enlace. */
export type Destino =
  | { tipo: 'incidente'; id: string }
  | { tipo: 'incidentes' }
  | { tipo: 'equipo'; nombre: string }
  | { tipo: 'contencion'; medidas: Medida[]; tomados?: string[] }
  | { tipo: 'alertas'; buscar?: string }
  | { tipo: 'cobertura'; tecnica?: string }
  | { tipo: 'evaluacion' }

export interface Respuesta {
  titulo: string
  parrafos: string[]
  /** Pasos en orden, si la respuesta es un recorrido. */
  pasos?: string[]
  citas: { texto: string; a: Destino }[]
  accion?: { texto: string; a: Destino }
}

export interface Fiabilidad {
  campanas: number
  reales: number
  falsas: number
  dudosas: number
}

export interface Contexto {
  /** Los del entorno, en el orden de la API. */
  incidentes: readonly Incidente[]
  /** Los equipos de los que se puede preguntar. Sin ellos, los del escenario o los de los incidentes. */
  equipos?: readonly string[]
  /** Solo si la captura tiene grafo. */
  escenario?: Escenario
  punto?: Punto
  descartados?: ReadonlySet<string>
  cobertura?: Cobertura
  /** Para llamar a cada técnica por su nombre y saber si existe. */
  catalogo?: Catalogo
  fiabilidad?: Fiabilidad
}

/* --- Lo que se menciona ---------------------------------------------------------------------------------------- */

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const menciona = (q: string, nombre: string) => new RegExp(`(^|[^a-z0-9.])${escapar(sinTildes(nombre))}(?![a-z0-9]|\\.\\d)`).test(q)

interface Menciones {
  equipos: string[]
  cuentas: string[]
  cves: string[]
  tecnica?: string
}

function menciones(q: string, { escenario: e, incidentes, equipos: conocidos }: Contexto): Menciones {
  const nombres = conocidos ?? (e ? e.equipos.filter((x) => x.interno).map((x) => x.nombre) : [...new Set(incidentes.flatMap((i) => i.equipos))])
  const equipos = nombres.filter((n) => menciona(q, n))
  const controlador = e?.equipos.find((x) => x.papel === 'controlador')?.nombre
  if (controlador && !equipos.includes(controlador) && /controlador|\bdc\b/.test(q)) equipos.push(controlador)
  return {
    equipos,
    cuentas: (e?.cuentas ?? []).map((c) => c.nombre).filter((n) => menciona(q, n)),
    cves: [...new Set((e?.vulnerabilidades ?? []).filter((v) => menciona(q, v.cve) || menciona(q, v.nombre)).map((v) => v.cve))],
    tecnica: /\bt\d{4}(\.\d{3})?\b/.exec(q)?.[0].toUpperCase(),
  }
}

/* --- Respuestas ------------------------------------------------------------------------------------------------ */

type ConGrafo = Contexto & { escenario: Escenario; punto: Punto }

/** Los incidentes que ya se conocen en este momento, sin los descartados. */
const conocidos = ({ incidentes, punto, descartados }: Contexto) => incidentes.filter((i) => (!punto || i.hasta <= punto.momento) && !descartados?.has(i.id))

const citar = (incidentes: readonly Incidente[]): Respuesta['citas'] => incidentes.map((i) => ({ texto: tituloIncidente(i), a: { tipo: 'incidente', id: i.id } }))
const queLoDemuestran = (c: ConGrafo, refs: ReadonlySet<string>) => citar(c.incidentes.filter((i) => refs.has(i.id)))

/** Qué corta un plan, en frases. */
export function consecuencias(e: Escenario, impacto: Impacto): string[] {
  const { incomunicados, cuentas, sinInicioDeSesion } = impacto
  return [
    ...(sinInicioDeSesion ? ['Mientras dure, nadie podrá iniciar sesión con su cuenta del dominio.'] : []),
    ...(incomunicados.length ? [`Se corta la comunicación con ${enumerar(incomunicados.map((x) => llamar(e, x)))}.`] : []),
    ...(cuentas.length ? [`${enumerar(cuentas)} ${cuentas.length === 1 ? 'tiene que cambiar su contraseña' : 'tienen que cambiar su contraseña'}.`] : []),
  ]
}

const enMinuscula = (s: string) => s[0].toLowerCase() + s.slice(1)
const listaDeMedidas = (e: Escenario, medidas: readonly Medida[]) => enumerar(medidas.map((m, i) => (i === 0 ? nombreMedida(e, m) : enMinuscula(nombreMedida(e, m)))))

function siAplico(c: ConGrafo, medidas: Medida[]): Respuesta {
  const { escenario: e, punto } = c
  const actual = evaluar(e, punto)
  const r = evaluar(e, punto, medidas)
  const evita = actual.equipos.filter((x) => !r.equipos.includes(x))
  const titulo =
    actual.avances.length === 0
      ? 'Ahora mismo no hay ningún avance que cortar'
      : r.avances.length === 0
        ? `${listaDeMedidas(e, medidas)} ${medidas.length === 1 ? 'detiene' : 'detienen'} al atacante`
        : evita.length > 0
          ? `Lo frena, pero no lo detiene: aún puede llegar a ${enumerar(r.equipos.map((x) => llamar(e, x)))}`
          : `${listaDeMedidas(e, medidas)} no basta`
  const { minimo } = recomendar(e, punto)
  return {
    titulo,
    parrafos: [
      ...(evita.length ? [`Deja de poder llegar a ${enumerar(evita.map((x) => llamar(e, x)))}.`] : []),
      ...consecuencias(e, r.impacto),
      ...(r.avances.length > 0 && minimo.avances.length === 0 ? [`Para detenerlo del todo hace falta: ${enMinuscula(listaDeMedidas(e, minimo.medidas))}.`] : []),
    ],
    citas: citar(conocidos(c)),
    accion: { texto: 'Probarlo', a: { tipo: 'contencion', medidas } },
  }
}

function siCae(c: ConGrafo, equipos: string[]): Respuesta {
  const { escenario: e, punto } = c
  const nuevos = equipos.filter((x) => !punto.establecido.has(ejecuta(x, 'user')))
  if (nuevos.length === 0) return comoFue(c, equipos[0])
  const actual = evaluar(e, punto)
  const r = evaluar(e, situar(e, punto.momento, { descartados: c.descartados, tomados: nuevos }))
  const gana = r.equipos.filter((x) => !actual.equipos.includes(x))
  const dominio = r.dominio && !actual.dominio
  const nombre = enumerar(nuevos)
  return {
    titulo: gana.length || dominio ? `Si cae ${nombre}, el atacante gana terreno` : `Si cae ${nombre}, no gana nada que no tenga ya a su alcance`,
    parrafos: [
      ...(dominio ? ['Podría tomar el control del dominio.'] : []),
      ...(gana.length ? [`Podría llegar además a ${enumerar(gana.map((x) => llamar(e, x)))}.`] : []),
      ...(r.equipos.length && !gana.length ? [`Sigue pudiendo llegar a ${enumerar(r.equipos.map((x) => llamar(e, x)))}.`] : []),
      'Es una suposición: ningún incidente lo muestra.',
    ],
    citas: citar(conocidos(c)),
    accion: { texto: 'Probarlo', a: { tipo: 'contencion', medidas: [], tomados: nuevos } },
  }
}

function comoProtejo(c: ConGrafo, equipo: string): Respuesta {
  const { escenario: e, punto } = c
  if (punto.establecido.has(ejecuta(equipo, 'user'))) {
    const plan = recomendar(e, punto).minimo
    return {
      titulo: `${equipo} ya está en manos del atacante`,
      parrafos: ['No se puede proteger: hay que contenerlo.'],
      citas: queLoDemuestran(c, new Set(punto.conocidos.filter((i) => i.equipos.some((x) => x.nombre === equipo)).map((i) => i.id))),
      accion: { texto: 'Ver el plan', a: { tipo: 'contencion', medidas: plan.medidas } },
    }
  }
  const actual = evaluar(e, punto)
  if (!actual.equipos.includes(equipo)) {
    return { titulo: `Ahora mismo no puede llegar a ${equipo}`, parrafos: ['No se conoce ninguna ruta desde lo que tiene el atacante.'], citas: citar(conocidos(c)) }
  }
  const plan = proteger(e, punto, equipo)
  if (!plan) return { titulo: `Contener lo afectado no basta para proteger ${equipo}`, parrafos: ['Todas las rutas conocidas siguen abiertas.'], citas: citar(conocidos(c)) }
  return {
    titulo: `Para que no llegue a ${equipo}: ${enMinuscula(listaDeMedidas(e, plan.medidas))}`,
    parrafos: consecuencias(e, plan.impacto),
    citas: citar(conocidos(c)),
    accion: { texto: 'Probarlo', a: { tipo: 'contencion', medidas: plan.medidas } },
  }
}

function comoFue(c: ConGrafo, equipo: string): Respuesta {
  const { escenario: e, punto } = c
  if (!punto.establecido.has(ejecuta(equipo, 'user'))) return comoPodria(c, equipo)
  const pasos = comoLlego(punto, equipo)
  const cuando = primeraVez(e, punto.momento, { descartados: c.descartados }).get(ejecuta(equipo, 'user'))
  const refs = new Set(pasos.flatMap((p) => p.confirmaciones.map((x) => x.ref)))
  return {
    titulo: cuando === undefined ? `Lo que se sabe de ${equipo}` : `El atacante tiene ${equipo} desde las ${hora(cuando)}`,
    parrafos: pasos.length ? ['El recorrido que muestran los incidentes:'] : ['Los incidentes lo sitúan en el equipo, pero no muestran cómo entró.'],
    pasos: pasos.map(tituloPaso),
    citas: queLoDemuestran(c, refs),
    accion: { texto: 'Verlo en el grafo', a: { tipo: 'equipo', nombre: equipo } },
  }
}

function comoPodria(c: ConGrafo, equipo: string): Respuesta {
  const { escenario: e, punto } = c
  const actual = evaluar(e, punto)
  if (!actual.equipos.includes(equipo)) return comoProtejo(c, equipo)
  const plan = proteger(e, punto, equipo)
  return {
    titulo: `Aún no tiene ${equipo}, pero puede llegar`,
    parrafos: ['La ruta más corta que se conoce:'],
    pasos: camino(actual.alcance, ejecuta(equipo, 'user')).map(tituloPaso),
    citas: citar(conocidos(c)),
    accion: plan ? { texto: 'Cómo evitarlo', a: { tipo: 'contencion', medidas: plan.medidas } } : undefined,
  }
}

function queHago(c: ConGrafo): Respuesta {
  const { escenario: e, punto } = c
  const { minimo, completo } = recomendar(e, punto)
  if (minimo.medidas.length === 0) return { titulo: 'Ahora mismo no hay nada que contener', parrafos: [titular(e, punto, minimo).detalle], citas: citar(conocidos(c)) }
  return {
    titulo: listaDeMedidas(e, minimo.medidas),
    parrafos: [
      minimo.avances.length === 0 ? 'Es lo mínimo que lo detiene, según las rutas conocidas.' : `Es lo que más lo frena, pero aún podría llegar a ${enumerar(minimo.equipos.map((x) => llamar(e, x)))}.`,
      ...consecuencias(e, minimo.impacto),
      ...(completo ? [`Para quitarle todo lo que tiene: ${enMinuscula(listaDeMedidas(e, completo.medidas))}.`] : []),
    ],
    citas: citar(conocidos(c)),
    accion: { texto: 'Probarlo', a: { tipo: 'contencion', medidas: minimo.medidas } },
  }
}

function hastaDonde(c: ConGrafo): Respuesta {
  const { escenario: e, punto } = c
  const r: Resultado = evaluar(e, punto)
  if (r.equipos.length === 0) return { titulo: 'No se conoce ninguna forma de que llegue a más equipos', parrafos: [], citas: citar(conocidos(c)) }
  return {
    titulo: `Puede llegar a ${enumerar(r.equipos.map((x) => llamar(e, x)))}`,
    parrafos: [
      ...(r.dominio ? ['También puede tomar el control del dominio.'] : []),
      ...(r.activos.length ? [`Tendría acceso a: ${enumerar(r.activos.map((a) => enMinuscula(a.nombre)))}.`] : []),
      'Son rutas posibles, no hechos.',
    ],
    citas: citar(conocidos(c)),
    accion: { texto: 'Cómo evitarlo', a: { tipo: 'contencion', medidas: recomendar(e, punto).minimo.medidas } },
  }
}

function quePasa(c: Contexto): Respuesta {
  const lista = conocidos(c)
  if (!c.escenario || !c.punto) {
    return {
      titulo: `Hay ${lista.length} incidentes en estas capturas`,
      parrafos: ['Son pruebas sueltas, sin inventario de red: se puede investigar cada incidente, pero no calcular hasta dónde llega.'],
      citas: citar(lista.slice(0, 3)),
      accion: { texto: 'Ver los incidentes', a: { tipo: 'incidentes' } },
    }
  }
  const { titulo, detalle } = titular(c.escenario, c.punto, evaluar(c.escenario, c.punto))
  return { titulo, parrafos: [detalle], citas: citar(lista) }
}

function quePrimero(c: Contexto): Respuesta {
  const lista = conocidos(c)
  if (lista.length === 0) return { titulo: 'No hay ningún incidente que mirar', parrafos: [], citas: [] }
  const [i] = lista
  return {
    titulo: `Empieza por «${tituloIncidente(i)}»`,
    parrafos: [`Tiene la prioridad más alta de los ${lista.length} que se conocen: ${Math.round(i.puntuacion * 100)} sobre 100.`],
    citas: citar(lista.slice(1, 3)),
    accion: { texto: 'Abrir', a: { tipo: 'incidente', id: i.id } },
  }
}

function queCuentas(c: ConGrafo): Respuesta {
  const cuentas = cuentasRobadas(c.punto)
  const pasos = c.punto.probados.filter((p) => p.concluye.startsWith('creds:'))
  return {
    titulo: cuentas.length ? `Tiene la contraseña de ${enumerar(cuentas)}` : 'No consta que tenga ninguna contraseña',
    parrafos: [],
    citas: queLoDemuestran(c, new Set(pasos.flatMap((p) => p.confirmaciones.map((x) => x.ref)))),
    accion: cuentas.length ? { texto: 'Probar a cambiarlas', a: { tipo: 'contencion', medidas: cuentas.map((valor) => ({ tipo: 'cuenta', valor })) } } : undefined,
  }
}

function queNoVeo({ escenario: e, cobertura }: Contexto): Respuesta {
  const sinVigilar = (e?.equipos ?? []).filter((x) => x.interno && !x.vigilado).map((x) => x.nombre)
  const mudas = cobertura?.tecnicas.filter((t) => t.reglas > 0 && t.alertas === 0).length
  return {
    titulo: sinVigilar.length ? `Lo que pase en ${enumerar(sinVigilar)} no se ve` : 'Las técnicas sin regla no se ven',
    parrafos: [
      ...(sinVigilar.length ? ['Está en la red, pero no envía eventos.'] : []),
      ...(mudas ? [`Hay reglas para ${mudas} técnicas que no han saltado en ninguna captura, así que no están probadas con datos.`] : []),
    ],
    citas: [{ texto: 'Cobertura', a: { tipo: 'cobertura' } }],
  }
}

function meFio({ fiabilidad: f }: Contexto): Respuesta | undefined {
  if (!f) return undefined
  const [bajo, alto] = wilson(f.reales, f.campanas).map((x) => Math.round(x * 100))
  return {
    titulo: `De cada 100 incidentes, unos ${Math.round((f.reales / f.campanas) * 100)} son ataques bien identificados`,
    parrafos: [
      `Se revisaron a mano los ${f.campanas} incidentes de las capturas y ${f.reales} eran correctos. Con tan pocos casos, el valor real puede estar entre ${bajo} y ${alto}.`,
      'Las capturas son de laboratorio: en una red real habrá más actividad legítima.',
    ],
    citas: [{ texto: 'Cómo se midió', a: { tipo: 'evaluacion' } }],
  }
}

function laTecnica({ cobertura, catalogo }: Contexto, id: string): Respuesta | undefined {
  if (!cobertura) return undefined
  const t = cobertura.tecnicas.find((x) => x.id === id)
  const nombre = catalogo?.tecnicas[id]?.nombre
  if (catalogo && !nombre && !t) return { titulo: `${id} no está en la versión ${catalogo.version} de ATT&CK`, parrafos: [], citas: [{ texto: 'Matriz de ATT&CK', a: { tipo: 'cobertura' } }] }
  const quien = nombre ? `${id} (${nombre})` : id
  return {
    titulo: t ? (t.alertas > 0 ? `${quien} se ha visto en ${t.capturas} capturas` : `${quien} tiene reglas, pero no se ha visto`) : `${quien} no tiene ninguna regla`,
    parrafos: t ? [`${t.reglas} reglas cargadas, ${t.reglasVistas} han saltado y han dado ${t.alertas} alertas.`] : ['Si ocurre, este sistema no lo detecta.'],
    citas: [{ texto: `${id} en la cobertura`, a: { tipo: 'cobertura', tecnica: id } }],
  }
}

function delEquipo(c: Contexto, equipo: string): Respuesta {
  const suyos = conocidos(c).filter((i) => i.equipos.includes(equipo))
  if (c.escenario && c.punto) return comoFue({ ...c, escenario: c.escenario, punto: c.punto }, equipo)
  return { titulo: `${equipo} aparece en ${suyos.length === 1 ? 'un incidente' : `${suyos.length} incidentes`}`, parrafos: [], citas: citar(suyos.slice(0, 5)) }
}

/* --- Reconocer la pregunta ------------------------------------------------------------------------------------- */

const SIN_GRAFO: Respuesta = {
  titulo: 'Estas capturas no tienen inventario de red',
  parrafos: ['Sin él no se puede calcular hasta dónde llega el atacante ni probar medidas. Elige uno de los dos días de APT29.'],
  citas: [],
}

const AISLAR = /aisl|desconect|apag/
const CUENTA = /restablec|contrase|clave|resete|bloque|cambi/
const PARCHE = /parche|corrig|corregi|actualiz/

/** Las medidas que nombra la pregunta. Los equipos solo cuentan si se habla de aislar. */
function medidasDe(q: string, m: Menciones): Medida[] {
  return [
    ...(AISLAR.test(q) ? m.equipos.map((valor): Medida => ({ tipo: 'aislar', valor })) : []),
    ...(CUENTA.test(q) || AISLAR.test(q) ? m.cuentas.map((valor): Medida => ({ tipo: 'cuenta', valor })) : []),
    ...(PARCHE.test(q) ? m.cves.map((valor): Medida => ({ tipo: 'parche', valor })) : []),
  ]
}

/** Lo que pide una pregunta. Es una lista cerrada: lo que no encaje en ninguna no se contesta. */
export type Peticion =
  | { tipo: 'no_veo' | 'fiabilidad' | 'primero' | 'plan' | 'hasta_donde' | 'cuentas' | 'situacion' }
  | { tipo: 'tecnica'; tecnica: string }
  | { tipo: 'proteger' | 'podria' | 'equipo'; equipo: string }
  | { tipo: 'medidas'; medidas: Medida[] }
  | { tipo: 'si_cae'; equipos: string[] }

/** La pregunta sin tildes, sin signos y con los espacios justos. */
export const simplificar = (pregunta: string) => sinTildes(pregunta).replace(/[¿?¡!«»",;]/g, ' ').replace(/\s+/g, ' ').trim()

export function entender(pregunta: string, c: Contexto): Peticion | undefined {
  const q = simplificar(pregunta)
  if (q.length < 2) return undefined
  const m = menciones(q, c)
  const [equipo] = m.equipos

  if (/\b(que no|no se? ?ve|no veo|no estoy viendo|sin vigilar|ciegos?)\b/.test(q)) return { tipo: 'no_veo' }
  if (/\b(me fio|fiar|fiable|fiabilidad|falsos?|acierta|precision|se equivoca)\b/.test(q)) return { tipo: 'fiabilidad' }
  if (m.tecnica) return { tipo: 'tecnica', tecnica: m.tecnica }
  if (/\b(proteg|proteje|protej|evit|imped)/.test(q) && equipo) return { tipo: 'proteger', equipo }
  const medidas = medidasDe(q, m)
  if (medidas.length > 0) return { tipo: 'medidas', medidas }
  if (/\b(cae|cayera|toma|tomara|tuviera|comprometen?|pierdo)\b/.test(q) && /\b(si|supon)/.test(q) && equipo) return { tipo: 'si_cae', equipos: m.equipos }
  if (/\b(primero|prioridad|prioritario|urgente|mas (grave|importante)|empiezo|empezar)\b/.test(q)) return { tipo: 'primero' }
  if (/\b(que hago|que hacer|recomiend|recomend|mitig|lo paro|pararlo|freno|frenarlo|detengo|contengo|contener|contencion|plan)/.test(q)) return { tipo: 'plan' }
  if (/\b(puede|podria|pudo)\b.*\b(llegar|entrar|saltar|alcanzar|tomar)\b/.test(q) && equipo) return { tipo: 'podria', equipo }
  if (/\b(hasta donde|que puede|al alcance|siguiente|proximo|a donde|le queda)\b/.test(q)) return { tipo: 'hasta_donde' }
  if (equipo) return { tipo: 'equipo', equipo }
  if (/\b(cuentas?|contrasenas?|credenciales?|claves?)\b/.test(q)) return { tipo: 'cuentas' }
  if (/\b(que (esta )?(pasa|pasando|ocurre|ha pasado|paso)|resumen|situacion|como (va|estamos)|cuantos)\b/.test(q)) return { tipo: 'situacion' }
  return undefined
}

/** La respuesta calculada, o `undefined` si faltan los datos que necesita (la cobertura o la fiabilidad). */
export function contestar(p: Peticion, c: Contexto): Respuesta | undefined {
  const g = c.escenario && c.punto ? (c as ConGrafo) : undefined
  /** Responde con el grafo o explica por qué no se puede. */
  const con = (f: (g: ConGrafo) => Respuesta) => (g ? f(g) : SIN_GRAFO)
  switch (p.tipo) {
    case 'no_veo': return queNoVeo(c)
    case 'fiabilidad': return meFio(c)
    case 'primero': return quePrimero(c)
    case 'plan': return con(queHago)
    case 'hasta_donde': return con(hastaDonde)
    case 'cuentas': return con(queCuentas)
    case 'situacion': return quePasa(c)
    case 'tecnica': return laTecnica(c, p.tecnica)
    case 'proteger': return con((x) => comoProtejo(x, p.equipo))
    case 'podria': return con((x) => comoPodria(x, p.equipo))
    case 'equipo': return delEquipo(c, p.equipo)
    case 'medidas': return con((x) => siAplico(x, p.medidas))
    case 'si_cae': return con((x) => siCae(x, p.equipos))
  }
}

export function responder(pregunta: string, c: Contexto): Respuesta | undefined {
  const p = entender(pregunta, c)
  return p && contestar(p, c)
}

/** Preguntas que tienen respuesta ahora mismo, para enseñar qué se puede preguntar. */
export function ejemplos(c: Contexto): string[] {
  if (!c.escenario || !c.punto) return ['¿Qué está pasando?', '¿Qué miro primero?', '¿Qué no estoy viendo?', ...(c.fiabilidad ? ['¿Me fío de los incidentes?'] : [])]
  const suyos = tomados(c.escenario, c.punto)
  const [cercano] = evaluar(c.escenario, c.punto).equipos
  return [
    '¿Qué está pasando?',
    ...(suyos.length ? [`¿Cómo llegó a ${suyos[0].nombre}?`, `¿Y si aíslo ${suyos[suyos.length - 1].nombre}?`] : []),
    ...(cercano ? [`¿Cómo protejo ${cercano}?`] : []),
    '¿Qué hago ahora?',
    '¿Qué no estoy viendo?',
  ]
}
