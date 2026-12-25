/**
 * Reúne lo que el Copiloto puede citar: de una captura real, en el momento que se mira, o de la simulación, en su
 * instante. Nunca mezcla dos casos.
 */
import type { Actividad } from '@/dominio/actividad'
import type { Escenario } from '@/dominio/escenario'
import { contar } from '@/dominio/historia'
import type { Evidencia as Pruebas, Incidente } from '@/dominio/incidente'
import { tituloIncidente } from '@/dominio/patrones'
import type { Destino } from '@/dominio/preguntas'
import type { Punto } from '@/dominio/razonador'
import { hora, tramo } from '@/dominio/texto'
import { CASOS, enlaceA, type Extra, type IdCaso } from '@/estado/caso'
import { escribirMedidas } from '@/estado/momento'
import type { AccionAplicada, Organizacion } from '@/paginas/conciencia/modelo'
import { evaluar } from '@/paginas/conciencia/simulacion'
import { planSimulado } from '@/paginas/respuesta/simulado'

import type { ContextoCopiloto, Evidencia } from './tipos'

/** Un enlace que conserva el caso del que se habla, no el de la página en la que se está. */
export function enlaceDe({ caso, t }: Pick<ContextoCopiloto, 'caso' | 't'>, ruta: string, extra: Extra = {}): string {
  const p = new URLSearchParams({ caso })
  if (t) p.set('t', t)
  return enlaceA(ruta, p, extra)
}

/** Adónde lleva cada destino del razonador. */
export function enlaceDestino(c: Pick<ContextoCopiloto, 'caso' | 't'>, d: Destino): string {
  switch (d.tipo) {
    case 'incidente': return enlaceDe(c, '/incidentes', { id: d.id })
    case 'incidentes': return enlaceDe(c, '/incidentes')
    case 'equipo': return enlaceDe(c, '/ataque', { sel: `host-${d.nombre.toLowerCase()}` })
    case 'contencion': return enlaceDe(c, '/conciencia', { medidas: escribirMedidas(d.medidas), tomados: d.tomados?.join(',') })
    case 'alertas': return enlaceDe(c, '/alertas', { buscar: d.buscar })
    case 'cobertura': return `/attack${d.tecnica ? `?tecnica=${encodeURIComponent(d.tecnica)}` : ''}`
    case 'evaluacion': return '/evaluacion'
  }
}

const deIncidente = (i: Incidente, enlace: string): Evidencia => ({
  id: `incidente:${i.id}`,
  tipo: 'incidente',
  en: i.desde,
  hasta: i.hasta,
  cuando: tramo(i.desde, i.hasta),
  equipos: i.equipos,
  tecnicas: i.tecnicas,
  tacticas: [],
  titulo: tituloIncidente(i),
  enlace,
  incidentes: [i.id],
})

/** Los momentos de la historia de un incidente. El mismo hecho puede ser prueba de dos: sale una vez, con los dos. */
function deHechos(pruebas: Iterable<Pruebas>, enlace: (incidente: string) => string): Evidencia[] {
  const salida = new Map<string, Evidencia>()
  for (const p of pruebas) {
    for (const m of contar(p.hechos)) {
      const id = `hecho:${m.id}`
      const ya = salida.get(id)
      if (ya) {
        ya.incidentes.push(p.incidente)
        continue
      }
      salida.set(id, {
        id,
        tipo: 'hecho',
        en: m.desde,
        hasta: m.hasta,
        cuando: hora(m.desde),
        equipos: [m.equipo],
        tecnicas: [],
        tacticas: [m.tema],
        titulo: m.frase,
        enlace: enlace(p.incidente),
        peso: m.peso,
        incidentes: [p.incidente],
      })
    }
  }
  return [...salida.values()]
}

export interface DatosReales {
  caso: Exclude<IdCaso, 'helios'>
  escenario: Escenario
  punto: Punto
  actividad: Actividad
  /** Los de todas las capturas, en el orden de la API. */
  incidentes: readonly Incidente[]
  /** Las pruebas que se han leído: las del caso y las del incidente elegido, si es de otra captura. */
  pruebas: ReadonlyMap<string, Pruebas>
  descartados?: ReadonlySet<string>
  /** El momento, como va en la URL. */
  t?: string
}

export function contextoReal({ caso, escenario, punto, actividad, incidentes, pruebas, descartados, t }: DatosReales): ContextoCopiloto {
  const lugar = { caso, t }
  const suyos = incidentes.filter((i) => i.captura === escenario.captura)
  const enIncidente = (id: string) => enlaceDe(lugar, '/incidentes', { id })
  const propias = new Set(suyos.map((i) => i.id))
  const deEste = [...pruebas.values()].filter((p) => propias.has(p.incidente))
  const deOtros = [...pruebas.values()].filter((p) => !propias.has(p.incidente))

  const todas: Evidencia[] = [
    ...actividad.alertas.map(
      (a): Evidencia => ({
        id: `alerta:${a.id}`,
        tipo: 'alerta',
        en: a.en,
        hasta: a.en,
        cuando: hora(a.en),
        equipos: [a.equipo],
        tecnicas: a.tecnicas,
        tacticas: a.tacticas,
        titulo: a.regla,
        enlace: enlaceDe(lugar, '/cronologia', { sel: a.id }),
        incidentes: a.incidentes,
      }),
    ),
    ...actividad.conexiones.map(
      (x, n): Evidencia => ({
        id: `conexion:${n}`,
        tipo: 'conexion',
        en: x.en,
        hasta: x.en,
        cuando: hora(x.en),
        equipos: [x.origen, x.destino],
        tecnicas: [],
        tacticas: ['lateral-movement'],
        titulo: `${x.servicio}, puerto ${x.puerto}`,
        enlace: enlaceDe(lugar, '/cronologia', { sel: `con-${n}` }),
        incidentes: [],
      }),
    ),
    ...suyos.map((i) => deIncidente(i, enIncidente(i.id))),
    ...deHechos(deEste, enIncidente),
  ]
  const ajenas = deHechos(deOtros, enIncidente)
  return {
    caso,
    nombre: CASOS[caso].titulo,
    // Un incidente se conoce cuando acaba: antes no está completo.
    evidencias: todas.filter((e) => (e.tipo === 'incidente' ? e.hasta : e.en) <= punto.momento),
    ids: new Set([...todas.map((e) => e.id), ...ajenas.map((e) => e.id), ...incidentes.map((i) => `incidente:${i.id}`)]),
    equipos: escenario.equipos.filter((x) => x.interno).map((x) => x.nombre),
    incidentes,
    ajenas,
    razonador: { incidentes: suyos, escenario, punto, descartados },
    t,
    hora: punto.momento < escenario.fin ? hora(punto.momento) : undefined,
    senales: [],
  }
}

/** La simulación, en su instante: solo los pasos que ya han ocurrido y sin saber los que vienen. */
export function contextoSimulado(org: Organizacion, instante: number, acciones: readonly AccionAplicada[] = []): ContextoCopiloto {
  const ev = evaluar(org, instante, acciones)
  const nombre = (id: string) => org.activos.find((a) => a.id === id)?.nombre ?? id
  const dePaso = (p: Organizacion['pasos'][number]): Evidencia => ({
    id: `paso:${p.id}`,
    tipo: 'paso',
    en: p.t * 1000,
    hasta: p.t * 1000,
    cuando: p.hora,
    equipos: [nombre(p.hasta === 'atacante' ? p.desde : p.hasta)],
    tecnicas: [p.tecnica],
    tacticas: [p.tactica],
    titulo: p.titulo,
    enlace: `/conciencia?caso=helios&t=${p.t}`,
    peso: p.impacto ? 100 : 60,
    incidentes: p.patron ? [p.patron] : [],
  })
  return {
    caso: 'helios',
    nombre: org.nombre,
    evidencias: ev.ocurridos.map(dePaso),
    ids: new Set(org.pasos.map((p) => `paso:${p.id}`)),
    equipos: org.activos.filter((a) => a.tipo !== 'atacante').map((a) => a.nombre),
    incidentes: [],
    ajenas: [],
    razonador: { incidentes: [], equipos: org.activos.filter((a) => a.tipo !== 'atacante').map((a) => a.nombre) },
    simulacion: { instante, plan: planSimulado(org, instante) },
    t: instante > 0 ? String(Math.round(instante)) : undefined,
    hora: ev.ocurridos.at(-1)?.hora,
    senales: [],
  }
}
