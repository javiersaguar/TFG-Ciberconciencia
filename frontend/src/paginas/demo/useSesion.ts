/**
 * La sesión que se proyecta: la del mando, preguntando con la clave de solo lectura de la pantalla, o, si no hay clave,
 * el caso principal que lleva dentro el portal, para ensayar sin red.
 */
import { useEffect, useState } from 'react'

import { clavePantalla, leerSesion, respaldo, type Sesion } from '@/api/demo'

/** Lo que tarda, como mucho, en verse lo que se pulsa en el mando. La petición es local y pequeña. */
const CADA_MS = 250
const ESPERA_MS = 4000

export type Conexion = 'local' | 'conectando' | 'conectada' | 'cortada' | 'caducada'

export interface Enlace {
  sesion: Sesion | null
  conexion: Conexion
  /** Solo en el ensayo local: avanzar o retroceder un hito. */
  mover?: (paso: 1 | -1) => void
}

export function useSesion(): Enlace {
  const [clave] = useState(clavePantalla)
  const [ensayo, setEnsayo] = useState(() => respaldo(0))
  const [remota, setRemota] = useState<Sesion | null>(null)
  const [conexion, setConexion] = useState<Conexion>('conectando')

  useEffect(() => {
    if (!clave) return
    const control = new AbortController()
    let reloj: number
    async function consultar(token: string) {
      try {
        const dato = await leerSesion(token, AbortSignal.any([control.signal, AbortSignal.timeout(ESPERA_MS)]))
        if (control.signal.aborted) return
        setRemota((previa) => (previa?.revision === dato.revision && previa.run === dato.run ? previa : dato))
        setConexion('conectada')
      } catch (error) {
        if (control.signal.aborted) return
        if (error instanceof Error && error.message === 'caducada') {
          setConexion('caducada')
          return
        }
        setConexion('cortada')
      }
      reloj = window.setTimeout(() => consultar(token), CADA_MS)
    }
    void consultar(clave)
    return () => {
      control.abort()
      window.clearTimeout(reloj)
    }
  }, [clave])

  if (clave) return { sesion: remota, conexion }
  const mover = (paso: 1 | -1) => setEnsayo((s) => respaldo(Math.min(s.total, Math.max(0, s.steps.length + paso))))
  return { sesion: ensayo, conexion: 'local', mover }
}
