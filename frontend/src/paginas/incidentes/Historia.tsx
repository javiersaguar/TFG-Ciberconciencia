/** Qué pasó, momento a momento. Primero lo importante; el resto y las reglas, a un clic. */
import { useState } from 'react'
import { Link } from 'react-router'

import { Boton } from '@/componentes/Boton'
import { ENLACE } from '@/componentes/clases'
import { Nivel } from '@/componentes/Nivel'
import { Plegable } from '@/componentes/Plegable'
import { ICONO_TEMA } from '@/componentes/temas'
import { decodificar, nombreFichero, nombreUsuario, NOMBRE_TEMA, PESO_IMPORTANTE, sinEntidades, type Momento } from '@/dominio/historia'
import type { Regla } from '@/dominio/incidente'
import { hora } from '@/dominio/texto'
import { useEnlace } from '@/estado/useCaso'

interface Props {
  momentos: readonly Momento[]
  reglas: readonly Regla[]
  tecnicas: readonly string[]
  /** Con varios equipos hay que decir en cuál pasa cada cosa. */
  variosEquipos: boolean
}

/** Los que se enseñan de entrada, como mucho. */
const DE_ENTRADA = 6

export function Historia({ momentos, reglas, tecnicas, variosEquipos }: Props) {
  const enlace = useEnlace()
  const [todo, setTodo] = useState(false)
  const porId = new Map(reglas.map((r) => [r.id, r]))
  const importantes = momentos.filter((m) => m.peso >= PESO_IMPORTANTE)
  // Los de más peso, y otra vez en orden de tiempo.
  const elegidos = new Set((importantes.length > 0 ? importantes : momentos).toSorted((a, b) => b.peso - a.peso).slice(0, DE_ENTRADA))
  const visibles = todo ? momentos : momentos.filter((m) => elegidos.has(m))
  const ocultos = momentos.length - elegidos.size

  return (
    <>
      <ol>
        {visibles.map((m) => {
          const Icono = ICONO_TEMA[m.tema]
          return (
            <li key={m.id} className="group/momento grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3 sm:grid-cols-[4.75rem_2rem_minmax(0,1fr)] sm:gap-x-4">
              <div className="cifra pt-1.5 text-sm text-texto-suave max-sm:col-start-2 max-sm:row-start-1 sm:text-right">
                {hora(m.desde)}
                {variosEquipos && <span className="font-medium max-sm:ml-2 sm:block sm:truncate">{m.equipo}</span>}
              </div>
              <div className="relative max-sm:col-start-1 max-sm:row-span-2 max-sm:row-start-1">
                <span className="absolute top-8 bottom-0 left-1/2 w-px bg-borde group-last/momento:hidden" aria-hidden />
                <span className="flex size-8 items-center justify-center rounded-full border border-borde bg-superficie-alterna text-texto-suave" title={NOMBRE_TEMA[m.tema]}>
                  <Icono className="size-4" aria-hidden />
                  <span className="sr-only">{NOMBRE_TEMA[m.tema]}</span>
                </span>
              </div>
              <div className="min-w-0 pb-7 group-last/momento:pb-0 sm:pt-1">
                <Contenido momento={m} reglas={m.reglas.flatMap((id) => porId.get(id) ?? [])} />
              </div>
            </li>
          )
        })}
      </ol>
      {ocultos > 0 && (
        <Boton tono="sutil" className="mt-4 sm:ml-[5.75rem]" onClick={() => setTodo(!todo)} aria-expanded={todo}>
          {todo ? 'Ver solo lo importante' : ocultos === 1 ? 'Ver un momento más' : `Ver ${ocultos} momentos más`}
        </Boton>
      )}
      {tecnicas.length > 0 && (
        <p className="mt-6 border-t border-borde pt-4 text-sm text-texto-suave">
          Técnicas:{' '}
          {tecnicas.map((t, n) => (
            <span key={t}>
              {n > 0 && ', '}
              <Link to={enlace('/attack', { tecnica: t })} className={ENLACE}>{t}</Link>
            </span>
          ))}
        </p>
      )}
    </>
  )
}

function Contenido({ momento: m, reglas }: { momento: Momento; reglas: Regla[] }) {
  const { orden, usuario, proceso, padre, nombreOriginal } = m.principal
  const texto = orden && sinEntidades(orden)
  const descifrada = texto && decodificar(texto)
  const datos = [
    ...(usuario ? [['Usuario', nombreUsuario(usuario)]] : []),
    ...(proceso ? [['Programa', nombreOriginal ? `${nombreFichero(proceso)} (en realidad ${nombreOriginal})` : nombreFichero(proceso)]] : []),
    ...(padre ? [['Lo abrió', nombreFichero(padre)]] : []),
    ...(m.hechos.length > 1 ? [['Registros', String(m.hechos.length)]] : []),
  ]
  return (
    <>
      <p className="font-semibold break-words">{m.frase}</p>
      {m.porque && <p className="max-w-[65ch] text-texto-suave">{m.porque}</p>}
      {texto && <Orden texto={texto} />}
      {descifrada && (
        <>
          <p className="mt-2 text-sm text-texto-suave">Estaba codificada. Dice:</p>
          <Orden texto={descifrada} />
        </>
      )}
      {datos.length > 0 && (
        <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-0.5 text-sm">
          {datos.map(([nombre, valor]) => (
            <div key={nombre} className="flex min-w-0 gap-1.5">
              <dt className="text-texto-suave">{nombre}</dt>
              <dd className="min-w-0 break-words">{valor}</dd>
            </div>
          ))}
        </dl>
      )}
      {reglas.length > 0 && (
        <Plegable titulo={reglas.length === 1 ? 'La regla que saltó' : `Las ${reglas.length} reglas que saltaron`} className="mt-1.5 text-sm">
          <ul className="grid gap-3">
            {reglas.map((r) => (
              <li key={r.id}>
                <span className="flex flex-wrap items-center gap-x-3">
                  <span className="font-medium break-words">{r.titulo}</span>
                  <Nivel nivel={r.nivel} />
                </span>
                <span className="block max-w-[70ch] break-words text-texto-suave">{r.descripcion}</span>
                <span className="block text-texto-suave">Autor: {r.autor}</span>
              </li>
            ))}
          </ul>
        </Plegable>
      )}
    </>
  )
}

/** Una orden larga se corta a cinco líneas; al pulsarla se ve entera. */
function Orden({ texto }: { texto: string }) {
  const [entera, setEntera] = useState(false)
  const larga = texto.length > 320 || texto.split('\n').length > 5
  return (
    <div className="mt-2 rounded-lg bg-superficie-hundida/70 px-3 py-2">
      <code className={`block font-mono text-sm break-words whitespace-pre-wrap ${larga && !entera ? 'line-clamp-5' : ''}`}>{texto}</code>
      {larga && (
        <button type="button" className="mt-1 cursor-pointer text-sm font-medium text-acento" onClick={() => setEntera(!entera)} aria-expanded={entera}>
          {entera ? 'Ver menos' : 'Ver entera'}
        </button>
      )}
    </div>
  )
}
