/** Un plan: qué hacer y en qué orden, qué le queda al atacante con lo que ya está hecho y en qué se basa todo. */
import { Boxes, ShieldAlert, ShieldCheck } from 'lucide-react'
import { useState, type ReactNode } from 'react'

import { Boton, BotonEnlace } from '@/componentes/Boton'
import { BotonCopiar } from '@/componentes/BotonCopiar'
import { EquiposEstado } from '@/componentes/mapa/EquiposEstado'
import { Panel } from '@/componentes/Panel'
import { useHechas } from '@/estado/hechas'

import { Acciones } from './Acciones'
import { planEnMarkdown, type Hecho, type Plan } from './planes'

interface Props {
  plan: Plan
  /** A dónde lleva «Red en 3D» con lo que ya está marcado. */
  red?: (hechas: ReadonlySet<string>) => string
  /** Los enlaces a las demás páginas que hablan de lo mismo. */
  enlaces?: ReactNode
}

export function VistaPlan({ plan, red, enlaces }: Props) {
  const { hechas, alternar, vaciar } = useHechas(plan.clave)
  const terminadas = plan.acciones.filter((a) => hechas.has(a.clave)).length
  const efecto = plan.efecto?.(hechas)
  const Escudo = efecto?.parado ? ShieldCheck : ShieldAlert
  return (
    <div className="grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_18rem]">
      <article className="min-w-0">
        <h2 className="max-w-[32ch] text-2xl text-balance break-words">{plan.titulo}</h2>
        <p className="mt-1.5 max-w-[70ch] text-texto-suave">{plan.detalle}</p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <BotonCopiar tono="principal" texto={() => planEnMarkdown(plan, hechas)}>
            Copiar plan
          </BotonCopiar>
          {red && (
            <BotonEnlace to={red(hechas)}>
              <Boxes aria-hidden />
              Red en 3D
            </BotonEnlace>
          )}
        </div>
        {enlaces && (
          <nav aria-label="Ver también en" className="-mx-2.5 mt-1.5 flex flex-wrap items-center">
            {enlaces}
          </nav>
        )}

        <section aria-label="Avance del plan" className="mt-6 rounded-2xl border border-borde bg-superficie p-4 shadow-tarjeta">
          <div className="flex items-start justify-between gap-x-6 max-sm:flex-col max-sm:gap-y-2">
            {efecto ? (
              <p aria-live="polite" className="flex min-w-0 items-start gap-2 font-medium">
                <Escudo className={`mt-0.5 size-[1.125rem] shrink-0 ${efecto.parado ? 'text-ok' : 'text-aviso'}`} aria-hidden />
                {efecto.frase}
              </p>
            ) : (
              <p className="text-texto-suave">Marca lo que vayas haciendo. Se guarda en este navegador.</p>
            )}
            <p className="flex shrink-0 items-center gap-1">
              {terminadas > 0 && (
                <Boton tono="neutro" tamano="menor" onClick={vaciar}>
                  Desmarcar todo
                </Boton>
              )}
              <span className="cifra text-sm text-texto-suave">
                <strong className="font-semibold text-texto">{terminadas}</strong> de {plan.acciones.length} hechas
              </span>
            </p>
          </div>
          {efecto && <EquiposEstado equipos={efecto.equipos} className="mt-3" />}
        </section>

        <div className="mt-7">
          <Acciones acciones={plan.acciones} hechas={hechas} alAlternar={alternar} />
        </div>
      </article>

      <aside aria-label="En qué se basa" className="grid gap-4 xl:sticky xl:top-[4.5rem] xl:max-h-[calc(100dvh-5.5rem)] xl:overflow-y-auto">
        <Panel titulo="Se ha visto">
          <Vistos hechos={plan.visto} />
        </Panel>
        <Panel titulo="Se deduce">
          <ul className="grid gap-2">
            {plan.deducido.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </Panel>
      </aside>
    </div>
  )
}

const DE_ENTRADA = 6

function Vistos({ hechos }: { hechos: readonly Hecho[] }) {
  const [todo, setTodo] = useState(false)
  // Los más graves, y otra vez en orden de tiempo.
  const principales = new Set(hechos.toSorted((a, b) => b.peso - a.peso).slice(0, DE_ENTRADA))
  const visibles = todo ? hechos : hechos.filter((h) => principales.has(h))
  const ocultos = hechos.length - principales.size
  if (!hechos.length) return <p className="text-texto-suave">Nada todavía.</p>
  return (
    <>
      <ol className="grid gap-2.5">
        {visibles.map((h) => (
          <li key={h.id}>
            <span className="block break-words">{h.texto}</span>
            <span className="cifra block text-sm text-texto-suave">
              {h.cuando}
              {h.equipo && `, ${h.equipo}`}
            </span>
          </li>
        ))}
      </ol>
      {ocultos > 0 && (
        <Boton tono="sutil" tamano="menor" className="mt-2 -ml-2.5" onClick={() => setTodo(!todo)} aria-expanded={todo}>
          {todo ? 'Ver menos' : `Ver ${ocultos} más`}
        </Boton>
      )}
    </>
  )
}
