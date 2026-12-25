/**
 * El plan para la simulación de Helios en un instante: el mismo motor que la aconseja en la red, con lo ocurrido hasta
 * entonces y sin saber lo que viene después.
 */
import { Database, Factory, Globe, HardDrive, Mail, Monitor, Network, Server, type LucideIcon } from 'lucide-react'

import type { EstadoVisible } from '@/componentes/mapa/estados'
import { NOMBRE_PATRON, PATRONES } from '@/dominio/patrones'
import { ordenar, type Accion, type Fase } from '@/dominio/respuesta'
import { enumerar } from '@/dominio/texto'
import { puntuar } from '@/paginas/conciencia/asistente/puntuacion'
import { recomendar, type FaseRespuesta } from '@/paginas/conciencia/asistente/reglas'
import type { Organizacion, TipoActivo } from '@/paginas/conciencia/modelo'
import { enRiesgo, rutaProbable } from '@/paginas/conciencia/razonamiento'
import { comprometidosActivos, duracionEscenario, evaluar, type Evaluacion } from '@/paginas/conciencia/simulacion'
import { valiosos } from '@/paginas/red/simulada'

import type { Efecto, Plan } from './planes'

const FASE: Record<FaseRespuesta, Fase> = {
  Contención: 'contener',
  Erradicación: 'erradicar',
  Recuperación: 'recuperar',
  'Protección preventiva': 'prevenir',
  Comunicación: 'avisar',
}

const ICONO: Record<TipoActivo, LucideIcon> = {
  atacante: Globe,
  estacion: Monitor,
  servidor: Server,
  dc: Server,
  datos: Database,
  backup: HardDrive,
  web: Globe,
  vpn: Network,
  correo: Mail,
  ot: Factory,
}

/** El instante de la URL (`?t=62`, en segundos de la simulación); sin él, el final. */
export function leerInstante(valor: string | null, org: Organizacion, reloj = 0): number {
  const t = Number(valor)
  const fin = duracionEscenario(org)
  if (valor && Number.isFinite(t) && t > 0) return Math.min(t, fin)
  return reloj > 0 ? Math.min(Math.floor(reloj), fin) : fin
}

export function planSimulado(org: Organizacion, t: number): Plan {
  const ev = evaluar(org, t)
  const ruta = rutaProbable(org, ev)
  const puntuacion = puntuar(org, ev, ruta)
  const recomendaciones = recomendar(org, ev, ruta)
  const nombre = (id: string) => org.activos.find((a) => a.id === id)?.nombre ?? id
  const ultimo = ev.ocurridos.at(-1)
  const patrones = [...new Set(ev.ocurridos.flatMap((p) => PATRONES.filter((x) => x === p.patron).map((x) => NOMBRE_PATRON[x].toLowerCase())))]

  return {
    clave: `${org.id}-${Math.round(t)}`,
    titulo: ultimo?.titulo ?? `Sin actividad sospechosa en ${org.nombre}`,
    detalle: ultimo ? `Son las ${ultimo.hora}. ${contar(org, ev)}` : 'El plan empieza con la primera evidencia.',
    acciones: ordenar(
      recomendaciones.map(
        (r): Accion => ({
          clave: r.clave,
          titulo: r.titulo,
          como: r.detalle,
          porque: r.porque.map((linea) => {
            const [cuando, texto] = linea.split(' · ')
            return texto ? { cuando, texto } : { texto: linea }
          }),
          coste: r.impactoNegocio,
          fase: FASE[r.fase],
          defensa: r.d3fend,
          prioridad: r.prioridad,
        }),
      ),
    ),
    visto: ev.ocurridos.map((p, n) => ({ id: p.id, cuando: p.hora, equipo: nombre(p.hasta === 'atacante' ? p.desde : p.hasta), texto: p.titulo, peso: p.impacto ? 100 : n })),
    deducido: [
      ...(patrones.length ? [`Se reconoce ${enumerar(patrones)}.`] : []),
      `La gravedad es ${puntuacion.total} sobre 100.`,
      ruta ? `Lo más probable es que vaya a por ${nombre(ruta.joya)}, por ${enumerar(ruta.camino.map(nombre))}.` : `${sinCamino(org, ev)}.`,
    ],
    efecto: (hechas) => {
      const aplicadas = recomendaciones.filter((r) => hechas.has(r.clave)).map(({ clave, titulo, efecto }) => ({ clave, titulo, efecto, t }))
      return efectoSimulado(org, t, aplicadas, nombre)
    },
  }
}

/** Hasta dónde ha llegado, en dos frases. */
function contar(org: Organizacion, ev: Evaluacion): string {
  const suyos = comprometidosActivos(ev).flatMap((id) => org.activos.find((a) => a.id === id) ?? [])
  const areas = enumerar([...new Set(suyos.map((a) => a.area))])
  const controla = suyos.length ? `El atacante controla ${suyos.length === 1 ? suyos[0].nombre : `${suyos.length} equipos`} (${areas}).` : 'Todo lo que llegó a tomar está aislado.'
  const danos = ev.impactos.flatMap((p) => (p.impacto ? [`${p.impacto[0].toLowerCase()}${p.impacto.slice(1)}`] : []))
  return danos.length ? `${controla} El daño: ${enumerar(danos)}.` : controla
}

/** Por qué no le queda camino: porque está parado o porque ya lo tiene todo. */
function sinCamino(org: Organizacion, ev: Evaluacion): string {
  if (comprometidosActivos(ev).length === 0) return 'Ya no controla ningún equipo'
  const { tomados, aSalvo } = valiosos(org, ev)
  if (aSalvo.length === 0) return 'Ya ha tomado todo lo que había que proteger'
  return tomados.length ? `Ya no puede llegar a ${enumerar(aSalvo)}` : 'Ya no tiene camino hacia lo más valioso'
}

function efectoSimulado(org: Organizacion, t: number, aplicadas: Parameters<typeof evaluar>[2], nombre: (id: string) => string): Efecto {
  const ev = evaluar(org, t, aplicadas)
  const ruta = rutaProbable(org, ev)
  const riesgo = enRiesgo(org, ev)
  const suyos = comprometidosActivos(ev)
  const estado = (id: string): EstadoVisible => {
    const e = ev.estado.get(id)
    if (e === 'aislado') return ev.comprometidos.has(id) ? 'tomado-aislado' : 'aislado'
    if (e === 'comprometido') return 'tomado'
    if (e === 'protegido') return 'protegido'
    return riesgo.has(id) ? 'alcanzable' : 'normal'
  }
  return {
    frase: ruta ? `Aún puede llegar a ${nombre(ruta.joya)} en ${ruta.saltos} ${ruta.saltos === 1 ? 'salto' : 'saltos'}` : sinCamino(org, ev),
    parado: !ruta && (suyos.length === 0 || valiosos(org, ev).aSalvo.length > 0),
    equipos: org.activos
      .filter((a) => a.tipo !== 'atacante')
      .map((a) => ({ nombre: a.nombre, icono: ICONO[a.tipo], estado: estado(a.id) }))
      .filter((x) => x.estado !== 'normal'),
  }
}
