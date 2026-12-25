/**
 * Un plan listo para enseñar, salga de un ataque entero, de un incidente suelto o de la simulación. La página no sabe
 * de cuál de los tres viene.
 */
import type { LucideIcon } from 'lucide-react'
import { Globe, Monitor, Server } from 'lucide-react'

import { estadoDe, type EstadoVisible } from '@/componentes/mapa/estados'
import type { Actividad } from '@/dominio/actividad'
import type { Escenario } from '@/dominio/escenario'
import type { Evidencia, Incidente } from '@/dominio/incidente'
import { NOMBRE_ETAPA } from '@/dominio/incidente'
import { plano } from '@/dominio/informe'
import { QUE_ES, tituloIncidente } from '@/dominio/patrones'
import { evaluar, recomendar } from '@/dominio/plan'
import { situar, type Medida } from '@/dominio/razonador'
import { acciones, NOMBRE_FASE, observado, porFase, type Accion } from '@/dominio/respuesta'
import { componer, conclusion, loConseguido, titular, tomados } from '@/dominio/situacion'
import { dia, duracion, enumerar, hora } from '@/dominio/texto'

export interface Hecho {
  id: string
  cuando: string
  equipo?: string
  texto: string
  /** Solo ordena: lo más grave se enseña primero. */
  peso: number
}

export interface EquipoDelPlan {
  nombre: string
  icono: LucideIcon
  estado: EstadoVisible
}

export interface Efecto {
  frase: string
  /** Ya no puede avanzar. */
  parado: boolean
  equipos: readonly EquipoDelPlan[]
}

export interface Plan {
  /** Con qué nombre se guarda lo que ya está hecho. */
  clave: string
  titulo: string
  detalle: string
  acciones: readonly Accion[]
  /** Qué le queda al atacante con estas acciones hechas. Sin mapa de la red no se sabe. */
  efecto?: (hechas: ReadonlySet<string>) => Efecto
  visto: readonly Hecho[]
  deducido: readonly string[]
}

export const medidasDe = (lista: readonly Accion[]): Medida[] => lista.flatMap((a) => (a.medida ? [a.medida] : []))

interface Datos {
  /** Los que hay que resolver. Uno, o todos los de un ataque. */
  incidentes: readonly Incidente[]
  evidencias: ReadonlyMap<string, Evidencia>
  nombreCaptura: (id: string) => string
  red?: { escenario: Escenario; actividad: Actividad }
}

const ICONO_PAPEL = { puesto: Monitor, controlador: Server, externo: Globe, internet: Globe } as const

/** El plan para todo un ataque: lo que se sabe al final de la captura. */
export function planDeAtaque({ incidentes, evidencias, red }: Datos & { red: NonNullable<Datos['red']> }): Plan {
  const { escenario: e } = red
  const suyos = new Set(incidentes.map((i) => i.id))
  return conMapa(e.id, e, e.fin, suyos, incidentes, evidencias, red.actividad, ({ punto, actual }) => ({
    ...titular(e, punto, actual),
    deducido: [loConseguido(e, punto, actual)],
  }))
}

/** El plan para un incidente, como si fuera lo único que se sabe. */
export function planDeIncidente({ incidentes: [i], evidencias, nombreCaptura, red }: Datos): Plan {
  const titulo = tituloIncidente(i)
  const cuando = i.hasta - i.desde < 1000 ? `a las ${hora(i.desde)}` : `a las ${hora(i.desde)}, durante ${duracion(i.hasta - i.desde)}`
  const detalle = `${QUE_ES[i.patron]} Fue el ${dia(i.desde)} ${cuando}, en ${nombreCaptura(i.captura)}.`
  const etapas = i.etapas.length ? [`El patrón se reconoce por ${enumerar(i.etapas.map((x) => NOMBRE_ETAPA[x] ?? x))}.`] : []
  if (red) {
    return conMapa(i.id, red.escenario, i.hasta, new Set([i.id]), [i], evidencias, red.actividad, ({ punto, actual }) => ({
      titulo,
      detalle,
      deducido: [...etapas, loConseguido(red.escenario, punto, actual)],
    }))
  }
  const caso = { incidentes: [i], evidencias }
  return { clave: i.id, titulo, detalle, acciones: acciones(caso), visto: hechosDe(observado(caso)), deducido: [...etapas, 'Esta captura no tiene mapa de la red, así que no se sabe a dónde podría llegar después.'] }
}

type Situado = { punto: ReturnType<typeof situar>; actual: ReturnType<typeof evaluar> }

function conMapa(
  clave: string,
  e: Escenario,
  momento: number,
  suyos: ReadonlySet<string>,
  incidentes: readonly Incidente[],
  evidencias: ReadonlyMap<string, Evidencia>,
  actividad: Actividad,
  contar: (s: Situado) => Pick<Plan, 'titulo' | 'detalle' | 'deducido'>,
): Plan {
  const punto = situar(e, momento, { descartados: new Set(e.incidentes.filter((x) => !suyos.has(x.id)).map((x) => x.id)) })
  const { actual } = recomendar(e, punto)
  const caso = { incidentes, evidencias, red: { escenario: e, punto, actividad } }
  const lista = acciones(caso)
  // Primero lo que ya tiene. El orden no cambia al ir marcando: si no, las cartas saltarían de sitio.
  const orden = [...new Set([...tomados(e, punto).map((x) => x.nombre), ...actual.equipos])]
  const puesto = (nombre: string) => (orden.includes(nombre) ? orden.indexOf(nombre) : orden.length)
  return {
    clave,
    ...contar({ punto, actual }),
    acciones: lista,
    visto: hechosDe(observado(caso)),
    efecto: (hechas) => {
      const r = evaluar(e, punto, medidasDe(lista.filter((a) => hechas.has(a.clave))))
      return {
        frase: conclusion(e, actual, r),
        parado: r.avances.length === 0,
        equipos: componer(e, punto, actual, r)
          .equipos.filter((x) => x.equipo.interno)
          .sort((a, b) => puesto(a.equipo.nombre) - puesto(b.equipo.nombre))
          .map((x) => ({ nombre: x.equipo.nombre, icono: ICONO_PAPEL[x.equipo.papel], estado: estadoDe(x) })),
      }
    },
  }
}

/** Lo mismo visto varias veces, o en varios equipos, es una sola línea. */
function hechosDe(momentos: ReturnType<typeof observado>): Hecho[] {
  const lineas = new Map<string, Hecho & { equipos: Set<string> }>()
  for (const m of momentos) {
    const linea = lineas.get(m.frase)
    if (linea) linea.equipos.add(m.equipo)
    else lineas.set(m.frase, { id: m.id, cuando: hora(m.desde), equipos: new Set([m.equipo]), texto: m.frase, peso: m.peso })
  }
  return [...lineas.values()].map(({ equipos, ...linea }) => ({ ...linea, equipo: enumerar([...equipos]) }))
}

/** Para pegarlo en un ticket. Lo que venga del registro es entrada hostil: va escapado. */
export function planEnMarkdown(plan: Plan, hechas: ReadonlySet<string>): string {
  const punto = (a: Accion) => [
    `- [${hechas.has(a.clave) ? 'x' : ' '}] **${plano(a.titulo)}**. ${a.como}`,
    ...a.porque.map((p) => `  - Por qué: ${p.cuando ? `${p.cuando}, ` : ''}${plano(p.texto)}`),
    ...(a.coste ? [`  - Coste: ${a.coste}`] : []),
    ...(a.fuente ? [`  - Fuente: ${a.fuente.nombre}, ${a.fuente.url}`] : []),
  ]
  return [
    `# Plan de respuesta: ${plano(plan.titulo)}`,
    '',
    plano(plan.detalle),
    ...porFase(plan.acciones).flatMap(({ fase, acciones: suyas }) => ['', `## ${NOMBRE_FASE[fase]}`, '', ...suyas.flatMap(punto)]),
    ...(plan.efecto ? ['', '## Qué le queda al atacante', '', `${plan.efecto(hechas).frase}.`] : []),
    '',
    'Es una propuesta: nada de esto se ha ejecutado.',
    '',
  ].join('\n')
}
