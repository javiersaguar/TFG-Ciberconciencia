/**
 * Una respuesta del Copiloto en sus bloques, con cada afirmación enlazada a su prueba. Todo el texto que viene de los
 * registros se pinta como texto.
 */
import { memo } from 'react'
import { Link } from 'react-router'

import { BotonEnlace } from '@/componentes/Boton'
import { Plegable } from '@/componentes/Plegable'

import { TITULO_BLOQUE, type Bloque, type Cita, type Fragmento, type FragmentoTexto } from './tipos'

type Grupo = { bloque: Bloque; lista: FragmentoTexto[] }

/** Las afirmaciones por bloques, en el orden en que llega el primero de cada uno: así nada se mueve al ir contestando. */
function agrupar(fragmentos: readonly Fragmento[]): Grupo[] {
  const grupos: Grupo[] = []
  for (const f of fragmentos) {
    if (f.tipo !== 'texto') continue
    const suyo = grupos.find((g) => g.bloque === f.bloque)
    if (suyo) suyo.lista.push(f)
    else grupos.push({ bloque: f.bloque, lista: [f] })
  }
  return grupos
}

/** Las citas sin repetir, en el orden en que se leen. Su número es su posición. */
function numerar(grupos: readonly Grupo[]): Cita[] {
  const vistas = new Map<string, Cita>()
  for (const { lista } of grupos) for (const f of lista) for (const c of f.citas) if (!vistas.has(c.id)) vistas.set(c.id, c)
  return [...vistas.values()]
}

function Citas({ citas, fuentes }: { citas: readonly Cita[]; fuentes: readonly Cita[] }) {
  return (
    <span className="ml-1 whitespace-nowrap">
      {citas.map((c) => {
        const n = fuentes.findIndex((x) => x.id === c.id) + 1
        const clase = 'cifra mr-0.5 rounded px-1 py-px text-xs font-medium'
        return c.enlace ? (
          <Link key={c.id} to={c.enlace} title={c.etiqueta} className={`${clase} bg-acento-suave text-acento hover:underline`}>
            [{n}]
          </Link>
        ) : (
          <span key={c.id} title={c.etiqueta} className={`${clase} bg-superficie-hundida text-texto-suave`}>
            [{n}]
          </span>
        )
      })}
    </span>
  )
}

function Afirmacion({ f, fuentes }: { f: FragmentoTexto; fuentes: readonly Cita[] }) {
  const cuerpo = (
    <div className="min-w-0 break-words">
      <p>
        {f.equipo && <span className="font-medium">{f.equipo}. </span>}
        <span className={f.bloque !== 'hechos' && (f.detalle || f.pasos) ? 'font-medium' : undefined}>{f.texto}</span>
        <Citas citas={f.citas} fuentes={fuentes} />
      </p>
      {f.detalle?.map((d) => <p key={d} className="mt-1 text-texto-suave">{d}</p>)}
      {f.pasos && (
        <ol className="mt-1.5 grid gap-1">
          {f.pasos.map((p, n) => (
            <li key={p} className="grid grid-cols-[1.25rem_minmax(0,1fr)]">
              <span className="cifra text-texto-suave">{n + 1}</span>
              {p}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
  if (!f.cuando) return <li className="entrada-pieza">{cuerpo}</li>
  return (
    <li className="entrada-pieza grid grid-cols-[4.25rem_minmax(0,1fr)]">
      <span className="cifra text-texto-suave">{f.cuando}</span>
      {cuerpo}
    </li>
  )
}

export const Respuesta = memo(function Respuesta({ fragmentos, completa }: { fragmentos: readonly Fragmento[]; completa: boolean }) {
  const grupos = agrupar(fragmentos)
  const fuentes = numerar(grupos)
  const avisos = fragmentos.filter((f) => f.tipo === 'aviso')
  const enlaces = fragmentos.filter((f) => f.tipo === 'remision')
  return (
    <div className="grid gap-4 text-sm leading-relaxed">
      {avisos.map((f) => <p key={f.texto} className="entrada-pieza break-words">{f.texto}</p>)}
      {grupos.map(({ bloque, lista }) => (
        <section key={bloque} aria-label={TITULO_BLOQUE[bloque]}>
          <h3 className="text-xs font-medium text-texto-suave">{TITULO_BLOQUE[bloque]}</h3>
          <ul className="mt-1 grid gap-2">
            {lista.map((f, n) => <Afirmacion key={n} f={f} fuentes={fuentes} />)}
          </ul>
        </section>
      ))}
      {completa && enlaces.length > 0 && (
        <div className="entrada-pieza flex flex-wrap gap-2">
          {enlaces.map((f) => <BotonEnlace key={f.a + f.etiqueta} to={f.a} tamano="menor">{f.etiqueta}</BotonEnlace>)}
        </div>
      )}
      {completa && fuentes.length > 0 && (
        <Plegable titulo={fuentes.length === 1 ? 'Una fuente' : `${fuentes.length} fuentes`} className="entrada-pieza text-xs">
          <ol aria-label="Fuentes" className="grid gap-1">
            {fuentes.map((c, n) => (
              <li key={c.id} className="grid grid-cols-[1.75rem_minmax(0,1fr)] break-words text-texto-suave">
                <span className="cifra">[{n + 1}]</span>
                {c.enlace ? <Link to={c.enlace} className="hover:text-acento hover:underline">{c.etiqueta}</Link> : <span>{c.etiqueta}</span>}
              </li>
            ))}
          </ol>
        </Plegable>
      )}
    </div>
  )
})
