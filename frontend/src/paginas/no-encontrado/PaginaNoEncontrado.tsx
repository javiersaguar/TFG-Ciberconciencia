import { Compass } from 'lucide-react'
import { useLocation } from 'react-router'

import { Aviso } from '@/componentes/Aviso'
import { BotonEnlace } from '@/componentes/Boton'

export default function PaginaNoEncontrado() {
  const { pathname } = useLocation()
  return (
    <Aviso icono={Compass} titulo="Aquí no hay ninguna página">
      <p>
        No existe <code className="rounded bg-superficie-hundida px-1.5 py-0.5 text-sm">{pathname}</code>. Puede que el enlace sea antiguo.
      </p>
      <BotonEnlace to="/">Ir al resumen</BotonEnlace>
    </Aviso>
  )
}
