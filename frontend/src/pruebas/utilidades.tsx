/**
 * Utilidades para los tests de la SPA:
 *
 *   renderizarRutas('/observabilidad')              // toda la aplicación, en memoria, en esa ruta
 *   renderizarConProveedores(<MiComponente />)      // un componente suelto con TanStack Query
 *
 * No hace falta simular `fetch`: en los tests no hay API y se lee la copia que va con el portal (`api/copia.ts`).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, renderHook, type RenderOptions } from '@testing-library/react'
import { useState, type ReactElement, type ReactNode } from 'react'
import { MemoryRouter, RouterProvider } from 'react-router'

import { ProveedorPistas } from '@/componentes/Pista'
import { crearEnrutadorEnMemoria } from '@/rutas'

/** Cliente de consultas para tests: sin reintentos ni caché entre tests. */
export function crearClientePruebas() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0, staleTime: 0 },
      mutations: { retry: false },
    },
  })
}

export function Proveedores({ children, cliente }: { children: ReactNode; cliente?: QueryClient }) {
  const [clienteConsultas] = useState(() => cliente ?? crearClientePruebas())
  return (
    <QueryClientProvider client={clienteConsultas}>
      <ProveedorPistas>{children}</ProveedorPistas>
    </QueryClientProvider>
  )
}

interface OpcionesRender extends Omit<RenderOptions, 'wrapper'> {
  ruta?: string
  cliente?: QueryClient
}

/** Renderiza un componente suelto con TanStack Query y un `MemoryRouter`. */
export function renderizarConProveedores(ui: ReactElement, { ruta = '/', cliente, ...opciones }: OpcionesRender = {}) {
  return render(ui, {
    wrapper: ({ children }) => (
      <Proveedores cliente={cliente}>
        <MemoryRouter initialEntries={[ruta]}>{children}</MemoryRouter>
      </Proveedores>
    ),
    ...opciones,
  })
}

/** Un hook suelto que pide datos. */
export const renderizarHook = <T,>(usar: () => T) => renderHook(usar, { wrapper: Proveedores })

/** Renderiza la aplicación completa (rutas reales) empezando en `ruta`. Devuelve también el enrutador. */
export function renderizarRutas(ruta = '/', cliente?: QueryClient) {
  const enrutador = crearEnrutadorEnMemoria([ruta])
  const resultado = render(
    <Proveedores cliente={cliente}>
      <RouterProvider router={enrutador} />
    </Proveedores>,
  )
  return { ...resultado, enrutador }
}
