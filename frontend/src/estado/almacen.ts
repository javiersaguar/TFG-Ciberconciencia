/**
 * Un valor que se guarda en este navegador y comparten toda la página y las demás pestañas.
 *
 * Todo acceso al almacenamiento va en try/catch: si el navegador lo bloquea, el valor dura lo que dure la página.
 */
import { useSyncExternalStore } from 'react'

export function crearAlmacen<T>(clave: string, entender: (texto: string | null) => T) {
  let valor: { actual: T } | undefined
  const oyentes = new Set<() => void>()
  const avisar = () => oyentes.forEach((f) => f())

  function leer(): T {
    try {
      return entender(localStorage.getItem(clave))
    } catch {
      return entender(null)
    }
  }
  const actual = () => (valor ??= { actual: leer() }).actual

  function guardar(nuevo: T) {
    valor = { actual: nuevo }
    try {
      localStorage.setItem(clave, JSON.stringify(nuevo))
    } catch {
      // vale igualmente mientras la página esté abierta
    }
    avisar()
  }

  /** Otra pestaña ha guardado algo. */
  const alCambiarOtra = (e: StorageEvent) => {
    if (e.key !== clave && e.key !== null) return
    valor = undefined
    avisar()
  }

  function suscribir(oyente: () => void) {
    if (oyentes.size === 0) window.addEventListener('storage', alCambiarOtra)
    oyentes.add(oyente)
    return () => {
      oyentes.delete(oyente)
      if (oyentes.size === 0) window.removeEventListener('storage', alCambiarOtra)
    }
  }

  return {
    actual,
    guardar,
    useValor: () => useSyncExternalStore(suscribir, actual),
    /** Para las pruebas: olvida lo leído. */
    olvidar: () => {
      valor = undefined
    },
  }
}
