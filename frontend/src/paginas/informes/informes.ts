/**
 * Lo que cuenta cada informe, visto desde aquí: qué técnicas nombra y si alguna regla las busca.
 *
 *   const informes = leerInformes(amenazas, catalogo, cobertura)
 *   porGrupo(filtrar(informes, { texto: 'phishing', cuales: 'con_huecos' }))
 *
 * El modelo que lee los informes no distingue subtécnicas, así que se mira la familia entera: `T1003` está cubierta si lo
 * está alguna de sus variantes.
 */
import { enSuFicha, type Amenazas, type GrupoAtaque, type Informe, type Leida } from '@/dominio/amenazas'
import { matriz, ocurreFuera, type Catalogo, type Cobertura, type EstadoTecnica } from '@/dominio/cobertura'
import { enumerar, sinTildes } from '@/dominio/texto'

import type { TipoMarca, VistaRueda } from '../inteligencia/vista'

export interface TecnicaLeida {
  id: string
  nombre: string
  estado: EstadoTecnica
  /** No la busca ninguna regla porque ocurre fuera de la red. */
  fuera: boolean
  alertas: number
  /** Cómo de claro estaba. Solo se guardó de los informes sobre un grupo de ATT&CK. */
  leida: Leida | undefined
  /** El grupo ya la tiene en su ficha de ATT&CK. */
  enFicha: boolean | undefined
}

export interface InformeLeido extends Informe {
  deQuien: GrupoAtaque | undefined
  /** Cuántos informes hay de ese grupo: lo leído de cada técnica los suma. */
  hermanos: number
  /** Primero las que no busca ninguna regla. */
  leidas: readonly TecnicaLeida[]
}

/** En qué grupo se enseña cada técnica. */
export type Situacion = 'hueco' | 'fuera' | 'con_regla' | 'vista'
export const SITUACIONES: readonly Situacion[] = ['hueco', 'fuera', 'con_regla', 'vista']
export const situacionDe = (t: Pick<TecnicaLeida, 'estado' | 'fuera'>): Situacion => (t.estado !== 'sin_regla' ? t.estado : t.fuera ? 'fuera' : 'hueco')
export const deSituacion = (i: InformeLeido, s: Situacion) => i.leidas.filter((t) => situacionDe(t) === s)

/** En la rueda llevan la misma marca que las de un grupo. */
export const MARCA: Record<EstadoTecnica, TipoMarca> = { sin_regla: 'sin_regla', con_regla: 'con_regla', vista: 'comun' }

/** Todos, primero el más reciente. */
export function leerInformes({ informes, grupos }: Amenazas, catalogo: Catalogo, cobertura: Cobertura): InformeLeido[] {
  const familias = new Map(matriz(catalogo, cobertura).flatMap((t) => t.tecnicas.map((x) => [x.id, x])))
  return informes
    .map((i): InformeLeido => {
      const deQuien = grupos.find((g) => g.id === i.grupo)
      const leidas = i.tecnicas
        .flatMap((id) => familias.get(id) ?? [])
        .map(({ id, nombre, estado, alertas }): TecnicaLeida => ({
          id,
          nombre,
          estado,
          alertas,
          fuera: estado === 'sin_regla' && ocurreFuera(catalogo.tecnicas[id].tacticas),
          leida: deQuien?.leidas.find((l) => l.tecnica === id),
          enFicha: deQuien && enSuFicha(deQuien, id),
        }))
        .sort((a, b) => SITUACIONES.indexOf(situacionDe(a)) - SITUACIONES.indexOf(situacionDe(b)) || (b.leida?.frases ?? 0) - (a.leida?.frases ?? 0) || a.id.localeCompare(b.id))
      return { ...i, deQuien, hermanos: informes.filter((x) => x.grupo !== null && x.grupo === i.grupo).length, leidas }
    })
    .sort((a, b) => b.fecha.localeCompare(a.fecha))
}

export type Cuales = 'todos' | 'con_huecos' | 'cubiertos'
export const tieneHuecos = (i: InformeLeido) => deSituacion(i, 'hueco').length > 0

export function filtrar(informes: readonly InformeLeido[], { texto, cuales }: { texto: string; cuales: Cuales }): InformeLeido[] {
  const buscado = sinTildes(texto.trim())
  return informes.filter((i) => {
    if (cuales !== 'todos' && tieneHuecos(i) !== (cuales === 'con_huecos')) return false
    const donde = [i.titulo, i.deQuien?.nombre, ...(i.deQuien?.alias ?? []), ...i.leidas.flatMap((t) => [t.id, t.nombre])]
    return donde.some((d) => d && sinTildes(d).includes(buscado))
  })
}

/** Los de un grupo con varios van juntos; después, el resto. */
export function porGrupo(informes: readonly InformeLeido[]): { titulo: string; informes: InformeLeido[] }[] {
  const deQuien = (i: InformeLeido) => (!i.deQuien ? 'Sin grupo en ATT&CK' : i.hermanos > 1 ? i.deQuien.nombre : 'Otros grupos')
  const orden = [...new Set(informes.filter((i) => i.hermanos > 1).map(deQuien)), 'Otros grupos', 'Sin grupo en ATT&CK']
  return orden.map((titulo) => ({ titulo, informes: informes.filter((i) => deQuien(i) === titulo) })).filter((g) => g.informes.length > 0)
}

/** La respuesta de la pantalla: ¿detectaríamos lo que describe? */
export function conclusion(i: InformeLeido): string {
  const huecos = deSituacion(i, 'hueco')
  const total = i.leidas.length
  const vistas = deSituacion(i, 'vista').length
  if (huecos.length > 0) return `Ninguna regla busca ${enumerar(huecos.map((t) => `«${t.nombre}»`))}`
  if (deSituacion(i, 'fuera').length > 0) return 'Hay reglas para todo lo que ocurre dentro de la red'
  if (vistas === total) return `Las ${total} técnicas que describe ya han saltado en las capturas`
  return `Hay reglas para las ${total} técnicas que describe, y ${vistas} ya han saltado`
}

export function vistaInforme(i: InformeLeido): VistaRueda {
  return {
    marcas: new Map(i.leidas.map((t) => [t.id, { tipo: MARCA[t.estado], alertas: t.alertas }])),
    hilos: [],
    centro: { titulo: String(i.leidas.length), detalle: 'técnicas' },
    quien: 'el informe',
  }
}
