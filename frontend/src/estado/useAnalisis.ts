/**
 * Lo que se sabe y lo que se puede hacer en un momento: el razonador aplicado a lo que se está mirando.
 *
 *   const { punto, plan, situacion } = useAnalisis(escenario, momento)
 */
import { useMemo } from 'react'

import type { Escenario } from '@/dominio/escenario'
import { recomendar } from '@/dominio/plan'
import { situar } from '@/dominio/razonador'
import { componer } from '@/dominio/situacion'

import { useDescartados } from './triaje'

const NINGUNO: readonly string[] = []

/** `tomados`: equipos que se supone que también ha tomado. */
export function useAnalisis(e: Escenario, momento: number, tomados: readonly string[] = NINGUNO) {
  const descartados = useDescartados()
  const clave = tomados.join()
  return useMemo(() => {
    const supuestos = { descartados, tomados: clave ? clave.split(',') : [] }
    const punto = situar(e, momento, supuestos)
    const plan = recomendar(e, punto)
    return { punto, plan, supuestos, situacion: componer(e, punto, plan.actual, plan.actual, supuestos) }
  }, [e, momento, descartados, clave])
}
