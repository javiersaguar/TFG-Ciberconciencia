/** Las acciones del plan por fases, para ir marcando las hechas. */
import { ChevronRight, ExternalLink, TriangleAlert } from 'lucide-react'

import { ENLACE } from '@/componentes/clases'
import { Grupo } from '@/componentes/Grupo'
import { Plegable } from '@/componentes/Plegable'
import { NOMBRE_FASE, porFase, type Accion } from '@/dominio/respuesta'
import { cn } from '@/lib/utils'

interface Props {
  acciones: readonly Accion[]
  hechas: ReadonlySet<string>
  alAlternar: (clave: string) => void
}

export function Acciones({ acciones, hechas, alAlternar }: Props) {
  const lista = (suyas: readonly Accion[]) => (
    <ul className="divide-y divide-borde rounded-2xl border border-borde bg-superficie shadow-tarjeta">
      {suyas.map((a) => (
        <Fila key={a.clave} accion={a} hecha={hechas.has(a.clave)} sobra={acciones.find((x) => hechas.has(x.clave) && a.sobraCon?.includes(x.clave))} alAlternar={() => alAlternar(a.clave)} />
      ))}
    </ul>
  )
  return (
    <section aria-label="Recomendaciones" className="grid gap-7">
      {porFase(acciones).map(({ fase, acciones: suyas }) => {
        const principales = suyas.filter((a) => !a.adicional)
        const deMas = suyas.filter((a) => a.adicional)
        const terminadas = suyas.filter((a) => hechas.has(a.clave)).length
        return (
          <Grupo
            key={fase}
            titulo={NOMBRE_FASE[fase]}
            accion={
              <span className="cifra shrink-0 text-sm text-texto-suave">
                {terminadas} de {suyas.length}
              </span>
            }
          >
            {lista(principales)}
            {deMas.length > 0 && (
              <Plegable titulo="Para quitarle también lo que ya tiene" abierto={deMas.some((a) => hechas.has(a.clave)) || undefined} className="mt-3 text-sm">
                {lista(deMas)}
              </Plegable>
            )}
          </Grupo>
        )
      })}
    </section>
  )
}

function Fila({ accion: a, hecha, sobra, alAlternar }: { accion: Accion; hecha: boolean; sobra: Accion | undefined; alAlternar: () => void }) {
  const [primera] = a.porque
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] text-base">
      <label className="flex cursor-pointer items-start py-4 pr-3 pl-4">
        <input type="checkbox" checked={hecha} onChange={alAlternar} aria-label={`Hecho: ${a.titulo}`} className="size-[1.125rem] cursor-pointer accent-acento" />
      </label>
      <details className="group/accion min-w-0">
        <summary className="flex cursor-pointer list-none items-start gap-3 rounded-lg py-3 pr-4 [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1">
            <span className={cn('block font-medium transition-colors duration-150', (hecha || sobra) && 'text-texto-suave', hecha && 'line-through decoration-texto-suave/60')}>{a.titulo}</span>
            {sobra && !hecha ? (
              <span className="block text-sm text-texto-suave">Con «{sobra.titulo}» ya no hace falta.</span>
            ) : (
              <span className="block truncate text-sm text-texto-suave group-open/accion:hidden">{primera.texto}</span>
            )}
            {a.costeGeneral && !hecha && a.coste && (
              <span className="mt-1 flex items-start gap-1.5 text-sm text-aviso group-open/accion:hidden">
                <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                {a.coste}
              </span>
            )}
          </span>
          <ChevronRight className="mt-1 size-4 shrink-0 text-texto-suave transition-transform duration-150 ease-suave group-open/accion:rotate-90 motion-reduce:transition-none" aria-hidden />
        </summary>
        <div className="grid gap-3 pr-4 pb-4">
          <p className="max-w-[65ch]">{a.como}</p>
          <dl className="grid gap-2 text-sm sm:grid-cols-[4.5rem_minmax(0,1fr)] sm:gap-x-4">
            <Dato nombre="Por qué">
              <ul className="grid gap-1">
                {a.porque.toSorted((x, y) => (x.cuando ?? '').localeCompare(y.cuando ?? '')).map((p) => (
                  <li key={`${p.cuando}${p.texto}`} className="break-words">
                    {p.cuando && <span className="cifra mr-2 text-texto-suave">{p.cuando}</span>}
                    {p.texto}
                  </li>
                ))}
              </ul>
            </Dato>
            {a.coste && <Dato nombre="Coste">{a.coste}</Dato>}
            <Dato nombre="Defensa">{a.defensa} (MITRE D3FEND)</Dato>
            {a.fuente && (
              <Dato nombre="Fuente">
                <a href={a.fuente.url} target="_blank" rel="noopener noreferrer" className={cn(ENLACE, 'inline-flex items-center gap-1')}>
                  {a.fuente.nombre}
                  <ExternalLink className="size-3.5" aria-hidden />
                </a>
              </Dato>
            )}
          </dl>
        </div>
      </details>
    </li>
  )
}

function Dato({ nombre, children }: { nombre: string; children: React.ReactNode }) {
  return (
    <div className="contents">
      <dt className="text-texto-suave">{nombre}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  )
}
