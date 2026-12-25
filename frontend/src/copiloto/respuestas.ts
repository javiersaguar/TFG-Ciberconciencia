/**
 * Las respuestas del Copiloto: junta los hechos que se han visto con lo que deduce el razonador
 * (`dominio/preguntas.ts`) y lo reparte en los bloques. Función pura: la misma pregunta con los mismos datos da siempre
 * lo mismo.
 */
import { saltoDe } from '@/dominio/actividad'
import { CERCANOS, parecidos, queBuscar, reglasDe, usoDe } from '@/dominio/amenazas'
import { ejecuta } from '@/dominio/escenario'
import { NOMBRE_ETAPA, type Incidente } from '@/dominio/incidente'
import { NOMBRE_PATRON, QUE_ES, tituloIncidente } from '@/dominio/patrones'
import { contestar, ejemplos, type Peticion, type Respuesta } from '@/dominio/preguntas'
import { evaluar } from '@/dominio/plan'
import { primeraVez, tomados } from '@/dominio/situacion'
import { enumerar, hora, horaCorta, miles, tramo } from '@/dominio/texto'
import type { Extra } from '@/estado/caso'
import { titularActor } from '@/paginas/inteligencia/titular'

import { enlaceDe, enlaceDestino } from './contexto'
import { reconocer } from './intenciones'
import type { Bloque, Cita, ContextoCopiloto, Evidencia, Fragmento, FragmentoTexto } from './tipos'

const DIA_MS = 86_400_000

/* --- Citas ----------------------------------------------------------------------------------------------------- */

const cita = (e: Evidencia): Cita => ({ id: e.id, etiqueta: e.tipo === 'incidente' ? e.titulo : `${e.cuando} ${e.equipos.join(' → ')}: ${e.titulo}`, enlace: e.enlace })
/** La búsqueda que repite una cuenta. */
const busqueda = (c: ContextoCopiloto, etiqueta: string, ruta: string, extra?: Extra): Cita => ({ id: `filtro:${c.caso}:${etiqueta}`, etiqueta, enlace: enlaceDe(c, ruta, extra) })

const aviso = (texto: string): Fragmento => ({ tipo: 'aviso', texto })
const ir = (c: ContextoCopiloto, etiqueta: string, ruta: string, extra?: Extra): Fragmento => ({ tipo: 'remision', etiqueta, a: enlaceDe(c, ruta, extra) })
/** Un fragmento solo si hace falta. */
const si = (hace: unknown, f: () => Fragmento): Fragmento[] => (hace ? [f()] : [])
const enFrase = (texto: string) => (/[.!?]$/.test(texto) ? texto : `${texto}.`)
const sinDatos = (c: ContextoCopiloto) => aviso(`No hay nada de eso en ${c.nombre}${c.hora ? ` hasta las ${c.hora}` : ''}.`)

/* --- Lo que se ha visto ------------------------------------------------------------------------------------------- */

const de = (c: ContextoCopiloto, tipo: Evidencia['tipo']) => c.evidencias.filter((e) => e.tipo === tipo)

/** Los hechos más graves de una lista, por hora. Los que se repiten salen una vez. */
export function hechosGraves(lista: readonly Evidencia[], cuantos = 5): FragmentoTexto[] {
  const juntos = new Map<string, Evidencia[]>()
  for (const e of [...lista].sort((a, b) => a.en - b.en)) {
    if (e.tipo !== 'hecho' && e.tipo !== 'paso') continue
    const clave = `${e.equipos.join()}|${e.titulo}`
    juntos.set(clave, [...(juntos.get(clave) ?? []), e])
  }
  return [...juntos.values()]
    .sort((a, b) => (b[0].peso ?? 0) - (a[0].peso ?? 0) || a[0].en - b[0].en)
    .slice(0, cuantos)
    .sort((a, b) => a[0].en - b[0].en)
    .map((veces) => ({
      tipo: 'texto',
      bloque: 'hechos',
      cuando: veces[0].cuando,
      equipo: veces[0].equipos[0],
      texto: `${veces[0].titulo}${veces.length > 1 ? `, ${veces.length} veces` : ''}.`,
      citas: [cita(veces[0])],
    }))
}

/** «262 alertas de 41 reglas, de 07:50:54 a 08:29:10.» */
function cuentaAlertas(c: ContextoCopiloto, lista: readonly Evidencia[], ambito: string, extra: Extra): Fragmento[] {
  if (lista.length === 0) return []
  const orden = [...lista].sort((a, b) => a.en - b.en)
  const reglas = new Map<string, number>()
  for (const e of orden) reglas.set(e.titulo, (reglas.get(e.titulo) ?? 0) + 1)
  const [regla, veces] = [...reglas].sort((a, b) => b[1] - a[1])[0]
  const cuantas = orden.length === 1 ? 'Una alerta' : `${miles(orden.length)} alertas`
  const deReglas = reglas.size === 1 ? `de la regla «${regla}»` : `de ${reglas.size} reglas`
  return [{
    tipo: 'texto',
    bloque: 'hechos',
    texto: `${cuantas}${ambito} ${deReglas}, ${orden[0].cuando === orden[orden.length - 1].cuando ? `a las ${orden[0].cuando}` : `de ${orden[0].cuando} a ${orden[orden.length - 1].cuando}`}.${reglas.size > 1 && veces > 4 ? ` La que más se repite es «${regla}», ${miles(veces)} veces.` : ''}`,
    citas: [busqueda(c, `Alertas${ambito || ` de ${c.nombre}`}`, '/cronologia', extra)],
  }]
}

const conexionesDe = (c: ContextoCopiloto, i: Incidente) => {
  const incidente = c.razonador.escenario?.incidentes.find((x) => x.id === i.id)
  if (!incidente) return []
  return de(c, 'conexion').filter((e) => saltoDe({ en: e.en, origen: e.equipos[0], destino: e.equipos[1], puerto: 0, servicio: '', usuario: null, proceso: null }, [incidente]))
}

/* --- Lo que se deduce ------------------------------------------------------------------------------------------------ */

/** Una respuesta del razonador, con sus citas. Si no apunta a ningún registro, cita la lista en la que ha mirado. */
function deducir(c: ContextoCopiloto, r: Respuesta | undefined, bloque: Bloque = 'inferencias'): Fragmento[] {
  if (!r) return []
  const propias = r.citas.map((x): Cita => {
    const id = x.a.tipo === 'incidente' ? `incidente:${x.a.id}` : `filtro:${c.caso}:${x.texto}`
    return { id, etiqueta: x.texto, enlace: enlaceDestino(c, x.a) }
  })
  // Si se apoya en todos los incidentes que se conocen, basta con citar la lista.
  const conocidos = de(c, 'incidente')
  const todos = propias.length > 3 && conocidos.every((e) => propias.some((x) => x.id === e.id))
  const citas = todos ? [busqueda(c, `Los ${conocidos.length} incidentes de ${c.nombre}`, '/incidentes')] : propias
  return [
    { tipo: 'texto', bloque, texto: enFrase(r.titulo), detalle: r.parrafos.length ? r.parrafos : undefined, pasos: r.pasos?.length ? r.pasos : undefined, citas: citas.length ? citas : [busqueda(c, `Incidentes de ${c.nombre}`, '/incidentes')] },
    ...si(r.accion, () => ({ tipo: 'remision', etiqueta: r.accion!.texto, a: enlaceDestino(c, r.accion!.a) })),
  ]
}

/** Las señales, con su motivo. */
const vigilar = (c: ContextoCopiloto, equipo?: string): Fragmento[] =>
  c.senales.filter((s) => !equipo || s.equipo === equipo).map((s): Fragmento => ({ tipo: 'texto', bloque: 'senales', texto: `${s.titulo}.`, detalle: [s.porque], citas: s.citas }))

/* --- Respuestas ---------------------------------------------------------------------------------------------------------- */

function sobreIncidente(c: ContextoCopiloto, i: Incidente): Fragmento[] {
  const id = `incidente:${i.id}`
  const hechos = [...c.evidencias, ...c.ajenas].filter((e) => e.tipo === 'hecho' && e.incidentes.includes(i.id))
  const etapas = i.etapas.map((e) => NOMBRE_ETAPA[e] ?? e)
  return [
    ...hechosGraves(hechos, 6),
    {
      tipo: 'texto',
      bloque: 'inferencias',
      texto: `${tituloIncidente(i)}. ${QUE_ES[i.patron]}`,
      detalle: [
        ...(etapas.length ? [`${etapas.length === 1 ? 'Se ha reconocido una etapa' : `Se han reconocido ${etapas.length} etapas`}: ${enumerar(etapas)}.`] : []),
        `Prioridad ${Math.round(i.puntuacion * 100)} sobre 100.`,
      ],
      citas: [{ id, etiqueta: tituloIncidente(i), enlace: enlaceDe(c, '/incidentes', { id: i.id }) }],
    },
    ir(c, 'Abrir el incidente', '/incidentes', { id: i.id }),
    ir(c, 'Ver su plan', '/respuesta', { id: i.id, ...(i.captura === c.razonador.escenario?.captura ? {} : { caso: 'todas' }) }),
  ]
}

/** El elegido en la página; si no hay, el de más prioridad. Nunca otro en su lugar. */
function explicar(c: ContextoCopiloto): Fragmento[] {
  if (c.simulacion) return situacion(c)
  const elegido = c.seleccion?.tipo === 'incidente' ? c.seleccion.id : undefined
  const i = c.incidentes.find((x) => (elegido ? x.id === elegido : c.razonador.incidentes.includes(x)))
  return i ? sobreIncidente(c, i) : [sinDatos(c)]
}

function incidentes(c: ContextoCopiloto, equipo?: string): Fragmento[] {
  if (c.simulacion) {
    const patrones = de(c, 'paso').filter((e) => e.incidentes.length && (!equipo || e.equipos.includes(equipo)))
    return patrones.length
      ? patrones.map((e): Fragmento => ({ tipo: 'texto', bloque: 'inferencias', cuando: e.cuando, equipo: e.equipos[0], texto: `${NOMBRE_PATRON[e.incidentes[0] as keyof typeof NOMBRE_PATRON] ?? e.incidentes[0]}.`, citas: [cita(e)] }))
      : [sinDatos(c)]
  }
  const suyos = de(c, 'incidente').filter((e) => !equipo || e.equipos.includes(equipo))
  if (suyos.length === 0) return [sinDatos(c)]
  const puntos = new Map(c.incidentes.map((i) => [`incidente:${i.id}`, Math.round(i.puntuacion * 100)]))
  return [
    ...suyos.map((e): Fragmento => ({ tipo: 'texto', bloque: 'inferencias', cuando: e.cuando.slice(0, 8), texto: `${e.titulo}, prioridad ${puntos.get(e.id)}.`, citas: [cita(e)] })),
    ir(c, 'Todas las capturas', '/incidentes', { caso: 'todas' }),
  ]
}

function lateral(c: ContextoCopiloto, equipo?: string): Fragmento[] {
  if (c.simulacion) return porTactica(c, 'lateral-movement', equipo)
  const saltos = c.razonador.incidentes.filter((i) => i.patron === 'P2' && c.evidencias.some((e) => e.id === `incidente:${i.id}`) && (!equipo || i.equipos.includes(equipo)))
  const todas = de(c, 'conexion').filter((e) => !equipo || e.equipos.includes(equipo))
  const explicadas = new Set<string>()
  const deducidos = saltos.flatMap((i): Fragmento[] => {
    const suyas = conexionesDe(c, i)
    for (const e of suyas) explicadas.add(e.id)
    const servicios = new Map<string, number>()
    for (const e of suyas) servicios.set(e.titulo.split(',')[0], (servicios.get(e.titulo.split(',')[0]) ?? 0) + 1)
    return [{
      tipo: 'texto',
      bloque: 'inferencias',
      texto: `De ${i.equipos[0]} a ${i.equipos[1]}, de ${tramo(i.desde, i.hasta)}.`,
      detalle: suyas.length ? [`${suyas.length === 1 ? 'Una conexión' : `${suyas.length} conexiones`} por ${enumerar([...servicios.keys()])}.`] : undefined,
      citas: [{ id: `incidente:${i.id}`, etiqueta: tituloIncidente(i), enlace: enlaceDe(c, '/incidentes', { id: i.id }) }, ...suyas.slice(0, 1).map(cita)],
    }]
  })
  const otras = todas.filter((e) => !explicadas.has(e.id))
  return [
    ...hechosGraves(c.evidencias.filter((e) => e.tipo === 'hecho' && e.tacticas.includes('lateral') && (!equipo || e.equipos.includes(equipo))), 4),
    ...si(otras.length, () => ({
      tipo: 'texto',
      bloque: 'hechos',
      texto: `${otras.length === 1 ? 'Otra conexión' : `Otras ${otras.length} conexiones`} de administración remota no ${otras.length === 1 ? 'forma' : 'forman'} parte de ningún salto.`,
      citas: [busqueda(c, 'Conexiones entre equipos', '/cronologia'), cita(otras[0])],
    })),
    ...(deducidos.length ? deducidos : [aviso(`Ningún incidente muestra un salto${equipo ? ` en ${equipo}` : ' entre equipos'}${c.hora ? ` hasta las ${c.hora}` : ''}.`)]),
    ir(c, 'Ver en el grafo', '/ataque'),
  ]
}

function activos(c: ContextoCopiloto): Fragmento[] {
  const lista = c.evidencias.filter((e) => e.tipo === 'alerta' || e.tipo === 'paso')
  const cuenta = c.equipos.map((equipo) => ({ equipo, n: lista.filter((e) => e.equipos.includes(equipo)).length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n)
  if (cuenta.length === 0) return [sinDatos(c)]
  const cosa = c.simulacion ? 'pasos' : 'alertas'
  const [primero, ...resto] = cuenta
  const citar = (equipo: string) => (c.simulacion ? cita(lista.find((e) => e.equipos.includes(equipo))!) : busqueda(c, `Alertas en ${equipo}`, '/cronologia', { equipo }))
  return [{
    tipo: 'texto',
    bloque: 'hechos',
    texto: `${primero.equipo} es el que más tiene: ${miles(primero.n)} de ${miles(lista.length)} ${cosa}.`,
    detalle: resto.length ? [`Después, ${enumerar(resto.slice(0, 4).map((x) => `${x.equipo} con ${miles(x.n)}`))}.`] : undefined,
    citas: cuenta.slice(0, 3).map((x) => citar(x.equipo)),
  }]
}

function rango(c: ContextoCopiloto, desde: number, hasta: number, equipo?: string): Fragmento[] {
  const enElDia = (e: Evidencia) => (c.simulacion ? diaDeTexto(e.cuando) : e.en % DIA_MS)
  // El final incluye su segundo entero.
  const dentro = c.evidencias.filter((e) => e.tipo !== 'incidente' && (!equipo || e.equipos.includes(equipo)) && enElDia(e) >= desde && enElDia(e) <= hasta + 999)
  const [a, b] = [hora(desde), hora(hasta)]
  const donde = equipo ? ` en ${equipo}` : ''
  if (dentro.length === 0) return [aviso(`No hay nada${donde} de ${a} a ${b}.`)]
  const conexiones = dentro.filter((e) => e.tipo === 'conexion')
  return [
    ...hechosGraves(dentro, 6),
    ...cuentaAlertas(c, dentro.filter((e) => e.tipo === 'alerta'), donde, { equipo, desde: a, hasta: b }),
    ...si(conexiones.length, () => ({ tipo: 'texto', bloque: 'hechos', texto: `${conexiones.length === 1 ? 'Una conexión' : `${conexiones.length} conexiones`} de administración remota.`, citas: [cita(conexiones[0])] })),
    ...(equipo ? vigilar(c, equipo) : []),
    ...(c.simulacion ? [] : [ir(c, 'Ver en la cronología', '/cronologia', { equipo, desde: a, hasta: b })]),
  ]
}
/** `10:11` o `10:11:30`, en milisegundos del día. */
const diaDeTexto = (texto: string) => {
  const [h, m, s = 0] = texto.split(':').map(Number)
  return ((h * 60 + m) * 60 + s) * 1000
}

function porTactica(c: ContextoCopiloto, tactica: string, equipo?: string): Fragmento[] {
  const pasos = c.evidencias.filter((e) => e.tacticas.includes(tactica) && (!equipo || e.equipos.includes(equipo)))
  return pasos.length ? hechosGraves(pasos, 6) : [sinDatos(c)]
}

function sobreEquipo(c: ContextoCopiloto, equipo: string): Fragmento[] {
  const suyas = c.evidencias.filter((e) => e.equipos.includes(equipo))
  const hechos = hechosGraves(suyas, 5)
  const alertas = cuentaAlertas(c, suyas.filter((e) => e.tipo === 'alerta'), ` en ${equipo}`, { equipo })
  const deduccion = c.simulacion ? [] : deducir(c, contestar({ tipo: 'equipo', equipo }, c.razonador))
  if (hechos.length + alertas.length + deduccion.length === 0) return [sinDatos(c)]
  return [...hechos, ...alertas, ...deduccion, ...vigilar(c, equipo)]
}

/** Primero la ruta; los hechos, solo los de entrar en ese equipo. */
function camino(c: ContextoCopiloto, equipo: string): Fragmento[] {
  if (c.simulacion) return sobreEquipo(c, equipo)
  return [...deducir(c, contestar({ tipo: 'equipo', equipo }, c.razonador)), ...hechosGraves(c.evidencias.filter((e) => e.tipo === 'hecho' && e.equipos.includes(equipo) && e.tacticas.includes('lateral')), 3)]
}

function tecnica(c: ContextoCopiloto, id: string): Fragmento[] {
  const suyas = c.evidencias.filter((e) => e.tecnicas.some((t) => t === id || t.startsWith(`${id}.`)))
  const equipos = [...new Set(suyas.filter((e) => e.tipo === 'alerta').flatMap((e) => e.equipos))]
  return [
    ...(c.simulacion ? hechosGraves(suyas, 6) : cuentaAlertas(c, suyas.filter((e) => e.tipo === 'alerta'), ` con ${id} en ${enumerar(equipos)}`, { buscar: id })),
    ...(suyas.length === 0 ? [aviso(`${id} no aparece en ${c.nombre}${c.hora ? ` hasta las ${c.hora}` : ''}.`)] : []),
    ...(c.simulacion ? [] : deducir(c, contestar({ tipo: 'tecnica', tecnica: id }, c.razonador))),
  ]
}

function credenciales(c: ContextoCopiloto): Fragmento[] {
  if (c.simulacion) return porTactica(c, 'credential-access')
  return [...hechosGraves(c.evidencias.filter((e) => e.tipo === 'hecho' && e.tacticas.includes('credenciales')), 4), ...deducir(c, contestar({ tipo: 'cuentas' }, c.razonador))]
}

function situacion(c: ContextoCopiloto): Fragmento[] {
  if (c.simulacion) {
    const { plan } = c.simulacion
    const pasos = de(c, 'paso')
    return [
      ...hechosGraves([...pasos].sort((a, b) => b.en - a.en).slice(0, 4)),
      { tipo: 'texto', bloque: 'inferencias', texto: plan.deducido[0] ?? enFrase(plan.titulo), detalle: plan.deducido.length > 1 ? plan.deducido.slice(1) : undefined, citas: pasos.slice(-2).map(cita) },
      ir(c, 'Ver el plan', '/respuesta'),
    ]
  }
  const hechos = c.evidencias.filter((e) => e.tipo === 'hecho')
  return [
    ...deducir(c, contestar({ tipo: 'situacion' }, c.razonador)),
    ...hechosGraves(hechos, 4),
    ...cuentaAlertas(c, de(c, 'alerta'), '', {}),
    ...c.senales.map((s): Fragmento => ({ tipo: 'texto', bloque: 'senales', texto: `${s.titulo}.`, citas: s.citas.slice(0, 1) })),
    ir(c, 'Ver el plan', '/respuesta'),
  ]
}

function plan(c: ContextoCopiloto): Fragmento[] {
  if (!c.simulacion) return [...deducir(c, contestar({ tipo: 'plan' }, c.razonador), 'recomendaciones'), ir(c, 'Ver el plan', '/respuesta')]
  const acciones = c.simulacion.plan.acciones.slice(0, 3)
  const ultima = de(c, 'paso').at(-1)
  if (!acciones.length || !ultima) return [sinDatos(c)]
  return [
    ...acciones.map((a): Fragmento => ({ tipo: 'texto', bloque: 'recomendaciones', texto: enFrase(a.titulo), detalle: a.porque.slice(0, 1).map((p) => enFrase(p.texto)), citas: [cita(ultima)] })),
    ir(c, 'Ver el plan', '/respuesta'),
  ]
}

/** A qué grupo conocido se parece lo visto, o cuánto se parece a uno. Nunca que haya sido él. */
function atacante(c: ContextoCopiloto, pedido?: string): Fragmento[] {
  if (c.simulacion) return [aviso(`${c.nombre} sufre un ataque inventado: compararlo con grupos reales no diría nada.`)]
  if (!c.amenazas) return [aviso('Todavía se están leyendo los grupos conocidos. Pregunta otra vez en un momento.')]
  const vistas = new Set(de(c, 'alerta').flatMap((e) => e.tecnicas))
  if (vistas.size === 0) return [sinDatos(c)]
  const { grupos } = c.amenazas
  const uso = usoDe(grupos)
  const orden = parecidos(grupos, uso, vistas)
  const elegido = orden.find((p) => p.grupo.id === pedido)
  const { titulo, detalle } = titularActor(orden, elegido, vistas.size)
  const otros = orden.slice(0, 3).filter((p) => p !== (elegido ?? orden[0]))
  const { cobertura, catalogo } = c.razonador
  const pistas = cobertura && catalogo ? queBuscar(orden, uso, vistas, reglasDe(cobertura), catalogo).slice(0, 3) : []
  return [
    {
      tipo: 'texto',
      bloque: 'inferencias',
      texto: `${titulo}.`,
      detalle: [detalle, `${elegido && elegido !== orden[0] ? 'Se parecen más' : 'Le siguen'} ${enumerar(otros.map((p) => `${p.grupo.nombre} (${p.comunes.length})`))}. Cuentan más las técnicas que usan pocos grupos.`],
      citas: [busqueda(c, 'Grupos por parecido', '/inteligencia', { actor: elegido?.grupo.id })],
    },
    ...si(pistas.length, () => ({
      tipo: 'texto',
      bloque: 'senales',
      texto: `Los ${CERCANOS} que más se parecen suelen usar también ${enumerar(pistas.map((p) => `${catalogo!.tecnicas[p.tecnica].nombre} (${p.tecnica})`))}, y aquí no se han visto.`,
      citas: [busqueda(c, 'Qué buscar', '/inteligencia', { ver: 'buscar' })],
    })),
    ir(c, 'Ver los grupos', '/inteligencia', { actor: elegido?.grupo.id }),
  ]
}

/** Lo que solo sabe contestar el razonador. La simulación no lo tiene: se dice, y se lleva a donde se puede probar. */
function razonar(c: ContextoCopiloto, p: Peticion): Fragmento[] {
  switch (p.tipo) {
    case 'equipo': return sobreEquipo(c, p.equipo)
    case 'tecnica': return tecnica(c, p.tecnica)
    case 'cuentas': return credenciales(c)
    case 'situacion': return situacion(c)
    case 'plan': return plan(c)
  }
  if (c.simulacion) {
    const ultima = de(c, 'paso').at(-1)
    const ruta = c.simulacion.plan.deducido.at(-1)
    if ((p.tipo === 'hasta_donde' || p.tipo === 'podria') && ruta && ultima) return [{ tipo: 'texto', bloque: 'inferencias', texto: ruta, citas: [cita(ultima)] }, ir(c, 'Ver en la red', '/conciencia')]
    if (p.tipo === 'primero') return plan(c)
    if (p.tipo === 'medidas' || p.tipo === 'proteger' || p.tipo === 'si_cae') return [aviso('En la simulación las medidas se prueban en la red: aplícalas allí y mira cómo cambia el ataque.'), ir(c, 'Probar en la red', '/conciencia')]
    return [aviso(`${c.nombre} es una simulación: esa pregunta solo tiene respuesta con las capturas reales.`)]
  }
  const r = contestar(p, c.razonador)
  return r ? deducir(c, r) : [sinDatos(c)]
}

/** La ayuda: qué se puede preguntar, por temas. */
const ayuda = (c: ContextoCopiloto): Fragmento[] => [
  ...temas(c).map(({ tema, preguntas }) => aviso(`${tema}: ${enumerar(preguntas.map((x) => `«${x}»`))}.`)),
  aviso(`Contesto con reglas sobre los datos de ${c.nombre}, sin ningún modelo de lenguaje.`),
]

/** Decide qué se pregunta y arma la respuesta. */
export function responderLocal(pregunta: string, c: ContextoCopiloto): Fragmento[] {
  const i = reconocer(pregunta, c)
  if (c.simulacion && i.id !== 'ayuda' && de(c, 'paso').length === 0) return [aviso(`En ${c.nombre} no ha ocurrido nada todavía. Pon en marcha la simulación en la red.`), ir(c, 'Ir a la red', '/conciencia')]
  switch (i.id) {
    case 'ayuda': return ayuda(c)
    case 'senales': {
      const lista = vigilar(c)
      return lista.length ? [...lista, ...c.senales.slice(0, 2).map((s): Fragmento => ({ tipo: 'remision', etiqueta: s.vigilar.texto, a: s.vigilar.a }))] : [aviso(`Con los umbrales de ahora no hay nada que vigilar en ${c.nombre}${c.hora ? ` hasta las ${c.hora}` : ''}.`)]
    }
    case 'activos': return activos(c)
    case 'explicar': return explicar(c)
    case 'incidentes': return incidentes(c, i.equipo)
    case 'lateral': return lateral(c, i.equipo)
    case 'camino': return camino(c, i.equipo)
    case 'rango': return rango(c, i.desde, i.hasta, i.equipo)
    case 'atacante': return atacante(c, i.grupo)
    case 'razonar': return razonar(c, i.peticion)
    case 'desconocida': return [aviso(`No sé contestar a eso con los datos de ${c.nombre}. Prueba con el nombre de un equipo, una técnica o «ayuda».`)]
  }
}

/** Cómo está el caso, en dos frases: lo primero que se lee al abrir el Copiloto. */
export function resumenDelCaso(c: ContextoCopiloto): { titulo: string; detalle?: string } {
  if (c.simulacion) {
    if (de(c, 'paso').length === 0) return { titulo: 'La simulación no ha empezado', detalle: 'Ponla en marcha en la red y pregunta aquí por lo que vaya pasando.' }
    const [titulo, ...resto] = c.simulacion.plan.deducido
    return { titulo: titulo ?? c.simulacion.plan.titulo, detalle: resto[0] }
  }
  const r = contestar({ tipo: 'situacion' }, c.razonador)
  return { titulo: r?.titulo ?? c.nombre, detalle: r?.parrafos[0] }
}

export interface Tema {
  tema: string
  preguntas: string[]
}

/** Todo lo que se puede preguntar ahora mismo, por temas y con los nombres de este caso. */
export function temas(c: ContextoCopiloto): Tema[] {
  const { escenario: e, punto } = c.razonador
  if (!e || !punto) {
    const equipo = de(c, 'paso').at(-1)?.equipos[0]
    return [
      { tema: 'Qué pasó', preguntas: ['¿Qué está pasando?', ...(equipo ? [`¿Qué pasó en ${equipo}?`] : []), '¿Hubo movimiento lateral?', '¿Robaron credenciales?'] },
      { tema: 'Qué hacer', preguntas: ['¿Qué hago ahora?', '¿Hasta dónde puede llegar?', '¿Qué debería vigilar?'] },
    ]
  }
  // Del primero al último: el orden en que cayeron.
  const cuando = primeraVez(e, punto.momento, { descartados: c.razonador.descartados })
  const suyos = tomados(e, punto).map((x) => x.nombre).sort((a, b) => (cuando.get(ejecuta(a, 'user')) ?? 0) - (cuando.get(ejecuta(b, 'user')) ?? 0))
  const [cercano] = evaluar(e, punto).equipos
  const libre = c.equipos.find((x) => !suyos.includes(x) && x !== cercano)
  const ultimo = suyos.at(-1)
  const primero = c.razonador.incidentes.find((i) => i.equipos.includes(suyos[0]))
  return [
    {
      tema: 'Qué pasó',
      preguntas: [
        '¿Qué está pasando?',
        ...(primero ? [`¿Qué pasó en ${suyos[0]}?`, `¿Qué pasó en ${suyos[0]} entre ${horaCorta(primero.desde)} y ${horaCorta(primero.hasta + 60_000)}?`] : []),
        c.seleccion?.tipo === 'incidente' ? 'Explícame este incidente' : 'Explícame el incidente prioritario',
        '¿Qué incidentes hay?',
      ],
    },
    { tema: 'El atacante', preguntas: [...(ultimo ? [`¿Cómo llegó a ${ultimo}?`] : []), '¿Hasta dónde puede llegar?', '¿Hubo movimiento lateral?', '¿Qué cuentas tiene?', ...(c.amenazas ? ['¿A quién se parece?'] : [])] },
    { tema: 'Qué hacer', preguntas: ['¿Qué hago ahora?', ...(ultimo ? [`¿Y si aíslo ${ultimo}?`] : []), ...(cercano ? [`¿Cómo protejo ${cercano}?`] : []), ...(libre ? [`¿Y si cae ${libre}?`] : [])] },
    { tema: 'La detección', preguntas: ['¿Qué debería vigilar?', '¿Qué no estoy viendo?', 'T1003.001', '¿Me fío de los incidentes?', '¿Qué equipos tienen más alertas?'] },
  ]
}

const DE_LA_PAGINA: Record<string, string[]> = {
  '/incidentes': ['Explícame este incidente', '¿Me fío de los incidentes?'],
  '/alertas': ['¿Qué equipos tienen más alertas?'],
  '/cronologia': ['¿Qué equipos tienen más alertas?'],
  '/ataque': ['¿Hubo movimiento lateral?', '¿Qué cuentas tiene?'],
  '/attack': ['T1003.001', '¿Qué no estoy viendo?'],
  '/inteligencia': ['¿A quién se parece?'],
}

/** Las preguntas que tienen más sentido en la página en la que se está. */
export function sugerencias(c: ContextoCopiloto, pathname: string): string[] {
  if (c.simulacion) return de(c, 'paso').length ? ['¿Qué está pasando?', '¿Qué hago ahora?', '¿Hasta dónde puede llegar?', '¿Qué debería vigilar?'] : ['¿Qué está pasando?', 'Ayuda']
  const elegido = c.seleccion?.tipo === 'incidente' ? ['Explícame este incidente'] : []
  return [...new Set([...elegido, ...(DE_LA_PAGINA[pathname] ?? []), ...(c.senales.length ? ['¿Qué debería vigilar?'] : []), ...ejemplos(c.razonador)])].slice(0, 6)
}
