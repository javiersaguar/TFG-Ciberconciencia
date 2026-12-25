/**
 * Lo que encuentra la búsqueda (Ctrl/Cmd + K): apartados, equipos, incidentes, grupos y técnicas de ATT&CK, cada uno con
 * su destino, y las acciones del portal. Sin tildes ni mayúsculas, y con todas las palabras. Si se pega una dirección, un
 * dominio o un hash, lo primero es comprobarlo. Funciones puras.
 */
import type { GrupoAtaque } from '@/dominio/amenazas'
import type { Catalogo, Cobertura } from '@/dominio/cobertura'
import type { Incidente } from '@/dominio/incidente'
import { desactivar, limpiar, tipoDe } from '@/dominio/indicador'
import { NOMBRE_PATRON, tituloIncidente } from '@/dominio/patrones'
import { miles, sinTildes } from '@/dominio/texto'
import type { Extra } from '@/estado/caso'

import { SECCIONES } from './navegacion'

export type TipoComando = 'accion' | 'seccion' | 'equipo' | 'incidente' | 'grupo' | 'tecnica'

export interface Comando {
  id: string
  tipo: TipoComando
  titulo: string
  detalle?: string
  /** A dónde lleva. Sin ella es una acción. */
  ruta?: string
  extra?: Extra
  accion?: 'copiloto' | 'presentacion'
  /** Para el Copiloto: la pregunta tal como se ha escrito. */
  pregunta?: string
  /** Otras palabras por las que se encuentra. */
  claves?: string
}

export const TITULO_TIPO: Record<TipoComando, string> = { accion: 'Acciones', seccion: 'Ir a', equipo: 'Equipos', incidente: 'Incidentes', grupo: 'Grupos de ATT&CK', tecnica: 'Técnicas de ATT&CK' }
const ORDEN: readonly TipoComando[] = ['accion', 'seccion', 'equipo', 'incidente', 'grupo', 'tecnica']
/** Los que solo salen al escribir: son demasiados para enseñarlos de entrada. */
const AL_ESCRIBIR: readonly TipoComando[] = ['incidente', 'grupo', 'tecnica']
/** Cuántos salen de cada tipo: con más, la lista deja de servir para elegir. */
const LIMITE: Record<TipoComando, number> = { accion: 4, seccion: 16, equipo: 6, incidente: 8, grupo: 6, tecnica: 10 }

const ACCIONES: readonly Comando[] = [
  { id: 'accion:copiloto', tipo: 'accion', titulo: 'Preguntar al Copiloto', detalle: 'Ctrl I', accion: 'copiloto', claves: 'chat asistente' },
  { id: 'accion:presentacion', tipo: 'accion', titulo: 'Iniciar la presentación', detalle: 'Recorrido guiado por el portal', accion: 'presentacion', claves: 'demo tour guiado modo' },
]

const EQUIPOS: readonly { nombre: string; papel: string }[] = [
  { nombre: 'NEWYORK', papel: 'Controlador de dominio' },
  { nombre: 'UTICA', papel: 'Puesto de usuario' },
  { nombre: 'SCRANTON', papel: 'Puesto de usuario' },
  { nombre: 'NASHUA', papel: 'Puesto de usuario' },
]

export function comandosBase(): Comando[] {
  return [
    ...ACCIONES,
    ...SECCIONES.flatMap((s) => s.apartados.map((a): Comando => ({ id: `seccion:${a.ruta}`, tipo: 'seccion', titulo: a.titulo, detalle: a.descripcion, ruta: a.ruta, claves: `${s.titulo} ${a.claves ?? ''}` }))),
    ...EQUIPOS.map((e): Comando => ({ id: `equipo:${e.nombre}`, tipo: 'equipo', titulo: e.nombre, detalle: e.papel, ruta: '/ataque', extra: { sel: `host-${e.nombre.toLowerCase()}` }, claves: 'host máquina' })),
  ]
}

export const comandosIncidentes = (incidentes: readonly Incidente[], nombreCaptura: (id: string) => string): Comando[] =>
  incidentes.map((i) => ({
    id: `incidente:${i.id}`,
    tipo: 'incidente',
    titulo: tituloIncidente(i),
    detalle: `Prioridad ${Math.round(i.puntuacion * 100)}. ${nombreCaptura(i.captura)}`,
    ruta: '/incidentes',
    extra: { id: i.id },
    claves: `${i.captura} ${NOMBRE_PATRON[i.patron]} ${i.patron} ${i.tecnicas.join(' ')}`,
  }))

/** Los de ATT&CK, también por sus otros nombres. */
export const comandosGrupos = (grupos: readonly GrupoAtaque[]): Comando[] =>
  grupos.map((g) => ({
    id: `grupo:${g.id}`,
    tipo: 'grupo',
    titulo: g.nombre,
    detalle: g.alias.length > 0 ? g.alias.slice(0, 4).join(', ') : `${g.tecnicas.size} técnicas`,
    ruta: '/inteligencia',
    extra: { actor: g.id },
    claves: `${g.id} ${g.alias.join(' ')} actor atacante`,
  }))

/** Todas las de ATT&CK, tengan regla o no: así se sabe también lo que no se cubre. */
export function comandosTecnicas(catalogo: Catalogo, cobertura: Cobertura): Comando[] {
  const datos = new Map(cobertura.tecnicas.map((t) => [t.id, t]))
  return Object.entries(catalogo.tecnicas)
    .map(([id, { nombre, tacticas }]) => ({ id, nombre, tacticas, alertas: datos.get(id)?.alertas ?? 0, reglas: datos.get(id)?.reglas ?? 0 }))
    .sort((a, b) => b.alertas - a.alertas || b.reglas - a.reglas)
    .map((t) => ({
      id: `tecnica:${t.id}`,
      tipo: 'tecnica',
      titulo: `${t.id} ${t.nombre}`,
      detalle: t.alertas > 0 ? `${miles(t.alertas)} ${t.alertas === 1 ? 'alerta' : 'alertas'}` : t.reglas > 0 ? 'Con regla, sin alertas' : 'Sin regla',
      ruta: '/attack',
      extra: { tecnica: t.id },
      claves: t.tacticas.join(' '),
    }))
}

const comprobar = (valor: string): Comando => ({ id: 'accion:indicador', tipo: 'accion', titulo: 'Comprobar el indicador', detalle: desactivar(valor), ruta: '/indicadores', extra: { buscar: valor } })
/** Lo escrito, como pregunta para el Copiloto. */
const preguntar = (consulta: string): Comando => ({ id: 'accion:pregunta', tipo: 'accion', titulo: `Preguntar «${consulta}»`, detalle: 'Al Copiloto', accion: 'copiloto', pregunta: consulta })
const PARECE_PREGUNTA = /^[¿?]|\?$|^(que|como|cuando|cuanto|donde|quien|hasta|hubo|explica\w*|cuentame|y si|me fio)\b/

/**
 * Sin consulta, las acciones, los apartados y los equipos. Con ella, lo que tenga todas las palabras, por tipos: primero
 * los tipos con algo que se llama así, y después los que solo lo mencionan.
 */
export function buscarComandos(comandos: readonly Comando[], consulta: string): Comando[] {
  const limpia = consulta.trim()
  const palabras = sinTildes(limpia).split(/\s+/).filter(Boolean)
  if (palabras.length === 0) return comandos.filter((c) => !AL_ESCRIBIR.includes(c.tipo))

  const hallados = comandos.flatMap((c, orden) => {
    const titulo = sinTildes(c.titulo)
    const todo = `${titulo} ${sinTildes(c.detalle ?? '')} ${sinTildes(c.claves ?? '')}`
    if (!palabras.every((p) => todo.includes(p))) return []
    // Primero lo que empieza así, después lo que tiene una palabra que empieza así.
    return [{ c, seLlama: palabras.every((p) => titulo.includes(p)), puntos: titulo.startsWith(palabras[0]) ? 0 : titulo.split(/[\s.]+/).some((w) => w.startsWith(palabras[0])) ? 1 : 2, orden }]
  })
  const seLlaman = new Set(hallados.filter((h) => h.seLlama).map((h) => h.c.tipo))
  const puesto = (tipo: TipoComando) => ORDEN.indexOf(tipo) + (seLlaman.has(tipo) ? 0 : ORDEN.length)
  hallados.sort((a, b) => puesto(a.c.tipo) - puesto(b.c.tipo) || a.puntos - b.puntos || a.orden - b.orden)
  const cuenta = new Map<TipoComando, number>()
  const lista = hallados.flatMap(({ c }) => {
    const n = (cuenta.get(c.tipo) ?? 0) + 1
    cuenta.set(c.tipo, n)
    return n <= LIMITE[c.tipo] ? [c] : []
  })
  if (tipoDe(limpiar(limpia))) return [comprobar(limpiar(limpia)), ...lista]
  if (PARECE_PREGUNTA.test(sinTildes(limpia))) return [preguntar(limpia), ...lista]
  return lista.length ? lista : [preguntar(limpia)]
}
