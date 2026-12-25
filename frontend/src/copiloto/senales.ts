/**
 * Señales débiles: lo que ningún patrón ha convertido en incidente y aun así conviene mirar.
 *
 * Son reglas sencillas, con el umbral a la vista (`UMBRALES`), que se evalúan solo con lo que se sabe hasta el momento
 * que se mira. Una señal no es una alerta ni cambia la prioridad de nada: dice qué mirar, por qué, con qué pruebas y
 * cuándo es razonable descartarla. Si ningún detector la encuentra en los datos, no hay aviso.
 */
import { saltoDe, type Actividad, type AlertaSuelta } from '@/dominio/actividad'
import type { Escenario } from '@/dominio/escenario'
import { NOMBRE_ETAPA, type Incidente } from '@/dominio/incidente'
import { duracion, enumerar, hora, miles, tramo } from '@/dominio/texto'
import { NOMBRE_TACTICA, type Organizacion } from '@/paginas/conciencia/modelo'
import type { Evaluacion } from '@/paginas/conciencia/simulacion'

import { enlaceDe } from './contexto'
import type { Cita, ContextoCopiloto, Senal } from './tipos'

const MINUTO = 60_000

export const UMBRALES = {
  impactoPrevio: { minimo: 2, antelacion: 5 * MINUTO },
  sinTecnica: { minimo: 20, ventana: 5 * MINUTO },
  aMedias: { etapas: 1 },
  pasosSinPatron: { minimo: 2 },
}

type Lugar = Pick<ContextoCopiloto, 'caso' | 't'>

const citar = (lugar: Lugar, a: AlertaSuelta): Cita => ({ id: `alerta:${a.id}`, etiqueta: `${hora(a.en)} ${a.equipo}: ${a.regla}`, enlace: enlaceDe(lugar, '/cronologia', { sel: a.id }) })

/** La cronología de un equipo entre dos momentos, con un minuto de margen. */
const cronologia = (lugar: Lugar, equipo: string, desde: number, hasta: number) =>
  enlaceDe(lugar, '/cronologia', { equipo, desde: hora(desde - MINUTO), hasta: hora(hasta + MINUTO) })

export interface DatosSenales {
  escenario: Escenario
  actividad: Pick<Actividad, 'alertas' | 'conexiones'>
  incidentes: readonly Incidente[]
  momento: number
}

/** Alertas de daño en un equipo antes de que el atacante salte a él: nadie las relaciona con el ataque. */
export function impactoPrevio({ escenario, actividad, momento }: DatosSenales, lugar: Lugar, u = UMBRALES.impactoPrevio): Senal[] {
  return escenario.incidentes
    .filter((i) => i.patron === 'P2' && i.hasta <= momento && i.equipos.length === 2)
    .flatMap((i): Senal[] => {
      const [origen, destino] = i.equipos.map((x) => x.nombre)
      const suyas = actividad.conexiones.map((c, n) => ({ c, n })).filter(({ c }) => saltoDe(c, escenario.incidentes)?.id === i.id)
      if (suyas.length === 0) return []
      const { c: salto, n } = suyas.reduce((min, x) => (x.c.en < min.c.en ? x : min))
      const previas = actividad.alertas.filter((a) => a.equipo === destino && a.tacticas.includes('impact') && a.en <= salto.en - u.antelacion)
      if (previas.length < u.minimo) return []
      return [{
        id: `impacto-previo:${destino}`,
        detector: 'impacto-previo',
        atencion: 'alta',
        equipo: destino,
        titulo: `Cambios en ${destino} antes del salto`,
        porque: `${previas.length} alertas ${previas.every((a) => a.regla === previas[0].regla) ? 'de' : 'con'} «${previas[0].regla}» desde las ${hora(previas[0].en)}, ${duracion(salto.en - previas[0].en)} antes de la primera conexión desde ${origen}. Son de la táctica Impacto, y ningún patrón la mira.`,
        citas: [...previas.map((a) => citar(lugar, a)), { id: `conexion:${n}`, etiqueta: `${hora(salto.en)} ${origen} → ${destino}: ${salto.servicio}`, enlace: enlaceDe(lugar, '/cronologia', { sel: `con-${n}` }) }],
        vigilar: { texto: 'Ver en la cronología', a: cronologia(lugar, destino, previas[0].en, salto.en) },
        umbral: `al menos ${u.minimo} alertas de Impacto, ${duracion(u.antelacion)} o más antes de la primera conexión`,
        descartar: 'Descártala si ese cambio lo hizo el equipo de sistemas.',
      }]
    })
}

/** Muchas alertas sin técnica de ATT&CK seguidas en un equipo: los patrones solo relacionan las que la tienen. */
export function sinTecnica({ actividad }: DatosSenales, lugar: Lugar, u = UMBRALES.sinTecnica): Senal[] {
  const porEquipo = new Map<string, AlertaSuelta[]>()
  for (const a of actividad.alertas) if (a.tecnicas.length === 0) porEquipo.set(a.equipo, [...(porEquipo.get(a.equipo) ?? []), a])
  return [...porEquipo].flatMap(([equipo, lista]): Senal[] => {
    const orden = [...lista].sort((a, b) => a.en - b.en)
    // La ventana que más alertas junta.
    let mejor = { ini: 0, fin: -1 }
    for (let ini = 0, fin = 0; ini < orden.length; ini++) {
      while (fin + 1 < orden.length && orden[fin + 1].en - orden[ini].en < u.ventana) fin++
      if (fin - ini > mejor.fin - mejor.ini) mejor = { ini, fin }
    }
    const juntas = orden.slice(mejor.ini, mejor.fin + 1)
    if (juntas.length < u.minimo) return []
    const veces = new Map<string, number>()
    for (const a of juntas) veces.set(a.regla, (veces.get(a.regla) ?? 0) + 1)
    const [regla, n] = [...veces].sort((a, b) => b[1] - a[1])[0]
    const [primera, ultima] = [juntas[0], juntas[juntas.length - 1]]
    const cuando = tramo(primera.en, ultima.en)
    return [{
      id: `sin-tecnica:${equipo}`,
      detector: 'sin-tecnica',
      atencion: 'media',
      equipo,
      titulo: `Muchas alertas sueltas en ${equipo}`,
      porque: `${miles(juntas.length)} alertas sin técnica de ATT&CK de ${cuando}${veces.size > 1 ? `, ${miles(n)} de ellas` : ', todas'} de «${regla}». Los patrones solo relacionan alertas con técnica, así que estas no las ven.`,
      citas: [
        { id: `filtro:${lugar.caso}:${equipo} sin técnica, ${cuando}`, etiqueta: `Las ${miles(juntas.length)} alertas de ${equipo}`, enlace: cronologia(lugar, equipo, primera.en, ultima.en) },
        citar(lugar, primera),
      ],
      vigilar: { texto: 'Ver en la cronología', a: cronologia(lugar, equipo, primera.en, ultima.en) },
      umbral: `al menos ${u.minimo} alertas sin técnica en ${duracion(u.ventana)}`,
      descartar: 'Descártala si esas reglas saltan siempre en ese equipo, por ejemplo por scripts de administración.',
    }]
  })
}

/** Un robo de credenciales del que solo se ha reconocido una etapa. */
export function aMedias({ incidentes, momento }: DatosSenales, lugar: Lugar, u = UMBRALES.aMedias): Senal[] {
  return incidentes
    .filter((i) => i.patron === 'P1' && i.hasta <= momento && i.etapas.length <= u.etapas)
    .map((i): Senal => {
      const equipo = i.equipos[0] ?? ''
      const etapas = i.etapas.map((e) => NOMBRE_ETAPA[e] ?? e)
      const enlace = enlaceDe(lugar, '/incidentes', { id: i.id })
      return {
        id: `a-medias:${i.id}`,
        detector: 'a-medias',
        atencion: 'media',
        equipo,
        titulo: `Un robo de credenciales a medias en ${equipo}`,
        porque: `De ${tramo(i.desde, i.hasta)} solo se ha reconocido ${etapas.length ? `una etapa: ${enumerar(etapas)}` : 'el arranque'}. Si aparece otra, como la lectura de la memoria o el borrado de rastros, deja de ser una sospecha aislada.`,
        citas: [{ id: `incidente:${i.id}`, etiqueta: `Robo de credenciales en ${equipo}`, enlace }],
        vigilar: { texto: 'Abrir el incidente', a: enlace },
        umbral: `un robo de credenciales con ${u.etapas} etapa como mucho`,
        descartar: 'Descártala si lo hizo una herramienta legítima, como un antivirus o una copia de seguridad.',
      }
    })
}

/** Un equipo de la red que no envía registros y habla con el controlador de dominio: si cayera, no se vería. */
export function sinRegistros({ escenario, momento }: DatosSenales, lugar: Lugar): Senal[] {
  const controlador = escenario.equipos.find((x) => x.papel === 'controlador')?.nombre
  if (!controlador) return []
  return escenario.equipos
    .filter((x) => x.interno && !x.vigilado)
    .flatMap(({ nombre }): Senal[] => {
      const suyas = escenario.conexiones.filter((c) => c.origen === nombre && c.destino === controlador && c.desde <= momento)
      if (suyas.length === 0) return []
      const enlace = enlaceDe(lugar, '/ataque', { sel: `host-${nombre.toLowerCase()}` })
      return [{
        id: `sin-registros:${nombre}`,
        detector: 'sin-registros',
        atencion: 'media',
        equipo: nombre,
        titulo: `${nombre} no envía registros`,
        porque: `Se conecta con ${controlador}, el controlador de dominio, desde las ${hora(Math.min(...suyas.map((c) => c.desde)))} (${enumerar([...new Set(suyas.map((c) => c.servicio.toUpperCase()))])}). Si el atacante lo usara, no se vería.`,
        citas: [{ id: `filtro:${lugar.caso}:conexiones de ${nombre}`, etiqueta: `Conexiones de ${nombre} con ${controlador}`, enlace }],
        vigilar: { texto: 'Ver en el grafo', a: enlace },
        umbral: 'un equipo interno sin registros que habla con el controlador de dominio',
        descartar: 'Descártala si sus registros se guardan en otro sitio y se han revisado.',
      }]
    })
}

/** En la simulación: varios pasos del ataque en un equipo que ningún patrón ha confirmado todavía. */
export function pasosSinPatron(org: Organizacion, ev: Evaluacion, u = UMBRALES.pasosSinPatron): Senal[] {
  const nombre = (id: string) => org.activos.find((a) => a.id === id)?.nombre ?? id
  const porActivo = new Map<string, typeof ev.ocurridos>()
  for (const p of ev.ocurridos) {
    const activo = p.hasta === 'atacante' ? p.desde : p.hasta
    if (activo !== 'atacante') porActivo.set(activo, [...(porActivo.get(activo) ?? []), p])
  }
  return [...porActivo].flatMap(([activo, pasos]): Senal[] => {
    if (pasos.some((p) => p.patron) || pasos.length < u.minimo) return []
    const equipo = nombre(activo)
    const tacticas = [...new Set(pasos.map((p) => (NOMBRE_TACTICA[p.tactica] ?? p.tactica).toLowerCase()))]
    return [{
      id: `pasos-sin-patron:${activo}`,
      detector: 'pasos-sin-patron',
      atencion: pasos.length > u.minimo ? 'alta' : 'media',
      equipo,
      titulo: `Actividad sin confirmar en ${equipo}`,
      porque: `${pasos.length} pasos desde las ${pasos[0].hora} (${enumerar(tacticas)}), y ningún patrón los ha confirmado todavía.`,
      citas: pasos.map((p) => ({ id: `paso:${p.id}`, etiqueta: `${p.hora} ${equipo}: ${p.titulo}`, enlace: `/conciencia?caso=helios&t=${p.t}` })),
      vigilar: { texto: 'Ver en la red', a: `/conciencia?caso=helios&t=${pasos[pasos.length - 1].t}` },
      umbral: `al menos ${u.minimo} pasos en un equipo sin ningún patrón que los confirme`,
      descartar: 'Descártala si esa actividad es la esperada en ese equipo.',
    }]
  })
}

/** Todas las de una captura real, primero las que piden más atención. */
export function senalesReales(datos: DatosSenales, lugar: Lugar): Senal[] {
  // Las conexiones no se recortan: se citan por su posición, y las de un salto ya conocido son anteriores a él.
  const hasta = { ...datos, actividad: { ...datos.actividad, alertas: datos.actividad.alertas.filter((a) => a.en <= datos.momento) } }
  return [...impactoPrevio(hasta, lugar), ...aMedias(hasta, lugar), ...sinTecnica(hasta, lugar), ...sinRegistros(hasta, lugar)]
}
