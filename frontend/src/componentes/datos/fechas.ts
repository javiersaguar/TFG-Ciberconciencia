/**
 * Fechas ISO de la API, escritas en UTC. (`hora.ts` es para las horas sueltas de las exportaciones de octubre.)
 */
const dia = (iso: string) => new Date(iso).toISOString().slice(0, 10)

/** `2020-05-02T03:08:34.120Z` → `03:08:34`. Al segundo: se juntan eventos con y sin milisegundos. */
export const horaUtc = (iso: string) => new Date(iso).toISOString().slice(11, 19)

/** El día y el tramo horario (UTC). El día del final solo se escribe si es otro. */
export function tramo(desde: string, hasta: string): { dia: string; horas: string } {
  const [a, b] = [dia(desde), dia(hasta)]
  if (a === b && horaUtc(desde) === horaUtc(hasta)) return { dia: a, horas: horaUtc(desde) }
  return { dia: a, horas: `${horaUtc(desde)} → ${a === b ? '' : `${b} `}${horaUtc(hasta)}` }
}
