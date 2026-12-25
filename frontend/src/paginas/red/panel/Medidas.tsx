/**
 * Probar medidas: qué se corta, qué cuesta y qué se habría evitado del ataque si se hubieran tomado en este momento.
 * Lo que consiguen se lee en grande sobre la red y se ve en ella; aquí no se ejecuta nada.
 */
import { ShieldCheck, TriangleAlert } from 'lucide-react'
import { useId, useMemo, type CSSProperties, type ReactNode } from 'react'

import { Boton } from '@/componentes/Boton'
import { BotonCopiar } from '@/componentes/BotonCopiar'
import { ENLACE } from '@/componentes/clases'
import { Plegable } from '@/componentes/Plegable'
import { Segmentos } from '@/componentes/Segmentos'
import { credenciales, DOMINIO, ejecuta, esControlador, type Escenario } from '@/dominio/escenario'
import type { Incidente } from '@/dominio/incidente'
import { informePlan, LIMITES } from '@/dominio/informe'
import { nombreMedida, tituloPaso } from '@/dominio/pasos'
import { mismoPlan, recomendar, type Recomendacion, type Resultado } from '@/dominio/plan'
import { consecuencias } from '@/dominio/preguntas'
import { mismaMedida, situar, type Medida, type Punto } from '@/dominio/razonador'
import { margenes, repasar } from '@/dominio/retrospectiva'
import { duracion, enumerar, hora } from '@/dominio/texto'
import { cn } from '@/lib/utils'

import { Bloque, Casilla } from './piezas'

interface Props {
  e: Escenario
  punto: Punto
  plan: Recomendacion
  resultado: Resultado
  incidentes: readonly Incidente[]
  alPoner: (medidas: readonly Medida[]) => void
  alAlternar: (m: Medida) => void
  tomados: readonly string[]
  alSuponer: (tomados: readonly string[]) => void
  alIr: (t: number) => void
}

export function Medidas({ e, punto, plan, resultado, incidentes, alPoner, alAlternar, tomados, alSuponer, alIr }: Props) {
  const { actual, minimo, completo } = plan
  const elegidas = resultado.medidas
  const planes = [
    ...(minimo.medidas.length ? [{ valor: 'minimo', texto: 'Lo mínimo', medidas: minimo.medidas }] : []),
    ...(completo ? [{ valor: 'completo', texto: 'Quitarle todo', medidas: completo.medidas }] : []),
    { valor: 'ninguna', texto: 'Ninguna', medidas: [] },
  ]
  const cuesta = consecuencias(e, resultado.impacto)
  return (
    <>
      {planes.length > 1 && (
        <Segmentos
          etiqueta="Planes"
          opciones={planes}
          valor={planes.find((p) => mismoPlan(p.medidas, elegidas))?.valor}
          alElegir={(v) => alPoner(planes.find((p) => p.valor === v)!.medidas)}
          className="mb-5 w-full"
        />
      )}
      <Elegir e={e} punto={punto} actual={actual} elegidas={elegidas} alAlternar={alAlternar} tomados={tomados} alSuponer={alSuponer} />
      {elegidas.length > 0 && (
        <Bloque titulo="Qué cuesta">
          <ul className="grid gap-1">{cuesta.length > 0 ? cuesta.map((x) => <li key={x}>{x}</li>) : <li>No se corta nada.</li>}</ul>
        </Bloque>
      )}
      <LoQuePasoDespues e={e} punto={punto} medidas={elegidas} alIr={alIr} />
      <Krbtgt e={e} punto={punto} />
      <Plegable titulo="Lo que este cálculo no tiene en cuenta" className="mt-6">
        <ul className="grid gap-1.5 text-sm text-texto-suave">
          {LIMITES.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </Plegable>
      <BotonCopiar className="mt-4 w-full" texto={() => informePlan(e, punto, actual, resultado, incidentes.filter((i) => punto.conocidos.some((x) => x.id === i.id)))}>
        Copiar el plan
      </BotonCopiar>
    </>
  )
}

/* --- Elegir ------------------------------------------------------------------------------------------------------ */

type PropsElegir = Pick<Props, 'e' | 'punto' | 'alAlternar' | 'tomados' | 'alSuponer'> & { actual: Resultado; elegidas: readonly Medida[] }

function Elegir({ e, punto, actual, elegidas, alAlternar, tomados, alSuponer }: PropsElegir) {
  const casilla = (m: Medida, nombre: string, nota: string) => (
    <Casilla key={`${m.tipo}:${m.valor}`} nombre={nombre} nota={nota} marcada={elegidas.some((x) => mismaMedida(x, m))} alCambiar={() => alAlternar(m)} />
  )
  const estado = (equipo: string) =>
    tomados.includes(equipo) ? 'Tomado, supuesto' : punto.establecido.has(ejecuta(equipo, 'user')) ? 'Tomado' : actual.equipos.includes(equipo) ? 'Puede llegar' : ''
  const internos = e.equipos.filter((x) => x.interno)
  const cves = [...new Set(e.vulnerabilidades.map((v) => v.cve))].sort()
  const libres = internos.filter((x) => tomados.includes(x.nombre) || !punto.establecido.has(ejecuta(x.nombre, 'user')))
  return (
    <div className="grid gap-4">
      <Conjunto titulo="Aislar un equipo">{internos.map((x) => casilla({ tipo: 'aislar', valor: x.nombre }, x.nombre, estado(x.nombre)))}</Conjunto>
      <Conjunto titulo="Cambiar una contraseña">
        {e.cuentas.map((c) =>
          casilla({ tipo: 'cuenta', valor: c.nombre }, c.nombre, punto.establecido.has(credenciales(c.nombre)) ? 'La tiene' : actual.alcance.has(credenciales(c.nombre)) ? 'Puede copiarla' : ''),
        )}
      </Conjunto>
      <Conjunto titulo="Corregir una vulnerabilidad" detalle="Asignadas para el proyecto: no salen de los datos.">
        {cves.map((cve) => {
          const suyas = e.vulnerabilidades.filter((v) => v.cve === cve)
          return casilla({ tipo: 'parche', valor: cve }, suyas[0].nombre, `En ${enumerar(suyas.map((v) => v.equipo))}`)
        })}
      </Conjunto>
      {libres.length > 0 && (
        <Plegable titulo="Suponer que también tiene…" abierto={tomados.length > 0}>
          {libres.map(({ nombre }) => (
            <Casilla key={nombre} nombre={nombre} marcada={tomados.includes(nombre)} alCambiar={() => alSuponer(tomados.includes(nombre) ? tomados.filter((x) => x !== nombre) : [...tomados, nombre])} />
          ))}
        </Plegable>
      )}
    </div>
  )
}

function Conjunto({ titulo, detalle, children }: { titulo: string; detalle?: string; children: ReactNode }) {
  const id = useId()
  return (
    <div role="group" aria-labelledby={id}>
      <h3 id={id}>{titulo}</h3>
      {detalle && <p className="text-sm text-texto-suave">{detalle}</p>}
      <div className="mt-0.5">{children}</div>
    </div>
  )
}

/* --- Si se hubiera hecho ----------------------------------------------------------------------------------------- */

/** El resto del ataque, con lo que estas medidas habrían impedido. Si ya no queda nada, cuánto margen hubo. */
function LoQuePasoDespues({ e, punto, medidas, alIr }: { e: Escenario; punto: Punto; medidas: readonly Medida[]; alIr: (t: number) => void }) {
  const { impedidos, siguen, salvados } = useMemo(() => repasar(e, punto.momento, medidas), [e, punto, medidas])
  const despues = [...impedidos, ...siguen].sort((a, b) => a.en - b.en)
  if (despues.length === 0) return <Margen e={e} alIr={alIr} />
  return (
    <Bloque titulo={medidas.length ? `Si se hubiera hecho a las ${hora(punto.momento)}` : 'Lo que consiguió después'}>
      <ol className="grid gap-2">
        {despues.map((r) => {
          const evitado = impedidos.includes(r)
          return (
            <li key={r.paso.id} className="grid grid-cols-[4rem_minmax(0,1fr)] gap-x-2">
              <span className="cifra text-texto-suave">{hora(r.en)}</span>
              <span className="min-w-0">
                <span className={cn('block transition-colors duration-200', evitado && 'text-texto-suave line-through decoration-texto-suave/60')}>{tituloPaso(r.paso)}</span>
                {evitado ? (
                  <span className="flex items-center gap-1 text-sm font-medium text-ok">
                    <ShieldCheck className="size-3.5" aria-hidden />
                    Evitado
                  </span>
                ) : (
                  medidas.length > 0 && <span className="text-sm font-medium text-peligro">Habría pasado igual</span>
                )}
              </span>
            </li>
          )
        })}
      </ol>
      <p className="mt-3 text-sm text-pretty text-texto-suave">
        {salvados.length > 0 && <span className="font-medium text-texto">{`${enumerar(salvados)} no ${salvados.length === 1 ? 'habría' : 'habrían'} caído. `}</span>}
        Es un repaso del ataque grabado, no una predicción.
      </p>
    </Bloque>
  )
}

function Margen({ e, alIr }: { e: Escenario; alIr: (t: number) => void }) {
  const lista = useMemo(() => margenes(e), [e])
  const aviso = lista[0]?.aviso
  const entonces = useMemo(() => {
    if (aviso === undefined) return
    const { minimo } = recomendar(e, situar(e, aviso))
    return { medidas: minimo.medidas, salvados: repasar(e, aviso, minimo.medidas).salvados }
  }, [e, aviso])
  if (aviso === undefined || !entonces) return null
  const maximo = Math.max(...lista.map((m) => m.cae - m.aviso))
  const todos = lista.every((m) => entonces.salvados.includes(m.equipo))
  return (
    <Bloque titulo="Cuánto margen hubo">
      <p className="text-texto-suave">Desde el primer aviso, a las {hora(aviso)}, hasta que cayó cada equipo.</p>
      <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2">
        {lista.map((m, i) => (
          <div key={m.equipo} className="contents">
            <dt className="font-medium">{m.equipo}</dt>
            <dd className="flex items-center gap-2">
              <span className="min-w-1" style={{ width: `${((m.cae - m.aviso) / maximo) * 58}%` }} aria-hidden>
                <span className="barra-ancha block h-2.5 rounded-sm bg-acento" style={{ '--i': i } as CSSProperties} />
              </span>
              <span className="cifra shrink-0">{duracion(m.cae - m.aviso)}</span>
            </dd>
          </div>
        ))}
      </dl>
      {entonces.salvados.length > 0 && (
        <p className="mt-3 text-pretty">
          Con <span className="font-medium">{enumerar(entonces.medidas.map((m) => nombreMedida(e, m)))}</span> en ese momento {todos ? 'no habría caído ninguno' : `no habría caído ${enumerar(entonces.salvados)}`}.
        </p>
      )}
      <Boton className="mt-3" onClick={() => alIr(aviso)}>
        Verlo a las {hora(aviso)}
      </Boton>
    </Bloque>
  )
}

/* --- El controlador de dominio ----------------------------------------------------------------------------------- */

const COMO_KRBTGT = 'https://learn.microsoft.com/windows-server/identity/ad-ds/manage/forest-recovery-guide/ad-forest-recovery-reset-the-krbtgt-password'

function Krbtgt({ e, punto }: { e: Escenario; punto: Punto }) {
  const conDominio = punto.establecido.has(DOMINIO) || e.equipos.some((x) => esControlador(e, x.nombre) && punto.establecido.has(ejecuta(x.nombre, 'admin')))
  if (!conDominio) return null
  return (
    <p className="mt-6 flex items-start gap-2.5 text-pretty">
      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-aviso" aria-hidden />
      <span>
        <strong className="font-semibold">Además, cambia dos veces la contraseña de krbtgt.</strong> Con el controlador de dominio en su poder pudo copiarla y fabricar accesos que parecen legítimos.{' '}
        <a href={COMO_KRBTGT} target="_blank" rel="noopener noreferrer" className={ENLACE}>
          Cómo hacerlo
        </a>
      </span>
    </p>
  )
}
