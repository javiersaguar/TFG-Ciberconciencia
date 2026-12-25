import { Link } from 'react-router'

import { useEnlace } from '@/estado/useCaso'

import { Carril, OPCION_CARRIL } from '../Carril'
import type { Lugar } from './navegacion'

/** Los apartados de la sección, en el centro de la barra. Son enlaces: se pueden abrir en otra pestaña. */
export function Submenu({ lugar: { seccion, apartado }, className }: { lugar: Lugar; className?: string }) {
  const enlace = useEnlace()
  return (
    <nav aria-label={`Apartados de ${seccion.titulo}`} className={className}>
      <Carril elegido={apartado.ruta}>
        {seccion.apartados.map((a) => {
          const elegido = a === apartado
          return (
            <Link key={a.ruta} to={enlace(a.ruta)} aria-current={elegido ? 'page' : undefined} data-elegido={elegido} className={OPCION_CARRIL}>
              {a.titulo}
            </Link>
          )
        })}
      </Carril>
    </nav>
  )
}
