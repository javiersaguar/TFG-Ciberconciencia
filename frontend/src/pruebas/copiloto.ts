/** Lo que sabe el Copiloto de cada caso, con los datos reales de la copia, para las pruebas de `src/copiloto/`. */
import crudoCatalogo from '@/api/datos/attack-catalogo-v19.json'
import crudaCobertura from '@/api/datos/cobertura.json'
import crudaFiabilidad from '@/api/datos/fiabilidad.json'
import { normalizarCatalogo, normalizarCobertura, normalizarFiabilidad } from '@/api/cobertura'
import { contextoReal, contextoSimulado } from '@/copiloto/contexto'
import { pasosSinPatron, senalesReales } from '@/copiloto/senales'
import type { ContextoCopiloto } from '@/copiloto/tipos'
import { situar } from '@/dominio/razonador'
import { HELIOS } from '@/paginas/conciencia/organizaciones/helios'
import { evaluar } from '@/paginas/conciencia/simulacion'

import { AMENAZAS } from './amenazas'
import { ACTIVIDAD_DIA1, ACTIVIDAD_DIA2, DIA1, DIA2, EVIDENCIAS, hora, INCIDENTES } from './escenarios'

const cobertura = normalizarCobertura(crudaCobertura)
const fiabilidad = normalizarFiabilidad(crudaFiabilidad)
const catalogo = normalizarCatalogo(crudoCatalogo)

/** Un día de APT29 hasta una hora (`08:10:00`); sin ella, entero. */
export function contextoDe(caso: 'dia1' | 'dia2', hms?: string): ContextoCopiloto {
  const escenario = caso === 'dia2' ? DIA2 : DIA1
  const actividad = caso === 'dia2' ? ACTIVIDAD_DIA2 : ACTIVIDAD_DIA1
  const momento = hms ? hora(hms) : escenario.fin
  const base = contextoReal({
    caso,
    escenario,
    punto: situar(escenario, momento),
    actividad,
    incidentes: INCIDENTES,
    pruebas: new Map(EVIDENCIAS.map((e) => [e.incidente, e])),
  })
  return {
    ...base,
    amenazas: AMENAZAS,
    razonador: { ...base.razonador, cobertura, fiabilidad, catalogo },
    senales: senalesReales({ escenario, actividad, incidentes: base.razonador.incidentes, momento }, base),
  }
}

/** La simulación, en su segundo `t`. */
export const contextoHelios = (t: number): ContextoCopiloto => ({ ...contextoSimulado(HELIOS, t), senales: pasosSinPatron(HELIOS, evaluar(HELIOS, t)) })
