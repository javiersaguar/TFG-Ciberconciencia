/**
 * Cuenta en segundo plano las señales por mirar del caso, para el número del botón. No pinta nada. Se carga en diferido
 * y solo donde los datos ya están: la portada no lo descarga.
 */
import { useEffect } from 'react'

import { useCopiloto } from './estado'
import { useContextoCopiloto } from './useContextoCopiloto'

export default function VigiaCopiloto() {
  const { caso, fijarAvisos } = useCopiloto()
  const { contexto } = useContextoCopiloto(caso)
  const cuantas = contexto?.senales.length
  useEffect(() => {
    if (cuantas !== undefined) fijarAvisos(caso, cuantas)
  }, [caso, cuantas, fijarAvisos])
  return null
}
