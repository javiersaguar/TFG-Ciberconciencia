/** Horas «HH:MM:SS» de los hitos, para poder recorrer el tiempo entre dos. */
export function aSegundos(hora: string): number | null {
  const m = /^(\d{2}):(\d{2}):(\d{2})$/.exec(hora)
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null
}

export function aHora(segundos: number): string {
  const s = Math.floor(segundos)
  return [s / 3600, (s / 60) % 60, s % 60].map((x) => String(Math.floor(x)).padStart(2, '0')).join(':')
}
