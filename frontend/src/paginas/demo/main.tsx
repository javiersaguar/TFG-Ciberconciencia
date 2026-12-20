/**
 * Entrada de la pantalla suelta que sirve el mando (`npm run build:demo`), sin el resto del portal. Allí no hay
 * script en línea que ponga el tema antes de pintar (lo prohíbe su política de seguridad), así que se aplica aquí.
 */
import '@/estilos/globales.css'
import { createRoot } from 'react-dom/client'

import { aplicarTema, leerTemaGuardado } from '@/componentes/tema/tema'

import PortalDemo from './PortalDemo'

aplicarTema(leerTemaGuardado())
createRoot(document.getElementById('root')!).render(<PortalDemo />)
