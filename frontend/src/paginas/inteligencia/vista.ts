/**
 * Qué se enseña en la rueda: cada técnica vista, si la usa quien se compara, y qué más usa. La dibujan igual la maqueta y
 * el plano.
 *
 *   const vista = vistaActor(parecido, vistas, reglas)              // un grupo frente a lo visto
 *   const vista = vistaBusqueda(orden, pistas, vistas, reglas)      // lo que queda por buscar
 */
import { CERCANOS, type Parecido, type Pista, type Vista } from '@/dominio/amenazas'

/** Vistas y las usa, vistas y no las usa, y las suyas que no se han visto: con regla que las busque o sin ella. */
export type TipoMarca = 'comun' | 'vista' | 'con_regla' | 'sin_regla'
export const TIPOS: readonly TipoMarca[] = ['comun', 'vista', 'con_regla', 'sin_regla']

export interface Marca {
  tipo: TipoMarca
  /** De las que se han visto. */
  alertas: number
}

export interface VistaRueda {
  marcas: ReadonlyMap<string, Marca>
  /** Las técnicas unidas al centro, en el orden en que salen. */
  hilos: readonly string[]
  centro: { titulo: string; detalle: string }
  /** Quién las usa, para la leyenda: «APT29» o «alguno de ellos». */
  quien: string
}

function marcar(vistas: ReadonlyMap<string, Vista>, usa: (tecnica: string) => boolean, suyas: Iterable<string>, reglas: ReadonlyMap<string, number>) {
  const marcas = new Map<string, Marca>()
  for (const [id, { alertas }] of vistas) marcas.set(id, { tipo: usa(id) ? 'comun' : 'vista', alertas })
  for (const id of suyas) if (!marcas.has(id)) marcas.set(id, { tipo: reglas.get(id) ? 'con_regla' : 'sin_regla', alertas: 0 })
  return marcas
}

export function vistaActor({ grupo, comunes }: Parecido, vistas: ReadonlyMap<string, Vista>, reglas: ReadonlyMap<string, number>): VistaRueda {
  return {
    marcas: marcar(vistas, (id) => grupo.tecnicas.has(id), grupo.tecnicas, reglas),
    // En el orden en que se vieron: así entran al reproducir el ataque.
    hilos: [...vistas.keys()].filter((id) => comunes.includes(id)),
    centro: { titulo: grupo.nombre, detalle: `${comunes.length} de ${vistas.size}` },
    quien: grupo.nombre,
  }
}

export function vistaBusqueda(orden: readonly Parecido[], pistas: readonly Pista[], vistas: ReadonlyMap<string, Vista>, reglas: ReadonlyMap<string, number>): VistaRueda {
  const cercanos = orden.slice(0, CERCANOS)
  const ids = pistas.map((p) => p.tecnica)
  return {
    marcas: marcar(vistas, (id) => cercanos.some((p) => p.grupo.tecnicas.has(id)), ids, reglas),
    hilos: ids,
    centro: { titulo: 'Por buscar', detalle: String(ids.length) },
    quien: `alguno de los ${CERCANOS}`,
  }
}

/** Lo que mide la columna de una técnica, de 0 a 1: en logaritmo, porque van de una alerta a cientos. */
export const altura = (alertas: number, maximo: number) => (alertas > 0 ? 0.16 + 0.84 * (Math.log1p(alertas) / Math.log1p(Math.max(1, maximo))) : 0)

export const contarTipo = (v: VistaRueda, tipo: TipoMarca) => [...v.marcas.values()].filter((m) => m.tipo === tipo).length

/** Para quien no ve el dibujo. */
export function describirRueda(v: VistaRueda): string {
  const n = (tipo: TipoMarca) => contarTipo(v, tipo)
  return `Rueda de técnicas de ATT&CK. Centro: ${v.centro.titulo}, ${v.centro.detalle}. ${n('comun')} técnicas vistas que usa ${v.quien}, ${n('vista')} vistas que no usa, ${n('con_regla')} suyas sin ver con regla y ${n('sin_regla')} suyas sin ninguna regla.`
}
