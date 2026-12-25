/**
 * Las páginas, cada una en su propio chunk (`React.lazy`). Van en un módulo aparte de `rutas.tsx` para que Fast
 * Refresh siga funcionando (un módulo que exporta componentes no debe exportar también funciones).
 *
 * Así cada pantalla descarga solo lo suyo: ni React Flow ni three.js entran hasta que hacen falta. El shell espera a
 * cada página con un `Suspense` (`AppShell.tsx`).
 */
import { lazy } from 'react'

export const PaginaResumen = lazy(() => import('@/paginas/resumen/PaginaResumen'))
export const PaginaRed = lazy(() => import('@/paginas/red/PaginaRed'))
export const PaginaMundo = lazy(() => import('@/paginas/mundo/PaginaMundo'))
export const PaginaAtaque = lazy(() => import('@/paginas/ataque/PaginaAtaque'))
export const PaginaIncidentes = lazy(() => import('@/paginas/incidentes/PaginaIncidentes'))
export const PaginaAlertas = lazy(() => import('@/paginas/alertas/PaginaAlertas'))
export const PaginaCronologia = lazy(() => import('@/paginas/cronologia/PaginaCronologia'))
export const PaginaAttack = lazy(() => import('@/paginas/attack/PaginaAttack'))
export const PaginaRespuesta = lazy(() => import('@/paginas/respuesta/PaginaRespuesta'))
export const PaginaCopiloto = lazy(() => import('@/paginas/copiloto/PaginaCopiloto'))
export const PaginaProyecto = lazy(() => import('@/paginas/proyecto/PaginaProyecto'))
export const PaginaEvaluacion = lazy(() => import('@/paginas/evaluacion/PaginaEvaluacion'))
export const PaginaGrafo = lazy(() => import('@/paginas/grafo/PaginaGrafo'))
export const PaginaObservabilidad = lazy(() => import('@/paginas/observabilidad/PaginaObservabilidad'))
export const PaginaActores = lazy(() => import('@/paginas/inteligencia/PaginaActores'))
export const PaginaInformes = lazy(() => import('@/paginas/informes/PaginaInformes'))
export const PaginaIndicadores = lazy(() => import('@/paginas/indicadores/PaginaIndicadores'))
export const PaginaNoEncontrado = lazy(() => import('@/paginas/no-encontrado/PaginaNoEncontrado'))
