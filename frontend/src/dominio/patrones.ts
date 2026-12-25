/** Los tres tipos de incidente que reconoce la correlación, con el nombre que ve el analista. */
export const PATRONES = ['P1', 'P2', 'P3'] as const
export type Patron = (typeof PATRONES)[number]

export const NOMBRE_PATRON: Record<Patron, string> = {
  P1: 'Robo de credenciales',
  P2: 'Movimiento lateral',
  P3: 'Escalada y persistencia',
}

/** Qué significa cada uno, para quien no lo conozca. */
export const QUE_ES: Record<Patron, string> = {
  P1: 'Alguien ha intentado copiar las contraseñas o las claves que guarda el equipo.',
  P2: 'Alguien ha pasado de un equipo a otro usando una cuenta o un servicio remoto.',
  P3: 'Alguien ha explorado el equipo y ha conseguido más permisos o una forma de volver a entrar.',
}

/** Título de un incidente a partir de su patrón y sus equipos (en P2, origen y destino). */
export function tituloIncidente({ patron, equipos }: { patron: Patron; equipos: readonly string[] }): string {
  if (patron === 'P2' && equipos.length === 2) return `Movimiento lateral de ${equipos[0]} a ${equipos[1]}`
  return `${NOMBRE_PATRON[patron]} en ${equipos.join(' y ')}`
}

/** El mismo título dentro de una frase: «el robo de credenciales en UTICA». */
export function incidenteEnFrase(i: { patron: Patron; equipos: readonly string[] }): string {
  const titulo = tituloIncidente(i)
  return `${i.patron === 'P3' ? 'la' : 'el'} ${titulo[0].toLowerCase()}${titulo.slice(1)}`
}
