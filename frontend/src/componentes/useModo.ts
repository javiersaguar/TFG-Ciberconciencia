/**
 * Cómo se ve un lienzo que se puede dibujar en 3D o en plano: lo que pide la URL (`?vista=plano`), lo último que se
 * eligió en este navegador (`clave`) o, si no hay nada, 3D en pantallas anchas. Sin WebGL, siempre en plano.
 */
import { useState } from 'react'

import { useMedia } from '@/componentes/useMedia'
import { useParametros } from '@/estado/useCaso'
import { hayWebGL } from '@/paginas/conciencia/webgl'

export type Modo = '3d' | 'plano'

/** `2d` es como se llamaba el plano en los enlaces de antes. */
const leer = (valor: string | null): Modo | undefined => (valor === '3d' ? '3d' : valor === 'plano' || valor === '2d' ? 'plano' : undefined)

function guardado(clave: string): Modo | undefined {
  try {
    return leer(localStorage.getItem(clave))
  } catch {
    return undefined
  }
}
function guardar(clave: string, modo: Modo) {
  try {
    localStorage.setItem(clave, modo)
  } catch {
    // Sin almacenamiento (ventana privada, bloqueado) la elección dura lo que dure la página.
  }
}

export function useModo(clave: string) {
  const [params, cambiar] = useParametros()
  const ancha = useMedia('(min-width: 768px)')
  const [puede3d, setPuede3d] = useState(hayWebGL)
  const [preferido, setPreferido] = useState(() => guardado(clave))
  const modo: Modo = puede3d ? (leer(params.get('vista')) ?? preferido ?? (ancha ? '3d' : 'plano')) : 'plano'
  return {
    modo,
    puede3d,
    ancha,
    ver: (m: Modo) => {
      guardar(clave, m)
      setPreferido(m)
      cambiar({ vista: undefined })
    },
    /** El navegador decía que podía con el 3D y no puede. */
    alFallar: () => setPuede3d(false),
  }
}
