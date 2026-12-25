/**
 * Qué habría cambiado si unas medidas se hubieran tomado en un momento del ataque.
 *
 *   avancesReales(escenario)                         // lo que el atacante fue consiguiendo, en orden
 *   repasar(escenario, momento, medidas).impedidos   // lo que no habría podido conseguir después
 *   margenes(escenario)                              // cuánto tiempo hubo para evitar cada caída
 *
 * Repite lo que pasó DESPUÉS de ese momento, paso a paso, y aparta lo que las medidas impiden y lo que necesitaba algo
 * que ya no se habría conseguido. Solo mira lo que el atacante hizo: qué otra cosa habría podido intentar lo responde
 * `alcanzar`. Es un repaso a ataque pasado, no una predicción.
 */
import { ADVERSARIO, credenciales, ejecuta, leerEstado, type Escenario, type Paso } from './escenario'
import { bloquea, type Medida } from './razonador'

/** Un paso que algún incidente demuestra, con la hora en que lo dio. */
export interface PasoReal {
  paso: Paso
  en: number
}

/** De cuándo a cuándo hay pruebas de un paso: el incidente que lo demuestra o el primer contacto con el atacante. */
function primeraPrueba(e: Escenario, paso: Paso): number {
  const horas = paso.confirmaciones.map((c) => {
    if (c.tipo === 'campana') return e.incidentes.find((i) => i.id === c.ref)?.desde ?? c.desde
    const contactos = e.conexiones.filter((x) => (x.origen === c.ref && x.destino === paso.en) || (x.origen === paso.en && x.destino === c.ref))
    return contactos.length ? Math.min(...contactos.map((x) => x.desde)) : c.desde
  })
  return Math.min(...horas)
}

const cumple = (concluye: string, requisito: string) => {
  if (concluye === requisito) return true
  const [a, b] = [leerEstado(concluye), leerEstado(requisito)]
  return a.tipo === 'equipo' && b.tipo === 'equipo' && a.equipo === b.equipo && a.privilegio === 'admin'
}

/** Todos los pasos demostrados, en el orden en que los dio. */
export function pasosReales(e: Escenario): PasoReal[] {
  const pruebas = new Map<PasoReal, number>()
  const reales = e.pasos
    .filter((p) => p.confirmaciones.length > 0)
    .map((paso) => {
      const prueba = primeraPrueba(e, paso)
      const real = { paso, en: Math.max(paso.desde, prueba) }
      pruebas.set(real, prueba)
      return real
    })
  // Quien da un paso ya tenía lo que ese paso pide: si la hora de lo segundo sale después, se adelanta hasta ella
  // siempre que ya hubiera pruebas.
  let cambia = true
  while (cambia) {
    cambia = false
    for (const s of reales) {
      for (const r of s.paso.requiere) {
        const previos = reales.filter((p) => p !== s && cumple(p.paso.concluye, r))
        if (previos.length === 0 || previos.some((p) => p.en <= s.en)) continue
        const previo = previos.find((p) => pruebas.get(p)! <= s.en)
        if (previo) {
          previo.en = s.en
          cambia = true
        }
      }
    }
  }
  const pide = (a: PasoReal, b: PasoReal) => a.paso.requiere.some((r) => cumple(b.paso.concluye, r))
  return reales.sort((a, b) => a.en - b.en || Number(pide(a, b)) - Number(pide(b, a)))
}

/** El primer paso con el que consigue cada cosa. Volver a conseguir lo que ya tiene no es un avance. */
const primeros = (pasos: readonly PasoReal[], tenia: ReadonlySet<string> = new Set()): PasoReal[] => {
  const vistos = new Set(tenia)
  return pasos.filter(({ paso }) => {
    if ([...vistos].some((v) => cumple(v, paso.concluye))) return false
    vistos.add(paso.concluye)
    return true
  })
}

export const avancesReales = (e: Escenario): PasoReal[] => primeros(pasosReales(e))

export interface Repaso {
  /** Lo que no habría conseguido. */
  impedidos: PasoReal[]
  /** Lo que habría conseguido igual. */
  siguen: PasoReal[]
  /** Equipos que cayeron después y no habrían caído. */
  salvados: string[]
}

const equipoTomado = ({ paso }: PasoReal): string | undefined => {
  const s = leerEstado(paso.concluye)
  return s.tipo === 'equipo' ? s.equipo : undefined
}

export function repasar(e: Escenario, momento: number, medidas: readonly Medida[]): Repaso {
  const reales = pasosReales(e)
  const tiene = new Set([ADVERSARIO, ...reales.filter((r) => r.en <= momento).flatMap((r) => [r.paso.concluye, ...r.paso.requiere])])
  const antes = new Set(tiene)
  for (const m of medidas) if (m.tipo === 'cuenta') tiene.delete(credenciales(m.valor))

  const despues = reales.filter((r) => r.en > momento)
  const quitadas = new Set([...antes].filter((s) => !tiene.has(s)))
  const impedido = new Set<PasoReal>()
  for (const r of despues) {
    const falta = r.paso.requiere.some((s) => {
      if ([...tiene].some((t) => cumple(t, s))) return false
      // Si no consta cómo lo consiguió, lo tenía: el paso ocurrió. Solo falta si se le ha quitado o dependía de otro.
      return quitadas.has(s) || despues.some((p) => p !== r && cumple(p.paso.concluye, s))
    })
    if (falta || bloquea(medidas, r.paso)) impedido.add(r)
    else tiene.add(r.paso.concluye)
  }

  const avances = primeros(despues, antes)
  const impedidos = avances.filter((r) => ![...tiene].some((t) => cumple(t, r.paso.concluye)))
  return {
    impedidos,
    siguen: avances.filter((r) => !impedidos.includes(r)),
    salvados: [...new Set(impedidos.flatMap((r) => equipoTomado(r) ?? []))].filter((x) => !antes.has(ejecuta(x, 'user')) && !antes.has(ejecuta(x, 'admin'))),
  }
}

/** El tiempo que hubo entre el primer incidente y la caída de un equipo. */
export interface Margen {
  equipo: string
  aviso: number
  cae: number
}

/** Los equipos que cayeron cuando ya se sabía que había un ataque, en el orden en que cayeron. */
export function margenes(e: Escenario): Margen[] {
  if (e.incidentes.length === 0) return []
  const aviso = Math.min(...e.incidentes.map((i) => i.hasta))
  const caidas = new Map<string, number>()
  for (const r of pasosReales(e)) {
    const equipo = equipoTomado(r)
    if (equipo && !caidas.has(equipo)) caidas.set(equipo, r.en)
  }
  return [...caidas].filter(([, cae]) => cae > aviso).map(([equipo, cae]) => ({ equipo, aviso, cae }))
}
