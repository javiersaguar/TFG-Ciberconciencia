/**
 * ¿Puede este navegador pintar WebGL? Sin WebGL (o con la aceleración bloqueada) la vista 3D no se ofrece y la
 * página se queda en 2D. Se comprueba una vez, creando un contexto de prueba que se libera enseguida.
 */
export function hayWebGL(): boolean {
  if (typeof window === 'undefined' || typeof WebGLRenderingContext === 'undefined') return false
  try {
    const lienzo = document.createElement('canvas')
    const contexto = (lienzo.getContext('webgl2') ?? lienzo.getContext('webgl')) as WebGLRenderingContext | null
    contexto?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!contexto
  } catch {
    return false
  }
}

/**
 * ¿Pinta el procesador porque no hay tarjeta gráfica? La 3D funciona, pero con sombras y reflejos cada fotograma cuesta
 * cerca de un segundo: es mejor empezar ya en modo ligero que esperar a que se note.
 */
export function sinGrafica(): boolean {
  try {
    const contexto = document.createElement('canvas').getContext('webgl')
    const datos = contexto?.getExtension('WEBGL_debug_renderer_info')
    const motor = String(contexto?.getParameter(datos?.UNMASKED_RENDERER_WEBGL ?? contexto.RENDERER))
    contexto?.getExtension('WEBGL_lose_context')?.loseContext()
    return /swiftshader|llvmpipe|softpipe|basic render/i.test(motor)
  } catch {
    return false
  }
}
