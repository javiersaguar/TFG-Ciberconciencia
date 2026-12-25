/**
 * El hueco de la barra superior donde cada página pone sus propios controles (qué ataque se mira, 2D o 3D…), a la
 * izquierda de «Datos» y del Copiloto. La página los pinta con `<EnBarra>`; el sitio lo da el shell.
 */
import { createContext, useContext } from 'react'

export const ContextoRanura = createContext<HTMLElement | null>(null)
export const useRanura = () => useContext(ContextoRanura)
