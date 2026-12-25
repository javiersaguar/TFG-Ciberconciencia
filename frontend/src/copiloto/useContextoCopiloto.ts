/**
 * Lo que el Copiloto sabe ahora mismo de un caso, con sus señales por mirar.
 *
 *   const { contexto, senales, error, reintentar } = useContextoCopiloto('dia2')
 *
 * De una captura real, hasta el momento que marca la página (`?t=`); de la simulación, en su instante y con las medidas
 * que se le hayan aplicado.
 */
import { useMemo } from 'react'
import { useLocation, useSearchParams } from 'react-router'

import { useActividad } from '@/api/actividad'
import { useEvidencia, useEvidencias, useIncidentes } from '@/api/incidentes'
import { situar } from '@/dominio/razonador'
import { CASOS, leerCaso, type IdCaso } from '@/estado/caso'
import { escribirMomento, leerMomento } from '@/estado/momento'
import { useDescartados } from '@/estado/triaje'
import { useEscenario } from '@/estado/useEscenario'
import { useEstadoSimulaciones } from '@/paginas/conciencia/estadoSimulaciones'
import { HELIOS } from '@/paginas/conciencia/organizaciones/helios'
import { evaluar } from '@/paginas/conciencia/simulacion'
import { leerInstante } from '@/paginas/respuesta/simulado'

import { contextoReal, contextoSimulado } from './contexto'
import { CASOS_COPILOTO, useCopiloto } from './estado'
import { pasosSinPatron, senalesReales } from './senales'
import type { ContextoCopiloto, SeleccionContexto } from './tipos'

const NADA: readonly string[] = []

export function useContextoCopiloto(caso: IdCaso, seleccion?: SeleccionContexto): { contexto?: ContextoCopiloto; error: Error | null; reintentar: () => void } {
  const [params] = useSearchParams()
  const { pathname } = useLocation()
  const dePagina = leerCaso(params, CASOS_COPILOTO)
  const { descartadas } = useCopiloto()
  const quitadas = descartadas[caso]

  // --- Capturas reales
  const { escenario, error: errorEscenario, refetch: otraVezEscenario } = useEscenario(caso)
  const incidentes = useIncidentes()
  const actividad = useActividad(escenario?.id)
  const lista = incidentes.data?.incidentes
  const suyos = useMemo(() => (escenario && lista ? lista.filter((i) => i.captura === escenario.captura).map((i) => i.id) : NADA), [escenario, lista])
  const propias = useEvidencias(suyos)
  // El incidente elegido puede ser de otra captura: se lee aparte para poder explicarlo.
  const ajeno = seleccion?.tipo === 'incidente' && escenario && lista && !suyos.includes(seleccion.id) && lista.some((i) => i.id === seleccion.id) ? seleccion.id : undefined
  const deFuera = useEvidencia(ajeno).data
  const descartados = useDescartados()

  // El momento de la página solo cuenta si la página habla del mismo caso.
  const momento = escenario ? leerMomento(dePagina === caso ? params.get('t') : null, escenario) : 0
  const real = useMemo(() => {
    if (caso === 'helios' || !escenario || !lista || !actividad.data || !propias.evidencias) return undefined
    const pruebas = deFuera ? new Map([...propias.evidencias, [deFuera.incidente, deFuera]]) : propias.evidencias
    const base = contextoReal({ caso, escenario, punto: situar(escenario, momento, { descartados }), actividad: actividad.data, incidentes: lista, pruebas, descartados, t: escribirMomento(momento, escenario) })
    return { ...base, senales: senalesReales({ escenario, actividad: actividad.data, incidentes: base.razonador.incidentes, momento }, base) }
  }, [caso, escenario, lista, actividad.data, propias.evidencias, deFuera, momento, descartados])

  // --- Simulación
  // En la red manda su reloj, y sin empezar no ha pasado nada. En las demás páginas se mira hasta donde diga la URL, por
  // donde vaya la simulación o, si no se ha tocado, el ataque entero.
  const sim = useEstadoSimulaciones().simulaciones[HELIOS.id]
  const instante = pathname === '/conciencia' ? Math.floor(sim?.tiempo ?? 0) : leerInstante(dePagina === 'helios' ? params.get('t') : null, HELIOS, sim?.tiempo)
  const acciones = sim?.acciones
  const simulado = useMemo(() => {
    if (caso !== 'helios') return undefined
    return { ...contextoSimulado(HELIOS, instante, acciones), nombre: CASOS.helios.titulo, senales: pasosSinPatron(HELIOS, evaluar(HELIOS, instante, acciones ?? [])) }
  }, [caso, instante, acciones])

  const base = simulado ?? real
  const contexto = useMemo(() => base && { ...base, seleccion, senales: base.senales.filter((s) => !quitadas?.includes(s.id)) }, [base, seleccion, quitadas])
  const error = caso === 'helios' ? null : (errorEscenario ?? incidentes.error ?? actividad.error ?? propias.error)
  return {
    contexto,
    error,
    reintentar: () => {
      void otraVezEscenario()
      void incidentes.refetch()
      void actividad.refetch()
      void propias.refetch()
    },
  }
}
