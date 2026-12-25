/**
 * Rutas del portal. Todas cuelgan del marco (`AppShell`), que las agrupa en cinco secciones (`shell/navegacion.ts`).
 *
 * CARGA DIFERIDA: cada página es un chunk aparte (`paginasDiferidas.tsx`) y el shell la espera con un `Suspense`.
 */
import { createBrowserRouter, createMemoryRouter, type RouteObject } from 'react-router'

import { AppShell } from '@/componentes/shell/AppShell'
import {
  PaginaActores,
  PaginaAlertas,
  PaginaAtaque,
  PaginaAttack,
  PaginaCopiloto,
  PaginaCronologia,
  PaginaEvaluacion,
  PaginaGrafo,
  PaginaIncidentes,
  PaginaIndicadores,
  PaginaInformes,
  PaginaMundo,
  PaginaNoEncontrado,
  PaginaObservabilidad,
  PaginaProyecto,
  PaginaRed,
  PaginaRespuesta,
  PaginaResumen,
} from '@/paginasDiferidas'

export const rutas: RouteObject[] = [
  { path: '/demo', lazy: async () => ({ Component: (await import('@/paginas/demo/PortalDemo')).default }) },
  {
    element: <AppShell />,
    children: [
      { index: true, element: <PaginaResumen /> },
      { path: 'conciencia', element: <PaginaRed /> },
      { path: 'mapa', element: <PaginaMundo /> },
      { path: 'incidentes', element: <PaginaIncidentes /> },
      { path: 'alertas', element: <PaginaAlertas /> },
      { path: 'ataque', element: <PaginaAtaque /> },
      { path: 'cronologia', element: <PaginaCronologia /> },
      { path: 'attack', element: <PaginaAttack /> },
      { path: 'respuesta', element: <PaginaRespuesta /> },
      { path: 'copiloto', element: <PaginaCopiloto /> },
      { path: 'proyecto', element: <PaginaProyecto /> },
      { path: 'evaluacion', element: <PaginaEvaluacion /> },
      { path: 'grafo', element: <PaginaGrafo /> },
      { path: 'observabilidad', element: <PaginaObservabilidad /> },
      { path: 'inteligencia', element: <PaginaActores /> },
      { path: 'informes', element: <PaginaInformes /> },
      { path: 'indicadores', element: <PaginaIndicadores /> },
      { path: '*', element: <PaginaNoEncontrado /> },
    ],
  },
]

/** El enrutador del navegador (producción y desarrollo). */
export function crearEnrutador() {
  return createBrowserRouter(rutas)
}

/** Un enrutador en memoria con las mismas rutas, para los tests (`initialEntries` marca dónde empieza). */
export function crearEnrutadorEnMemoria(initialEntries: string[] = ['/']) {
  return createMemoryRouter(rutas, { initialEntries })
}
