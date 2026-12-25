/**
 * Lo que hay a favor y en contra de que un incidente sea un ataque, y lo que no se puede saber.
 *
 *   const { aFavor, enContra, noSeSabe } = juzgar(incidente, evidencia, contexto)
 *
 * No da un veredicto: ordena los hechos para que decida quien investiga. Solo usa datos comprobables (cuántas reglas,
 * de qué nivel, qué avisa su autor, qué falta), sin umbrales propios. Los niveles se leen como los define Sigma: una
 * regla crítica «indica un incidente», una alta pide revisión inmediata y una media solo pide revisión manual
 * (https://github.com/SigmaHQ/sigma-specification, «level»).
 */
import type { DetalleIncidente, Evidencia, Incidente, Regla } from './incidente'
import { contar, masGrave, nombreFichero } from './historia'
import { enumerar } from './texto'

export interface Razon {
  texto: string
  nota?: string
}

export interface Juicio {
  aFavor: Razon[]
  enContra: Razon[]
  noSeSabe: Razon[]
}

export interface ContextoJuicio {
  /** Los demás incidentes de la misma captura. */
  vecinos: readonly Incidente[]
  /** Los factores de la prioridad que no tienen dato. */
  sinDato?: DetalleIncidente['sinDato']
  /** La captura tiene grafo: se puede saber hasta dónde llega. */
  conGrafo: boolean
}

const GRAVES: readonly Regla['nivel'][] = ['critical', 'high']

const REGISTROS: readonly [RegExp, string][] = [
  [/sysmon/i, 'Sysmon'],
  [/powershell/i, 'PowerShell'],
  [/^security/i, 'Seguridad'],
  [/^system/i, 'Sistema'],
]
/** El registro de Windows del que sale un hecho: `microsoft-windows-sysmon/operational, evento 10` → `Sysmon`. */
function registro(fuente: string): string {
  const canal = fuente.split(',')[0]
  return REGISTROS.find(([si]) => si.test(canal))?.[1] ?? canal
}

const distintos = <T>(lista: readonly T[]) => [...new Set(lista)]
const veces = (n: number, uno: string, varios: string) => (n === 1 ? uno : varios.replace('N', String(n)))

export function juzgar(i: Incidente, ev: Evidencia, { vecinos, sinDato = [], conGrafo }: ContextoJuicio): Juicio {
  const aFavor: Razon[] = []
  const enContra: Razon[] = []
  const noSeSabe: Razon[] = []
  const { hechos, reglas } = ev

  const principal = masGrave(contar(hechos))
  if (principal?.porque && principal.peso >= 80) aFavor.push({ texto: `La prueba más clara: ${principal.frase}`, nota: principal.porque })

  const graves = reglas.filter((r) => GRAVES.includes(r.nivel))
  if (reglas.length > 1) {
    aFavor.push({
      texto: `Lo señalan ${reglas.length} reglas distintas`,
      nota: graves.length ? veces(graves.length, 'Una es de nivel alto o crítico.', 'N son de nivel alto o crítico.') : undefined,
    })
  } else if (reglas.length === 1) {
    enContra.push({ texto: 'Todo depende de una sola regla', nota: `«${reglas[0].titulo}»` })
  }
  if (reglas.length > 0 && graves.length === 0) enContra.push({ texto: 'Ninguna regla es de nivel alto o crítico', nota: 'Sigma pide para ellas una revisión manual, no una alerta inmediata.' })

  const registros = distintos(hechos.map((h) => registro(h.fuente)))
  if (registros.length > 1) aFavor.push({ texto: `Lo recogen ${registros.length} registros de Windows distintos`, nota: `${enumerar(registros)}.` })
  else if (registros.length === 1) enContra.push({ texto: `Solo aparece en un registro de Windows: ${registros[0]}` })

  const disfrazados = distintos(
    hechos.flatMap((h) => (h.nombreOriginal && h.proceso ? [`${nombreFichero(h.proceso)} es en realidad ${h.nombreOriginal}`] : [])),
  )
  if (disfrazados.length > 0) aFavor.push({ texto: 'Hay un programa con el nombre cambiado', nota: `${enumerar(disfrazados)}.` })

  const relacionados = vecinos.filter((v) => v.id !== i.id && v.equipos.some((e) => i.equipos.includes(e)))
  if (relacionados.length > 0) {
    aFavor.push({ texto: veces(relacionados.length, 'Otro incidente afecta al mismo equipo', 'Otros N incidentes afectan a los mismos equipos') })
  } else {
    enContra.push({ texto: 'Ningún otro incidente afecta a estos equipos' })
  }

  const avisos = reglas.flatMap((r) => r.falsosPositivos.filter((f) => !/^(unknown|unlikely|none|-)\.?$/i.test(f.trim())).map((f) => ({ regla: r.titulo, aviso: f })))
  if (avisos.length > 0) {
    enContra.push({
      texto: veces(distintos(avisos.map((a) => a.regla)).length, 'El autor de una regla avisa de casos legítimos', 'Los autores de N reglas avisan de casos legítimos'),
      nota: `${enumerar(distintos(avisos.map((a) => `«${a.aviso}»`)).slice(0, 3))}.`,
    })
  }

  if (ev.sinDetalle > 0) noSeSabe.push({ texto: veces(ev.sinDetalle, 'De una prueba no se guardó el detalle', 'De N pruebas no se guardó el detalle') })
  const sinUsuario = hechos.filter((h) => !h.usuario).length
  if (sinUsuario > 0) noSeSabe.push({ texto: sinUsuario === hechos.length ? 'En ningún hecho consta quién lo hizo' : `En ${sinUsuario} de los ${hechos.length} hechos no consta quién lo hizo` })
  const mudos = hechos.filter((h) => h.accion === 'script' && !h.orden).length
  if (mudos > 0) noSeSabe.push({ texto: veces(mudos, 'De un script no se guardó el texto', 'De N scripts no se guardó el texto') })
  if (!conGrafo) noSeSabe.push({ texto: 'No se sabe hasta dónde podría llegar', nota: 'Esta captura no tiene inventario de red.' })
  if (sinDato.some((s) => s.nombre === 'cti_match')) noSeSabe.push({ texto: 'No se ha podido comparar con amenazas conocidas', nota: 'Las direcciones de las capturas son privadas.' })

  return { aFavor, enContra, noSeSabe }
}
