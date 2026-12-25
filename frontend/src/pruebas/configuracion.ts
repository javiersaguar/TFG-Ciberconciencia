/**
 * Configuración común de Vitest (`setupFiles`): los matchers de jest-dom y la limpieza del DOM y de la sesión entre tests.
 */
import '@testing-library/jest-dom/vitest'

import { cleanup, configure } from '@testing-library/react'
import { afterEach } from 'vitest'

// Con toda la batería en paralelo, una página diferida puede tardar varios segundos en llegar. Lo que ya está no espera.
configure({ asyncUtilTimeout: 10_000 })

afterEach(() => {
  cleanup()
  localStorage.removeItem('tfg-copiloto-abierto')
  // los filtros que las páginas guardan para la sesión no deben pasar de un test a otro
  sessionStorage.clear()
})

// jsdom no implementa algunas APIs que usan Radix, el enrutador y los lienzos.
window.scrollTo = () => {}
if (!window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList
}
if (!window.ResizeObserver) {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}
if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {}
}
if (!Element.prototype.hasPointerCapture) {
  Element.prototype.hasPointerCapture = () => false
  Element.prototype.setPointerCapture = () => {}
  Element.prototype.releasePointerCapture = () => {}
}
