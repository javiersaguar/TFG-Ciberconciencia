/**
 * Los pasos de una ruta en palabras. El razonador (`graph/datalog/attack.dl` y `attack_v2.dl`) da el nombre de la
 * regla, el estado que concluye y un detalle sin tildes; aquí están las doce reglas que puede usar.
 */
import type { BasePaso, PasoRuta } from '@/api/rutas'

const TITULO: Record<string, (quien: string) => string> = {
  acceso_inicial_usuario: (equipo) => `Entra en ${equipo}`,
  escalada_vulnerabilidad: (equipo) => `Se hace administrador de ${equipo}`,
  escalada_sesion_admin: (equipo) => `Se hace administrador de ${equipo}`,
  robo_credenciales: (usuario) => `Roba las credenciales de ${usuario}`,
  credenciales_del_dominio: (usuario) => `Copia las credenciales de ${usuario} del controlador de dominio`,
  movimiento_lateral_credenciales: (equipo) => `Salta a ${equipo} con credenciales robadas`,
  movimiento_lateral_rdp: (equipo) => `Salta a ${equipo} por escritorio remoto`,
  explotacion_remota: (equipo) => `Explota una vulnerabilidad de ${equipo}`,
  dominio_por_vulnerabilidad: () => 'Toma el control del dominio',
  dominio_por_credenciales: () => 'Toma el control del dominio',
  dominio_por_controlador: () => 'Toma el control del dominio',
  dominio_administra_equipos: (equipo) => `Administra ${equipo} desde el dominio`,
}
export const REGLAS = Object.keys(TITULO)

/** Una regla que no se conozca se enseña con su nombre, sin inventar qué hace. */
export function tituloPaso({ regla, conclusion }: PasoRuta): string {
  const quien = conclusion.split(':')[1] ?? ''
  return Object.hasOwn(TITULO, regla) ? TITULO[regla](quien) : `${regla} (${conclusion})`
}

/** Solo se corrigen las frases del razonador, nunca los nombres de equipo o de usuario que llevan dentro. */
const FRASES: [RegExp, string][] = [
  [/^sesion /, 'sesión '],
  [/^replicacion /, 'replicación '],
  [/ ya entro por RDP /, ' ya entró por RDP '],
  [/ \(conexion_observada\)$/, ', conexión observada'],
  [/ \(misma_subred\)$/, ', misma subred sin conexión observada'],
]
export function detallePaso({ regla, detalle }: PasoRuta): string {
  if (!detalle) return regla === 'dominio_administra_equipos' ? 'Quien controla el dominio administra sus equipos' : ''
  const texto = FRASES.reduce((t, [mal, bien]) => t.replace(mal, bien), detalle)
  // Solo las frases propias empiezan en mayúscula: un nombre de usuario se deja como es.
  return /^(sesión|replicación|administrador) /.test(texto) ? texto[0].toUpperCase() + texto.slice(1) : texto
}

/** Por qué es posible un paso que no se ha confirmado. */
export const POSIBLE: Record<BasePaso, string> = {
  observado: 'Posible: ninguna detección lo confirma.',
  inferido: 'Posible: supone que nada filtra el tráfico dentro de la subred.',
  sintetico: 'Posible: la vulnerabilidad se le asignó al equipo para el proyecto, no sale de los datos.',
}
