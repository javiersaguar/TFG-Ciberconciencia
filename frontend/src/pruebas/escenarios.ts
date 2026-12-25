/** Los escenarios y los incidentes reales, leídos de la copia, para las pruebas de `src/dominio/`. */
import { normalizarActividad } from '@/api/actividad'
import { parsearJsonl } from '@/api/copia'
import crudoDia1 from '@/api/datos/actividad-apt29-day1.json'
import crudoDia2 from '@/api/datos/actividad-apt29-day2.json'
import crudoEscenarios from '@/api/datos/escenarios.jsonl?raw'
import crudoEvidencias from '@/api/datos/evidencias.jsonl?raw'
import crudoIncidentes from '@/api/datos/incidentes.jsonl?raw'
import { normalizarEscenario } from '@/api/escenarios'
import { normalizarEvidencia, normalizarIncidente } from '@/api/incidentes'

export const ESCENARIOS = parsearJsonl(crudoEscenarios, 'escenarios.jsonl').map(normalizarEscenario)
export const DIA1 = ESCENARIOS.find((e) => e.id === 'apt29-day1')!
export const DIA2 = ESCENARIOS.find((e) => e.id === 'apt29-day2')!

export const INCIDENTES = parsearJsonl(crudoIncidentes, 'incidentes.jsonl').map(normalizarIncidente)
export const EVIDENCIAS = parsearJsonl(crudoEvidencias, 'evidencias.jsonl').map(normalizarEvidencia)
export const evidenciaDe = (id: string) => EVIDENCIAS.find((e) => e.incidente === id)!

export const ACTIVIDAD_DIA1 = normalizarActividad(crudoDia1)
export const ACTIVIDAD_DIA2 = normalizarActividad(crudoDia2)

/** `08:05:52` del día 2 (o del día 1) en milisegundos. */
export const hora = (hms: string) => Date.parse(`2020-05-02T${hms}Z`)
