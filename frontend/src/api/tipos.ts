/** Las horas de la demo (`/demo`), con la precisión que tienen de verdad. */

/**
 *   - `ms`: hora del evento con milisegundos (Sysmon);
 *   - `segundo`: el documento la da al segundo aunque el evento tuviera milisegundos (tabla del escenario §4);
 *   - `reconstruida`: la marcada con † en el escenario, a partir de `EventTime` y el desfase horario. No se puede ordenar
 *     con precisión dentro del segundo.
 */
export type Resolucion = 'ms' | 'segundo' | 'reconstruida'

export interface HoraDataset {
  /** `HH:MM:SS` o `HH:MM:SS.mmm`, UTC del dataset. */
  hora: string
  resolucion: Resolucion
}
