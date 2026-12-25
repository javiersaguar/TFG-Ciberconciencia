/** Los grupos conocidos, del que más se parece al que menos. Al avanzar el ataque cambian de puesto a la vista. */
import { SearchX } from 'lucide-react'
import { useRef } from 'react'

import { Aviso } from '@/componentes/Aviso'
import { Boton } from '@/componentes/Boton'
import { useReordenar } from '@/componentes/useReordenar'
import { IMITADO, type Parecido } from '@/dominio/amenazas'
import { sinTildes } from '@/dominio/texto'

/** Los que se enseñan sin buscar: los demás apenas comparten nada. */
const PRIMEROS = 10
const ENCONTRADOS = 20

interface Props {
  orden: readonly Parecido[]
  vistas: number
  texto: string
  alQuitarTexto: () => void
  alElegir: (id: string) => void
}

export function Parecidos({ orden, vistas, texto, alQuitarTexto, alElegir }: Props) {
  const lista = useRef<HTMLOListElement>(null)
  const buscado = sinTildes(texto.trim())
  const todas = orden.map((p, i) => ({ ...p, puesto: i + 1 }))
  const suyas = buscado ? todas.filter(({ grupo: g }) => [g.nombre, g.id, ...g.alias].some((x) => sinTildes(x).includes(buscado))).slice(0, ENCONTRADOS) : todas.slice(0, PRIMEROS)
  useReordenar(lista, suyas.map((p) => p.grupo.id).join())
  const mejor = orden[0]?.explica || 1

  if (suyas.length === 0) {
    return (
      <Aviso icono={SearchX} titulo="Ningún grupo se llama así">
        <Boton onClick={alQuitarTexto}>Quitar la búsqueda</Boton>
      </Aviso>
    )
  }
  return (
    <>
      <p className="mb-3 text-sm text-pretty text-texto-suave">Por la parte de lo visto que usa cada uno. Una técnica que usan pocos grupos cuenta más.</p>
      <ol ref={lista} aria-label="Grupos por parecido" className="grid grid-cols-[minmax(0,1fr)]">
        {suyas.map(({ grupo: g, comunes, explica, puesto }) => (
          <li key={g.id} data-fila={g.id}>
            <button
              type="button"
              onClick={() => alElegir(g.id)}
              aria-label={`${puesto}.º ${g.nombre}, ${comunes.length} de ${vistas} técnicas vistas`}
              className="-mx-2 grid w-[calc(100%+1rem)] cursor-pointer grid-cols-[1.5rem_minmax(0,1fr)_auto] items-baseline gap-x-2.5 rounded-lg px-2 py-2 text-left hover:bg-superficie-alterna"
            >
              <span className="cifra text-right text-sm text-texto-suave">{puesto}</span>
              <span className="truncate font-medium">{g.nombre}</span>
              <span className="cifra font-medium">
                {comunes.length} <span className="text-sm font-normal text-texto-suave">de {vistas}</span>
              </span>
              <span className="col-span-2 col-start-2 mt-1.5 mb-1 block h-1.5 origin-left rounded-full bg-acento transition-transform duration-300 ease-suave motion-reduce:transition-none" style={{ transform: `scaleX(${explica / mejor})` }} aria-hidden />
              <span className="col-span-2 col-start-2 text-sm text-texto-suave">
                {g.id === IMITADO ? `${g.tecnicas.size} documentadas. La captura lo imita` : `${g.tecnicas.size} técnicas documentadas`}
              </span>
            </button>
          </li>
        ))}
      </ol>
      {!buscado && <p className="mt-3 text-sm text-pretty text-texto-suave">De unos grupos se ha publicado mucho más que de otros: quien tiene más técnicas documentadas lo tiene más fácil para parecerse.</p>}
    </>
  )
}
