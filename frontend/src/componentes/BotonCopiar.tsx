import { Check, Copy, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'

import { Boton } from './Boton'
import type { EstiloBoton } from './clases'

interface Props extends EstiloBoton {
  /** Se calcula al pulsar: un informe largo no se prepara si nadie lo pide. */
  texto: () => string
  children: string
  className?: string
}

/** Copia un texto y dice si ha podido. */
export function BotonCopiar({ texto, children, ...estilo }: Props) {
  const [estado, setEstado] = useState<'listo' | 'copiado' | 'fallo'>('listo')
  useEffect(() => {
    if (estado === 'listo') return
    const reloj = setTimeout(() => setEstado('listo'), 2000)
    return () => clearTimeout(reloj)
  }, [estado])

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto())
      setEstado('copiado')
    } catch {
      setEstado('fallo')
    }
  }
  const Icono = estado === 'copiado' ? Check : estado === 'fallo' ? TriangleAlert : Copy
  return (
    <Boton onClick={copiar} {...estilo}>
      <Icono aria-hidden />
      <span aria-live="polite">{estado === 'copiado' ? 'Copiado' : estado === 'fallo' ? 'No se ha podido' : children}</span>
    </Boton>
  )
}
