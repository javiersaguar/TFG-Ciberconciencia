/** Los botones de la cámara de un lienzo, iguales en 3D y en plano. */
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Eye, Maximize, Maximize2, Minimize2, Minus, Orbit, Plus, type LucideIcon } from 'lucide-react'

import { cn } from '@/lib/utils'

import { Boton } from './Boton'

interface Alternable {
  activo: boolean
  alternar: () => void
}
type Sentido = 'arriba' | 'abajo' | 'izquierda' | 'derecha'

interface Props {
  alAcercar: () => void
  alAlejar: () => void
  alEncuadrar: () => void
  /** Qué se ve al encuadrar: «Ver toda la red». */
  encuadrar: string
  /** Volar a cada salto. */
  seguir?: Alternable
  /** Dar vueltas. */
  girar?: Alternable & { texto: string }
  /** Moverse sin arrastrar, para el teclado. */
  alMover?: (sentido: Sentido) => void
  ampliar: Alternable
}

const GRUPO = 'pointer-events-auto flex flex-col overflow-hidden rounded-lg border border-borde bg-superficie shadow-tarjeta'

const FLECHAS: { sentido: Sentido; texto: string; icono: LucideIcon; sitio: string }[] = [
  { sentido: 'arriba', texto: 'Mover hacia el norte', icono: ChevronUp, sitio: 'col-start-2' },
  { sentido: 'izquierda', texto: 'Mover hacia el oeste', icono: ChevronLeft, sitio: 'col-start-1 row-start-2' },
  { sentido: 'derecha', texto: 'Mover hacia el este', icono: ChevronRight, sitio: 'col-start-3 row-start-2' },
  { sentido: 'abajo', texto: 'Mover hacia el sur', icono: ChevronDown, sitio: 'col-start-2 row-start-3' },
]

export function Mandos({ alAcercar, alAlejar, alEncuadrar, encuadrar, seguir, girar, alMover, ampliar }: Props) {
  return (
    <div role="group" aria-label="Cámara" className="pointer-events-none absolute right-3.5 bottom-3.5 z-1 flex items-end gap-1.5">
      {alMover && (
        <div className={cn(GRUPO, 'hidden grid-cols-3 @min-[40rem]/lienzo:grid')}>
          {FLECHAS.map(({ sentido, texto, icono, sitio }) => (
            <Mando key={sentido} icono={icono} texto={texto} alPulsar={() => alMover(sentido)} className={cn('size-7', sitio)} />
          ))}
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <div className={GRUPO}>
          <Mando icono={Plus} texto="Acercar" alPulsar={alAcercar} />
          <Mando icono={Minus} texto="Alejar" alPulsar={alAlejar} />
          <Mando icono={Maximize} texto={encuadrar} alPulsar={alEncuadrar} />
        </div>
        <div className={GRUPO}>
          {seguir && <Mando icono={Eye} texto="Seguir el ataque" activo={seguir.activo} alPulsar={seguir.alternar} />}
          {girar && <Mando icono={Orbit} texto={girar.texto} activo={girar.activo} alPulsar={girar.alternar} />}
          <Mando icono={ampliar.activo ? Minimize2 : Maximize2} texto={ampliar.activo ? 'Salir de pantalla completa' : 'Pantalla completa'} activo={ampliar.activo} alPulsar={ampliar.alternar} />
        </div>
      </div>
    </div>
  )
}

function Mando({ icono: Icono, texto, activo, alPulsar, className }: { icono: LucideIcon; texto: string; activo?: boolean; alPulsar: () => void; className?: string }) {
  return (
    <Boton tamano="icono" tono="neutro" aria-label={texto} title={texto} aria-pressed={activo} onClick={alPulsar} className={cn('rounded-none', activo && 'bg-acento-suave text-acento hover:bg-acento-suave hover:text-acento', className)}>
      <Icono aria-hidden />
    </Boton>
  )
}
