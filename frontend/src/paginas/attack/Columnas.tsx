/**
 * La matriz: una columna por táctica, en el orden de ATT&CK. Una técnica con varias tácticas está en cada una, así que
 * se marca en todas a la vez. En una pantalla estrecha, cada táctica es un apartado que se abre.
 */
import { useEffect, useRef, useState } from 'react'

import { Plegable } from '@/componentes/Plegable'
import { TACTICA_ES, type Tactica } from '@/dominio/cobertura'

import { Casilla } from './Casilla'
import { cuantas, seDespliega, type Capa } from './logica'

interface Props {
  tacticas: readonly Tactica[]
  /** Cuántas técnicas tiene cada táctica sin filtrar. */
  totales: ReadonlyMap<string, number>
  filtrada: boolean
  capa: Capa
  maximo: number
  texto: string
  elegida: string | undefined
  alElegir: (id: string) => void
}

function useAbiertas(texto: string, elegida: string | undefined) {
  const [cambiadas, setCambiadas] = useState<ReadonlySet<string>>(() => new Set())
  // Abierta por la búsqueda o por la elegida, salvo que se haya cerrado a mano.
  const propia = (t: Tactica['tecnicas'][number]) => seDespliega(t, texto) || (elegida !== undefined && elegida !== t.id && elegida.startsWith(t.id))
  return {
    abierta: (t: Tactica['tecnicas'][number]) => propia(t) !== cambiadas.has(t.id),
    alternar: (id: string) =>
      setCambiadas((antes) => {
        const nuevas = new Set(antes)
        if (!nuevas.delete(id)) nuevas.add(id)
        return nuevas
      }),
  }
}

const nombreDe = (t: Tactica) => TACTICA_ES[t.clave] ?? t.nombre

export function Columnas({ alVer, ref, ...p }: Props & { alVer: (claves: ReadonlySet<string>) => void; ref: React.RefObject<HTMLDivElement | null> }) {
  const { abierta, alternar } = useAbiertas(p.texto, p.elegida)

  // Qué tácticas se ven ahora mismo, para marcarlas en el mapa de arriba.
  const avisar = useRef(alVer)
  useEffect(() => {
    avisar.current = alVer
  }, [alVer])
  useEffect(() => {
    const raiz = ref.current
    if (!raiz || typeof IntersectionObserver === 'undefined') return
    const claves = new Set<string>()
    const observador = new IntersectionObserver(
      (entradas) => {
        for (const e of entradas) claves[e.isIntersecting ? 'add' : 'delete']((e.target as HTMLElement).dataset.tactica!)
        avisar.current(new Set(claves))
      },
      { root: raiz, rootMargin: '0px -40px' },
    )
    for (const columna of raiz.querySelectorAll('[data-tactica]')) observador.observe(columna)
    return () => observador.disconnect()
  }, [ref, p.tacticas])

  return (
    <div ref={ref} role="region" aria-label="Matriz por táctica" tabIndex={0} className="min-h-0 flex-1 overflow-auto overscroll-contain">
      <div className="flex w-max gap-2 px-3 pb-3">
        {p.tacticas.map((t) => (
          <section key={t.clave} data-tactica={t.clave} aria-label={nombreDe(t)} className="w-43 scroll-ml-3">
            <header className="sticky top-0 z-10 bg-superficie pt-3 pb-2">
              <h2 className="text-sm font-semibold" title={t.nombre}>{nombreDe(t)}</h2>
              <p className="cifra text-xs text-texto-suave">{cuantas(t, p.totales.get(t.clave) ?? 0, p.filtrada)}</p>
            </header>
            <ul className="grid gap-1.5">
              {t.tecnicas.map((x) => (
                <Casilla key={x.id} tecnica={x} capa={p.capa} maximo={p.maximo} elegida={p.elegida} abierta={abierta(x)} alAlternar={() => alternar(x.id)} alElegir={p.alElegir} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}

export function Acordeon(p: Props) {
  const { abierta, alternar } = useAbiertas(p.texto, p.elegida)
  return (
    <div role="region" aria-label="Matriz por táctica" className="grid gap-1 p-3">
      {p.tacticas.filter((t) => t.tecnicas.length > 0).map((t) => (
        <Plegable
          key={`${t.clave}${p.texto === '' ? '' : '-buscando'}`}
          abierto={p.texto !== ''}
          titulo={
            <span className="flex flex-1 items-baseline justify-between gap-3">
              <span className="text-texto">{nombreDe(t)}</span>
              <span className="cifra text-sm font-normal">{cuantas(t, p.totales.get(t.clave) ?? 0, p.filtrada)}</span>
            </span>
          }
        >
          <ul className="grid gap-1.5 pb-3 sm:grid-cols-2">
            {t.tecnicas.map((x) => (
              <Casilla key={x.id} tecnica={x} capa={p.capa} maximo={p.maximo} elegida={p.elegida} abierta={abierta(x)} alAlternar={() => alternar(x.id)} alElegir={p.alElegir} />
            ))}
          </ul>
        </Plegable>
      ))}
    </div>
  )
}
