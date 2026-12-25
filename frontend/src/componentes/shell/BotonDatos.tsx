/** «Datos»: de dónde sale lo que se ve y qué conviene saber al leerlo. Uno por página, siempre en el mismo sitio. */
import { Archive, Database, FlaskConical, RefreshCw } from 'lucide-react'
import { Popover } from 'radix-ui'
import { useState } from 'react'
import { useLocation, useSearchParams } from 'react-router'

import { cn } from '@/lib/utils'

import { Boton } from '../Boton'
import { procedenciaDe } from './procedencia'
import { useEstadoDatos } from './useEstadoDatos'

const TITULO = { real: 'Datos reales', mixta: 'Datos reales, con partes de ejemplo', ejemplo: 'Datos de ejemplo' }

export function BotonDatos() {
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  const { tipo, notas } = procedenciaDe(pathname, params.get('caso') ?? params.get('org'))
  const { estado, reintentar } = useEstadoDatos()
  const [probando, setProbando] = useState(false)
  const copia = estado.origen === 'copia'
  const ejemplo = tipo === 'ejemplo'
  const Icono = ejemplo ? FlaskConical : copia ? Archive : Database
  // Lo inventado y la copia se dicen a la vista; que todo va bien no hace falta gritarlo.
  const texto = ejemplo ? 'Ejemplo' : copia ? 'Copia guardada' : 'Datos'

  return (
    <Popover.Root>
      <Popover.Trigger
        className={cn(
          'pulsable flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium',
          ejemplo || copia ? 'bg-aviso-suave text-aviso' : 'text-texto-suave hover:bg-superficie-hundida hover:text-texto',
        )}
      >
        <Icono className={cn('size-4 shrink-0', ejemplo && 'max-md:hidden')} aria-hidden />
        <span className={cn(!ejemplo && '@max-6xl/barra:sr-only')}>{texto}</span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={6}
          collisionPadding={8}
          className="flota z-50 w-88 max-w-[calc(100vw-1rem)] origin-(--radix-popover-content-transform-origin) rounded-xl border border-borde bg-superficie p-4 text-sm text-texto shadow-flotante"
        >
          <p className="font-semibold">{TITULO[tipo]}</p>
          {!ejemplo && estado.origen === 'api' && <p className="mt-1 text-texto-suave">Leídos ahora mismo de la API del proyecto.</p>}
          {copia && (
            <div className="mt-1 text-texto-suave">
              <p>
                {estado.motivo}. Se usa la copia que viaja con el portal{estado.fecha ? `, del ${estado.fecha}` : ''}: son las mismas cifras.
              </p>
              <Boton
                tamano="menor"
                className="mt-2.5"
                disabled={probando}
                onClick={() => {
                  setProbando(true)
                  void reintentar().finally(() => setProbando(false))
                }}
              >
                <RefreshCw className={cn(probando && 'animate-spin motion-reduce:animate-none')} aria-hidden />
                Probar la API
              </Boton>
            </div>
          )}
          {notas.length > 0 && (
            <ul className="mt-3 grid gap-2 border-t border-borde pt-3 text-texto-suave">
              {notas.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
