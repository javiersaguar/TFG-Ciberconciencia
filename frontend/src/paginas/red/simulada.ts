/**
 * La simulación de Helios en un instante: lo que calcula el motor de reglas, contado como un ataque real.
 *
 *   const a = analizar(HELIOS, simulacion)
 *   titularSimulado(HELIOS, a.ev)            // «El atacante controla PC-MKT-07»
 *   relojEscenario(HELIOS, simulacion.tiempo)  // «09:36»
 *
 * Son funciones puras de (organización, segundo, acciones aplicadas): ir atrás o adelante es volver a calcular.
 */
import type { MarcaBarra } from '@/componentes/tiempo/Barra'
import { enumerar } from '@/dominio/texto'
import { puntuar } from '@/paginas/conciencia/asistente/puntuacion'
import { recomendar } from '@/paginas/conciencia/asistente/reglas'
import type { Simulacion } from '@/paginas/conciencia/estadoSimulaciones'
import { porId, type Organizacion } from '@/paginas/conciencia/modelo'
import { areasAfectadas, enRiesgo, rutaProbable } from '@/paginas/conciencia/razonamiento'
import { comprometidosActivos, desenlace, evaluar, type Evaluacion } from '@/paginas/conciencia/simulacion'

export function analizar(org: Organizacion, { tiempo, acciones }: Pick<Simulacion, 'tiempo' | 'acciones'>) {
  // Al volver atrás, lo que se aplicó más tarde todavía no se ha aplicado.
  const aplicadas = acciones.filter((a) => a.t <= tiempo)
  const ev = evaluar(org, tiempo, aplicadas)
  const ruta = rutaProbable(org, ev)
  return {
    ev,
    ruta,
    aplicadas,
    puntuacion: puntuar(org, ev, ruta),
    recomendaciones: recomendar(org, ev, ruta, aplicadas),
    riesgo: enRiesgo(org, ev),
    areas: areasAfectadas(org, ev),
    final: desenlace(ev),
  }
}
export type Analisis = ReturnType<typeof analizar>

/** Lo que hay que proteger: qué ha tomado ya el atacante y qué no. */
export function valiosos(org: Organizacion, ev: Evaluacion): { tomados: string[]; aSalvo: string[] } {
  const joyas = org.activos.filter((a) => a.joya)
  return {
    tomados: joyas.filter((a) => ev.comprometidos.has(a.id)).map((a) => a.nombre),
    aSalvo: joyas.filter((a) => !ev.comprometidos.has(a.id)).map((a) => a.nombre),
  }
}

/** Los pasos que paró una medida. Los demás que no ocurrieron dependían de alguno de estos. */
export function paradosPorMedida(ev: Evaluacion): ReadonlySet<string> {
  const dados = new Set(ev.ocurridos.map((p) => p.id))
  const directos = ev.bloqueados.filter(({ paso }) => (paso.requiere ?? []).every((id) => dados.has(id)) && (paso.desde === 'atacante' || ev.comprometidos.has(paso.desde)))
  return new Set(directos.map(({ paso }) => paso.id))
}

const enMinutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5))

/** La hora del escenario en un segundo de la simulación: entre dos pasos avanza a ritmo constante. */
export function relojEscenario(org: Organizacion, t: number): string {
  const pasos = org.pasos.toSorted((a, b) => a.t - b.t)
  const siguiente = pasos.findIndex((p) => p.t > t)
  let minutos: number
  if (siguiente === 0) minutos = enMinutos(pasos[0].hora)
  else if (siguiente < 0) minutos = enMinutos(pasos.at(-1)!.hora)
  else {
    const [a, b] = [pasos[siguiente - 1], pasos[siguiente]]
    minutos = enMinutos(a.hora) + ((enMinutos(b.hora) - enMinutos(a.hora)) * (t - a.t)) / (b.t - a.t)
  }
  const dos = (n: number) => String(Math.floor(n)).padStart(2, '0')
  return `${dos(minutos / 60)}:${dos(minutos % 60)}`
}

/** Lo que pasa, en una frase. */
export function titularSimulado(org: Organizacion, ev: Evaluacion): string {
  const nombres = porId(org.activos)
  if (!ev.empezado) return `${org.nombre} está en calma`
  const final = desenlace(ev)
  if (final?.tono === 'contenido') return 'Ataque contenido'
  if (final) return `El atacante ha conseguido ${ev.impactos.length} ${ev.impactos.length === 1 ? 'objetivo' : 'objetivos'}`
  const suyos = comprometidosActivos(ev).flatMap((id) => nombres.get(id) ?? [])
  if (suyos.length === 0) return ev.comprometidos.size > 0 ? 'El atacante ya no controla ningún equipo' : 'El ataque ha empezado'
  const conDominio = suyos.some((a) => a.tipo === 'dc')
  const otros = suyos.filter((a) => a.tipo !== 'dc')
  if (conDominio) return `El atacante ha tomado el controlador de dominio${otros.length > 1 ? ` y ${otros.length} equipos más` : otros.length === 1 ? ` y ${otros[0].nombre}` : ''}`
  return `El atacante ha tomado ${suyos.length > 2 ? `${suyos.length} equipos` : enumerar(suyos.map((a) => a.nombre))}`
}

/** Una marca por paso, con lo que ha sido de él. */
export function marcasSimuladas(org: Organizacion, ev: Evaluacion): MarcaBarra[] {
  const impedidos = new Map(ev.bloqueados.map((b) => [b.paso.id, b.motivo]))
  const parados = paradosPorMedida(ev)
  return org.pasos.map((p) => {
    const impedido = impedidos.has(p.id)
    return {
      en: p.t,
      donde: p.t / ev.duracion,
      nombre: `Ir a las ${p.hora}: ${p.titulo}`,
      pista: `${p.hora} ${p.titulo}${impedido ? `. No llegó a pasar: ${parados.has(p.id) ? impedidos.get(p.id) : 'dependía de un paso impedido'}` : ''}`,
      className: impedido ? 'marca-impedida' : undefined,
    }
  })
}
