/**
 * Un ataque visto desde fuera: los pasos que cruzan la frontera de la organización (el correo que entra, el implante que
 * llama a casa, los datos que salen) y entre qué dos sitios del mundo.
 *
 * Es la ubicación de las direcciones, no la del atacante, y en Helios es inventada (`Organizacion.geografia`).
 */
import type { Canal, Lugar, Organizacion, PasoAtaque } from '@/paginas/conciencia/modelo'
import type { Evaluacion } from '@/paginas/conciencia/simulacion'

import { ladosDeRotulo, type Sitio, type VistaMundo } from './vista'

export interface Conexion {
  paso: PasoAtaque
  sentido: 'entrada' | 'salida'
  /** El sitio de fuera y para qué lo usa el atacante. */
  fuera: Lugar & { papel: string }
  ocurrida: boolean
  /** Por qué no ocurrió. */
  motivo?: string
  /** La última que ha cruzado. */
  ultima: boolean
}

/** El sitio de fuera de un paso sale de su canal. Los datos que salen por el implante (T1041) van a su servidor. */
function claveDe({ tecnica, canal, desde }: PasoAtaque): Canal | 'entrada' {
  if (tecnica === 'T1041') return 'c2'
  return canal ?? (desde === 'atacante' ? 'entrada' : 'c2')
}

/** Lo que ya ha cruzado la frontera, o lo ha intentado, en orden. */
export function conexiones(org: Organizacion, ev: Evaluacion): Conexion[] {
  const geo = org.geografia
  if (!geo) return []
  const cruza = (p: PasoAtaque) => p.desde === 'atacante' || p.hasta === 'atacante'
  const ultima = ev.ocurridos.findLast(cruza)
  return ev.pasos.flatMap(({ paso, ocurrido, motivo }) => {
    if (!cruza(paso)) return []
    const fuera = geo.infraestructura[claveDe(paso)] ?? geo.infraestructura.c2 ?? geo.infraestructura.entrada
    return fuera ? { paso, sentido: paso.desde === 'atacante' ? 'entrada' : 'salida', fuera, ocurrida: ocurrido, motivo, ultima: ocurrido && paso === ultima } : []
  })
}

/** Lo que ha pasado en la frontera, en una frase y su detalle. */
export function titularAtaque(ev: Evaluacion, cs: readonly Conexion[]): { titulo: string; detalle: string } {
  if (!ev.empezado) return { titulo: 'Nada ha cruzado la frontera', detalle: 'Simula un ciberataque y mira por dónde entra y a dónde se lleva los datos.' }
  const ultima = cs.find((c) => c.ultima)
  if (!ultima) return { titulo: 'Nada ha cruzado la frontera', detalle: cs.length > 0 ? 'La respuesta ha parado lo que lo intentaba.' : 'El ataque acaba de empezar.' }
  const { paso, sentido, fuera } = ultima
  const veces = cs.filter((c) => c.ocurrida).length
  if (ev.terminado && ev.impactos.length === 0) return { titulo: 'Ataque contenido', detalle: `Cruzó la frontera ${veces === 1 ? 'una vez' : `${veces} veces`} antes de que lo pararan.` }
  return { titulo: paso.impacto ?? paso.titulo, detalle: `${paso.hora}, ${sentido === 'entrada' ? 'entra desde' : 'sale hacia'} ${fuera.nombre}.` }
}

/** El mapa usa códigos de tres letras. */
const ISO3: Record<string, string> = { DE: 'DEU', ES: 'ESP', NL: 'NLD', SE: 'SWE', SG: 'SGP', US: 'USA' }

const idDe = (l: Lugar) => `${l.lat},${l.lon}`

/** Lo que se dibuja. `elegida` es el paso que se mira; sin ella, se mira el último. */
export function vistaAtaque(org: Organizacion, cs: readonly Conexion[], elegida?: string): VistaMundo {
  const geo = org.geografia
  const nombre = `El mundo de ${org.nombre}`
  if (!geo) return { nombre, sitios: [], trazas: [], iluminados: [], maximo: 0 }
  const lugares = [...new Map([geo.sede, ...cs.map((c) => c.fuera)].map((l) => [idDe(l), l])).values()]
  const lados = ladosDeRotulo(
    lugares,
    lugares.map((l) => (l === geo.sede ? cs.map((c) => c.fuera) : [geo.sede])),
  )
  /** Primero la sede y lo que se mira; luego, de lo último a lo primero. */
  const ordenDe = (l: Lugar) => {
    if (l === geo.sede) return 0
    const suyas = cs.filter((c) => idDe(c.fuera) === idDe(l))
    return suyas.some((c) => c.paso.id === elegida) ? 1 : 1 + cs.length - cs.indexOf(suyas.at(-1)!)
  }
  const sitios = new Map<string, Sitio>(
    lugares.map((l, i) => [
      idDe(l),
      { id: idDe(l), nombre: l.nombre, lat: l.lat, lon: l.lon, codigoPais: ISO3[l.pais] ?? '', clase: l === geo.sede ? 'sede' : 'atacante', rotulo: { lado: lados[i], orden: ordenDe(l) } },
    ]),
  )
  const sede = sitios.get(idDe(geo.sede))!
  const trazas = cs.map(({ paso, sentido, fuera, ocurrida, ultima }) => {
    const otro = sitios.get(idDe(fuera))!
    const [desde, hasta] = sentido === 'entrada' ? [otro, sede] : [sede, otro]
    return { id: paso.id, desde, hasta, tono: ocurrida ? ('ataque' as const) : ('cortada' as const), nombre: paso.titulo, ultima }
  })
  const mirada = trazas.find((t) => t.id === elegida) ?? trazas.find((t) => t.ultima)
  return { nombre, sitios: [...sitios.values()], trazas, iluminados: mirada ? [mirada.desde.codigoPais, mirada.hasta.codigoPais] : [sede.codigoPais], maximo: 0 }
}
