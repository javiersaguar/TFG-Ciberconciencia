/** Preguntar por un valor: si alguien lo ha avisado, de qué programa es, quién lo usa y si el aviso sigue valiendo. */
import { CircleHelp, Clock, Radar, ShieldAlert, Unplug, type LucideIcon } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import { Link } from 'react-router'

import { useIndicador } from '@/api/amenazas'
import { ApiNoDisponible } from '@/api/fuente'
import { Boton } from '@/componentes/Boton'
import { Huecos } from '@/componentes/Cargando'
import { CAMPO, ENLACE } from '@/componentes/clases'
import type { Amenazas, Indicador } from '@/dominio/amenazas'
import { desactivar, esPrivada, limpiar, parteDe, tipoDe } from '@/dominio/indicador'
import { diaCorto, enumerar, miles, yMas } from '@/dominio/texto'
import { useEnlace } from '@/estado/useCaso'
import { cn } from '@/lib/utils'

import { masConocidos } from './programas'

const NOMBRE = { direccion: 'dirección', dominio: 'dominio', url: 'URL', hash: 'hash' } as const
/** Un hash entero no cabe en una frase. */
const corto = (v: string) => (v.length > 44 ? `${v.slice(0, 12)}…${v.slice(-6)}` : v)

export function Comprobador({ pedido, alPedir, amenazas }: { pedido: string; alPedir: (valor: string) => void; amenazas: Amenazas }) {
  const id = useId()
  const [escrito, setEscrito] = useState(pedido)
  const [previo, setPrevio] = useState(pedido)
  // Otra parte del portal puede pedir uno (la búsqueda): el campo lo enseña.
  if (previo !== pedido) {
    setPrevio(pedido)
    setEscrito(pedido)
  }
  const reconocido = tipoDe(pedido) !== undefined
  const pedir = (texto: string) => {
    setEscrito(texto)
    alPedir(limpiar(texto))
  }
  return (
    <div>
      <form
        role="search"
        className="max-w-3xl"
        onSubmit={(e) => {
          e.preventDefault()
          pedir(escrito)
        }}
      >
        <label htmlFor={id} className="text-lg font-semibold">
          ¿Alguien ha avisado de este valor?
        </label>
        <div className="mt-2 flex gap-2">
          <input
            id={id}
            type="text"
            value={escrito}
            maxLength={2048}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            placeholder="Dirección, dominio, URL o hash"
            aria-invalid={(pedido !== '' && !reconocido) || undefined}
            aria-describedby={pedido !== '' && !reconocido ? `${id}-fallo` : undefined}
            onChange={(e) => setEscrito(e.target.value)}
            className={cn(CAMPO, 'h-11 text-base')}
          />
          <Boton type="submit" tono="principal" className="h-11" disabled={escrito.trim() === ''}>
            Comprobar
          </Boton>
        </div>
        {pedido !== '' && !reconocido ? (
          <p id={`${id}-fallo`} role="alert" className="mt-2 text-sm text-peligro">
            Eso no parece una dirección, un dominio, una URL ni un hash.
          </p>
        ) : (
          <p className="mt-2 flex flex-wrap items-baseline gap-x-1.5 text-sm text-texto-suave">
            Prueba con
            {amenazas.indicadores.ejemplos.map((e, i) => (
              <span key={e}>
                {i > 0 && 'o con '}
                <button type="button" className={cn(ENLACE, 'cifra')} aria-label={`Comprobar ${desactivar(e)}`} onClick={() => pedir(e)}>
                  {corto(desactivar(e))}
                </button>
              </span>
            ))}
          </p>
        )}
      </form>
      {reconocido && <Respuesta key={pedido} valor={pedido} amenazas={amenazas} />}
    </div>
  )
}

function Respuesta({ valor, amenazas }: { valor: string; amenazas: Amenazas }) {
  const privada = esPrivada(valor)
  const entero = useIndicador(privada ? '' : valor)
  const parte = parteDe(valor)
  const suelta = useIndicador(parte && entero.data?.length === 0 ? parte : '')
  if (privada) {
    return (
      <Marco icono={CircleHelp} titulo="Es una dirección privada" valor={valor}>
        <p>Solo existe dentro de una red, así que ninguna lista pública la tiene. Las que usa el atacante de las capturas son de este tipo.</p>
      </Marco>
    )
  }
  const error = entero.error ?? suelta.error
  if (error) {
    return (
      <Marco icono={Unplug} titulo="Ahora no se puede comprobar" valor={valor}>
        <p>{error instanceof ApiNoDisponible ? `La lista tiene ${miles(amenazas.indicadores.total)} indicadores y no viaja con el portal: hace falta la API.` : error.message}</p>
        <Boton className="mt-3" onClick={() => void (entero.error ? entero : suelta).refetch()}>
          Reintentar
        </Boton>
      </Marco>
    )
  }
  const faltaParte = parte !== undefined && entero.data?.length === 0
  if (!entero.data || (faltaParte && !suelta.data)) return <Huecos alturas={[148]} className="mt-5 max-w-3xl" />
  const hallados = faltaParte ? (suelta.data ?? []) : entero.data
  if (hallados.length > 0) return <Hallado valor={valor} hallados={hallados} parte={faltaParte ? parte : undefined} amenazas={amenazas} />
  const tipo = NOMBRE[tipoDe(valor)!]
  return (
    <Marco icono={Radar} titulo="No está en la lista" valor={valor}>
      <p>
        {parte ? `Tampoco está ${desactivar(parte)}. ` : ''}No quiere decir que {tipo === 'hash' ? 'el fichero' : tipo === 'dominio' ? 'el dominio' : `la ${tipo}`} sea de fiar: la lista es del {diaCorto(Date.parse(amenazas.indicadores.foto))} y solo tiene lo que alguien avisó.
      </p>
    </Marco>
  )
}

function Hallado({ valor, hallados, parte, amenazas }: { valor: string; hallados: readonly Indicador[]; parte: string | undefined; amenazas: Amenazas }) {
  const enlace = useEnlace()
  const vigentes = hallados.filter((h) => !h.caducado)
  const h = vigentes[0] ?? hallados[0]
  const programa = amenazas.programas.find((p) => p.id === h.programa)
  const grupos = programa ? masConocidos(programa.id, amenazas.grupos) : []
  const puertos = [...new Set(hallados.flatMap((x) => /:(\d+)$/.exec(x.valor)?.[1] ?? []))]
  return (
    <Marco icono={vigentes.length > 0 ? ShieldAlert : Clock} alerta={vigentes.length > 0} titulo={vigentes.length > 0 ? 'Avisado, y el aviso sigue valiendo' : 'Avisado, pero el aviso ha caducado'} valor={valor}>
      <p>
        {parte && `No está entero, pero sí ${desactivar(parte)}. `}
        Es de <strong className="font-semibold text-texto">{h.familia ?? 'un programa sin identificar'}</strong>. Se avisó el {diaCorto(h.desde)}, con una confianza de {h.confianza} sobre 100
        {puertos.length > 1 && `, en los puertos ${enumerar(puertos)}`}.{' '}
        {h.hasta !== null &&
          (h.caducado ? `Valía hasta el ${diaCorto(h.hasta)}: ${h.tipo.includes('hash') ? 'ha pasado mucho tiempo' : 'desde entonces puede haber cambiado de manos'}.` : `Vale hasta el ${diaCorto(h.hasta)}.`)}
      </p>
      {programa && grupos.length > 0 && (
        <p className="mt-2">
          {grupos.length === 1 ? 'Lo usa' : `Lo usan ${grupos.length} grupos:`}{' '}
          {grupos.slice(0, 5).map((g, i) => (
            <span key={g.id}>
              {i > 0 && ', '}
              <Link to={enlace('/inteligencia', { actor: g.id })} className={ENLACE}>
                {g.nombre}
              </Link>
            </span>
          ))}
          {grupos.length > 5 && yMas(grupos.length - 5)}.
        </p>
      )}
    </Marco>
  )
}

function Marco({ icono: Icono, alerta, titulo, valor, children }: { icono: LucideIcon; alerta?: boolean; titulo: string; valor: string; children: ReactNode }) {
  return (
    <section aria-live="polite" className="entrada-pieza mt-5 grid max-w-3xl grid-cols-[auto_minmax(0,1fr)] gap-x-4 rounded-2xl border border-borde bg-superficie p-5 shadow-tarjeta">
      <Icono className={cn('mt-0.5 size-6', alerta ? 'text-peligro' : 'text-texto-suave')} strokeWidth={1.8} aria-hidden />
      <div className="min-w-0">
        <h2 className="text-xl">{titulo}</h2>
        <p className="font-mono text-sm break-all">{desactivar(valor)}</p>
        <div className="mt-2 text-pretty text-texto-suave">{children}</div>
      </div>
    </section>
  )
}
