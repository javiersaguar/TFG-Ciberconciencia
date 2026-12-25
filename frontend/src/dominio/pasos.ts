/**
 * Los pasos del atacante y las medidas, en palabras. El razonador (`graph/datalog/attack.dl` y `attack_v2.dl`) da el
 * nombre de la regla, el estado que concluye y un detalle sin tildes; aquí están las doce reglas que puede usar.
 */
import { leerEstado, type Base, type Escenario, type Paso } from './escenario'
import { baseEn, type Medida } from './razonador'

const TITULO: Record<string, (quien: string) => string> = {
  acceso_inicial_usuario: (equipo) => `Entra en ${equipo}`,
  escalada_vulnerabilidad: (equipo) => `Se hace administrador de ${equipo}`,
  escalada_sesion_admin: (equipo) => `Se hace administrador de ${equipo}`,
  robo_credenciales: (cuenta) => `Roba la contraseña de ${cuenta}`,
  credenciales_del_dominio: (cuenta) => `Copia la contraseña de ${cuenta} del controlador de dominio`,
  movimiento_lateral_credenciales: (equipo) => `Salta a ${equipo} con una contraseña robada`,
  movimiento_lateral_rdp: (equipo) => `Salta a ${equipo} por escritorio remoto`,
  explotacion_remota: (equipo) => `Aprovecha una vulnerabilidad de ${equipo}`,
  dominio_por_vulnerabilidad: () => 'Toma el control del dominio',
  dominio_por_credenciales: () => 'Toma el control del dominio',
  dominio_por_controlador: () => 'Toma el control del dominio',
  dominio_administra_equipos: (equipo) => `Entra en ${equipo} como administrador del dominio`,
}
export const REGLAS_RAZONADOR = Object.keys(TITULO)

/** Una regla que no se conozca se enseña con su nombre, sin inventar qué hace. */
export function tituloPaso({ regla, concluye }: Pick<Paso, 'regla' | 'concluye'>): string {
  const estado = leerEstado(concluye)
  const quien = estado.tipo === 'equipo' ? estado.equipo : estado.tipo === 'cuenta' ? estado.cuenta : ''
  return Object.hasOwn(TITULO, regla) ? TITULO[regla](quien) : `${regla} (${concluye})`
}

/** Solo se corrigen las frases del razonador, nunca los nombres de equipo o de usuario que llevan dentro. */
const FRASES: readonly [RegExp, string][] = [
  [/^sesion /, 'sesión '],
  [/^replicacion /, 'replicación '],
  [/ ya entro por RDP /, ' ya entró por RDP '],
  [/ \(conexion_observada\)$/, ', conexión observada'],
  [/ \(misma_subred\)$/, ', en la misma subred, sin conexión observada'],
]

/** En qué se apoya un paso, con las tildes que el razonador no lleva. */
export function fraseDetalle(regla: string, detalle: string): string {
  if (!detalle) return regla === 'dominio_administra_equipos' ? 'Quien controla el dominio administra sus equipos' : ''
  const texto = FRASES.reduce((t, [mal, bien]) => t.replace(mal, bien), detalle)
  // Solo las frases propias empiezan en mayúscula: un nombre de usuario se deja como es.
  return /^(sesión|replicación|administrador) /.test(texto) ? texto[0].toUpperCase() + texto.slice(1) : texto
}

/** En qué se apoya el paso en ese momento. */
export const detallePaso = (paso: Paso, momento: number): string => fraseDetalle(paso.regla, baseEn(paso, momento).detalle)

/** Por qué es posible un paso que ningún incidente demuestra. */
export const POSIBLE: Record<Base, string> = {
  observado: 'Los datos muestran que puede hacerlo, pero ninguna detección confirma que lo haya hecho.',
  inferido: 'Supone que nada filtra el tráfico dentro de la subred.',
  sintetico: 'La vulnerabilidad se le asignó al equipo para el proyecto: no sale de los datos.',
}

/** `Zerologon` para `CVE-2020-1472`, si el escenario la conoce. */
export const nombreVulnerabilidad = (e: Escenario, cve: string) => e.vulnerabilidades.find((v) => v.cve === cve)?.nombre ?? cve

/** `Aislar UTICA`, `Cambiar la contraseña de kmalone`, `Corregir Zerologon`. */
export function nombreMedida(e: Escenario, { tipo, valor }: Medida): string {
  if (tipo === 'aislar') return `Aislar ${valor}`
  if (tipo === 'cuenta') return `Cambiar la contraseña de ${valor}`
  return `Corregir ${nombreVulnerabilidad(e, valor)}`
}
