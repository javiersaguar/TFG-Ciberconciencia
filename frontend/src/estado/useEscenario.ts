/** El escenario del caso elegido: la red, los incidentes y los pasos de un ataque real. */
import { useEscenarios } from '@/api/escenarios'

import { CASOS, type IdCaso } from './caso'

export function useEscenario(caso: IdCaso) {
  const { data, isPending, error, refetch } = useEscenarios()
  return { escenario: data?.escenarios.find((e) => e.id === CASOS[caso].escenario), isPending, error, refetch }
}
