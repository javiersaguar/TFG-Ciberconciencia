/** La hora de este equipo: el flujo de ejemplo pasa «ahora», no en la hora de una captura. */
const FORMATO = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
export const horaLocal = (ms: number) => FORMATO.format(ms)
