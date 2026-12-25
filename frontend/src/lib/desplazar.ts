/**
 * Desplaza `caja` lo justo para que `elemento` se vea entero. A diferencia de `scrollIntoView`, nunca mueve la página:
 * en un móvil la lista está debajo de lo que se está mirando y se lo llevaría.
 */
export function desplazarDentro(caja: HTMLElement, elemento: HTMLElement, margen = 0): void {
  const c = caja.getBoundingClientRect()
  const e = elemento.getBoundingClientRect()
  const recorrido = (desde: number, hasta: number, inicio: number, fin: number) => {
    if (desde - margen < inicio) return desde - margen - inicio
    if (hasta + margen > fin) return Math.min(hasta + margen - fin, desde - margen - inicio)
    return 0
  }
  caja.scrollLeft += recorrido(e.left, e.right, c.left, c.right)
  caja.scrollTop += recorrido(e.top, e.bottom, c.top, c.bottom)
}
