/** Una técnica de la rueda: si se ha visto, quién la usa y si alguna regla la busca. */
import { ArrowUpRight } from 'lucide-react'
import type { ReactNode } from 'react'

import { BotonEnlace } from '@/componentes/Boton'
import { ENLACE } from '@/componentes/clases'
import { CERCANOS, type Parecido, type Vista } from '@/dominio/amenazas'
import { TACTICA_ES, type Catalogo } from '@/dominio/cobertura'
import { enumerar, hora, miles } from '@/dominio/texto'
import { useEnlace } from '@/estado/useCaso'
import { cn } from '@/lib/utils'
import { urlTecnica } from '@/paginas/attack/logica'
import { Bloque } from '@/paginas/red/panel/piezas'

interface Props {
  id: string
  catalogo: Catalogo
  vista: Vista | undefined
  orden: readonly Parecido[]
  /** El grupo con el que se compara. */
  actor: Parecido | undefined
  uso: number
  reglas: number
  alElegirActor: (id: string) => void
}

export function FichaTecnica({ id, catalogo, vista, orden, actor, uso, reglas, alElegirActor }: Props) {
  const enlace = useEnlace()
  const { nombre, tacticas, padre } = catalogo.tecnicas[id]
  const suyos = orden.slice(0, CERCANOS).filter((p) => p.grupo.tecnicas.has(id))
  return (
    <>
      <h2 className="text-lg">{nombre}</h2>
      <p className="text-sm text-texto-suave">
        <span className="font-mono">{id}</span>
        {padre && catalogo.tecnicas[padre] && `, variante de ${catalogo.tecnicas[padre].nombre}`}
      </p>
      <p className="text-sm text-texto-suave">{enumerar(tacticas.map((t) => TACTICA_ES[t] ?? t))}</p>
      <p className="mt-3 text-pretty">{estado(vista, reglas)}</p>
      <Bloque titulo="Quién la usa">
        <p className="text-pretty">
          {uso === 0 ? `Ninguno de los ${orden.length} grupos, que se sepa.` : `${uso === 1 ? 'Uno' : miles(uso)} de los ${orden.length} grupos${actor ? `, ${actor.grupo.tecnicas.has(id) ? 'también' : 'pero no'} ${actor.grupo.nombre}` : ''}.`}
        </p>
        {suyos.length > 0 && (
          <>
            <p className="mt-2 mb-1 text-sm text-texto-suave">De los {CERCANOS} más parecidos:</p>
            <ul className="flex flex-wrap gap-1.5">
              {suyos.map(({ grupo }) => (
                <li key={grupo.id}>
                  <button type="button" onClick={() => alElegirActor(grupo.id)} className="pulsable cursor-pointer rounded-md border border-borde px-2 py-1 text-sm hover:border-borde-fuerte hover:bg-superficie-alterna">
                    {grupo.nombre}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </Bloque>
      <BotonEnlace to={enlace('/attack', { tecnica: id })} className="mt-6 w-full">Ver en la matriz</BotonEnlace>
      <a href={urlTecnica(id)} target="_blank" rel="noopener noreferrer" className={cn(ENLACE, 'mt-4 inline-flex items-center gap-1 text-sm')}>
        Descripción en MITRE ATT&CK
        <ArrowUpRight className="size-3.5" aria-hidden />
      </a>
    </>
  )
}

function estado(vista: Vista | undefined, reglas: number): ReactNode {
  if (vista) {
    return (
      <>
        Se vio por primera vez a las <span className="cifra font-medium">{hora(vista.desde)}</span>, y lleva {vista.alertas === 1 ? 'una alerta' : `${miles(vista.alertas)} alertas`}.
      </>
    )
  }
  if (reglas === 0) return 'No se ha visto, y no la busca ninguna regla: si ocurre, aquí no se verá.'
  return reglas === 1 ? 'No se ha visto. La busca una regla, que no ha saltado.' : `No se ha visto. La buscan ${reglas} reglas y ninguna ha saltado.`
}
