/** Decidir sobre el incidente. Se guarda solo en este navegador y cambia lo que cuenta en la situación. */
import { CircleCheck, CircleX } from 'lucide-react'

import { Boton } from '@/componentes/Boton'
import { CAMPO } from '@/componentes/clases'
import type { EstadoTriaje, Triaje } from '@/dominio/triaje'
import { anotar, decidir } from '@/estado/triaje'
import { cn } from '@/lib/utils'

const OPCIONES: { estado: EstadoTriaje; texto: string; icono: typeof CircleCheck }[] = [
  { estado: 'confirmado', texto: 'Es un ataque', icono: CircleCheck },
  { estado: 'descartado', texto: 'No lo es', icono: CircleX },
]

export function Revision({ id, triaje }: { id: string; triaje: Triaje | undefined }) {
  return (
    <div role="group" aria-label="Tu decisión" className="flex gap-2">
      {OPCIONES.map(({ estado, texto, icono: Icono }) => {
        const elegido = triaje?.estado === estado
        return (
          <Boton key={estado} aria-pressed={elegido} className={cn(elegido && 'border-acento bg-acento-suave text-acento hover:border-acento hover:bg-acento-suave')} onClick={() => decidir(id, elegido ? undefined : estado)}>
            <Icono aria-hidden />
            {texto}
          </Boton>
        )
      })}
    </div>
  )
}

export function Nota({ id, triaje }: { id: string; triaje: Triaje }) {
  return (
    <div className="mt-4 rounded-xl bg-acento-suave px-4 py-3">
      <p>
        {triaje.estado === 'descartado'
          ? 'Lo has descartado: ya no cuenta para saber qué tiene el atacante.'
          : 'Lo has confirmado como ataque.'}{' '}
        <span className="text-texto-suave">Solo se guarda en este navegador.</span>
      </p>
      <label className="mt-3 block">
        <span className="text-sm font-medium">Por qué (opcional)</span>
        <input className={cn(CAMPO, 'mt-1')} value={triaje.nota ?? ''} maxLength={500} onChange={(e) => anotar(id, e.target.value)} />
      </label>
    </div>
  )
}
