/** Lo que mide el menú, en píxeles (los mismos valores que sus clases: `w-58` y `w-16`). */
export const ANCHO_MENU = { abierto: 232, plegado: 64 }

/** Si el menú está abierto o plegado: la elección se recuerda en este navegador. */
const CLAVE_MENU = 'tfg-menu-abierto'

export function menuAbiertoGuardado(): boolean {
  try {
    return localStorage.getItem(CLAVE_MENU) !== '0'
  } catch {
    return true
  }
}

export function guardarMenuAbierto(abierto: boolean): void {
  try {
    localStorage.setItem(CLAVE_MENU, abierto ? '1' : '0')
  } catch {
    // el menú sigue funcionando aunque el navegador no deje guardar la preferencia
  }
}
