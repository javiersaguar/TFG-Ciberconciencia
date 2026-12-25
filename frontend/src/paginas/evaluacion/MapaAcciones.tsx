/**
 * El ejercicio de APT29 entero, acción a acción: cada cuadro es una y su color, hasta dónde llegó la prueba. Al elegir
 * uno se ve qué se buscaba, en qué equipo y a qué hora.
 */
import { Bell, ShieldAlert, X } from 'lucide-react'
import { Popover, Toolbar } from 'radix-ui'
import { useRef, useState } from 'react'
import { Link } from 'react-router'

import { ENLACE } from '@/componentes/clases'
import type { Catalogo } from '@/dominio/cobertura'
import { contarEtapas, ETAPAS, legible, nombreEvento, NOMBRE_ETAPA_ACCION, porPasos, type Accion, type Etapa } from '@/dominio/evaluacion'
import { enumerar, mayuscula } from '@/dominio/texto'
import { cn } from '@/lib/utils'

import { Leyenda } from './piezas'

const CLASE: Record<Etapa, string> = {
  omitida: 'rayado bg-superficie-hundida',
  sin_sensor: 'border border-dashed border-borde-fuerte',
  sin_rastro: 'border border-borde-fuerte',
  indicio: 'bg-calor-1 dark:bg-calor-2',
  sin_normalizar: 'border-2 border-calor-3 bg-superficie dark:border-calor-4',
  registro: 'bg-calor-3 dark:bg-calor-4',
  alerta: 'bg-acento text-sobre-acento',
  incidente: 'bg-acento-fuerte text-sobre-acento',
}
const ICONO: Partial<Record<Etapa, typeof Bell>> = { alerta: Bell, incidente: ShieldAlert }

interface Props {
  acciones: readonly Accion[]
  catalogo: Catalogo | undefined
  /** Cuáles se resaltan; sin función, todas. */
  llega: ((a: Accion) => boolean) | undefined
}

export function MapaAcciones({ acciones, catalogo, llega }: Props) {
  const pasos = porPasos(acciones)
  const cuenta = contarEtapas(acciones)
  // Una sola ficha para los 140 cuadros: se coloca junto al que se ha pulsado.
  const [elegida, setElegida] = useState<Accion>()
  const [abierta, setAbierta] = useState(false)
  const boton = useRef<HTMLElement>(null!)
  const nombreDe = (a: Accion) => (a.familia ? catalogo?.tecnicas[a.familia]?.nombre : undefined)
  return (
    <>
      <Toolbar.Root aria-label="Acciones del ejercicio de APT29" className="grid gap-y-5">
        {([1, 2] as const).map((dia) => (
          <section key={dia} aria-label={`Día ${dia}`}>
            <h4 className="mb-1.5 font-semibold">Día {dia}</h4>
            <ol className="grid gap-1 max-sm:gap-2">
              {pasos
                .filter((p) => p.dia === dia)
                .map((p) => (
                  <li key={p.numero} className="grid items-start gap-x-3 sm:grid-cols-[13rem_minmax(0,1fr)]">
                    <span className="text-sm leading-6 text-texto-suave">{p.titulo}</span>
                    <span className="flex flex-wrap gap-x-2 gap-y-1">
                      {p.bloques.map((bloque) => (
                        <span key={bloque[0].id} className="flex flex-wrap gap-1">
                          {bloque.map((a) => (
                            <Cuadro
                              key={a.id}
                              accion={a}
                              nombre={nombreDe(a)}
                              abierta={abierta && elegida === a}
                              apagada={llega !== undefined && !llega(a)}
                              alAbrir={(pulsado) => {
                                boton.current = pulsado
                                setElegida(a)
                                setAbierta(true)
                              }}
                            />
                          ))}
                        </span>
                      ))}
                    </span>
                  </li>
                ))}
            </ol>
          </section>
        ))}
      </Toolbar.Root>
      <Leyenda className="mt-5" claves={[...ETAPAS].reverse().map((e) => ({ texto: NOMBRE_ETAPA_ACCION[e], clase: CLASE[e], cuenta: cuenta[e] }))} />

      <Popover.Root open={abierta} onOpenChange={setAbierta}>
        <Popover.Anchor virtualRef={boton} />
        <Popover.Portal>
          <Popover.Content
            align="start"
            sideOffset={8}
            collisionPadding={12}
            aria-label={elegida && `Acción ${elegida.id}`}
            onCloseAutoFocus={(evento) => {
              evento.preventDefault()
              boton.current?.focus()
            }}
            className="flota z-50 w-88 max-w-[calc(100vw-1.5rem)] origin-(--radix-popover-content-transform-origin) rounded-xl border border-borde bg-superficie p-4 text-sm text-texto shadow-flotante"
          >
            {elegida && <Ficha accion={elegida} nombre={nombreDe(elegida)} />}
            <Popover.Close aria-label="Cerrar" className="pulsable absolute top-2.5 right-2.5 grid size-8 cursor-pointer place-items-center rounded-lg text-texto-suave hover:bg-superficie-hundida hover:text-texto">
              <X className="size-4" aria-hidden />
            </Popover.Close>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </>
  )
}

interface PropsCuadro {
  accion: Accion
  nombre: string | undefined
  abierta: boolean
  apagada: boolean
  alAbrir: (boton: HTMLElement) => void
}

function Cuadro({ accion: a, nombre, abierta, apagada, alAbrir }: PropsCuadro) {
  const Icono = ICONO[a.etapa]
  return (
    <Toolbar.Button
      aria-label={`${a.id}, ${nombre ?? a.tecnica}. ${NOMBRE_ETAPA_ACCION[a.etapa]}`}
      aria-haspopup="dialog"
      aria-expanded={abierta}
      onClick={(evento) => alAbrir(evento.currentTarget)}
      className={cn(
        'grid size-6 cursor-pointer place-items-center rounded-[5px] transition-[opacity,box-shadow] duration-200 ease-suave hover:ring-2 hover:ring-acento/50 aria-expanded:ring-2 aria-expanded:ring-texto [&_svg]:size-3.5',
        CLASE[a.etapa],
        apagada && 'opacity-15',
      )}
    >
      {Icono && <Icono strokeWidth={2.2} aria-hidden />}
    </Toolbar.Button>
  )
}

function Ficha({ accion: a, nombre }: { accion: Accion; nombre: string | undefined }) {
  const caso = a.dia === 1 ? 'dia1' : 'dia2'
  const eventos = enumerar(a.eventos.map((id, i) => (i ? nombreEvento(id).replace(/^S/, 's') : nombreEvento(id))))
  return (
    <>
      <p className="pr-8 text-base font-semibold">{nombre ?? `Técnica ${a.tecnica}`}</p>
      <p className="text-texto-suave">
        Acción {a.id}, {a.familia ?? `${a.tecnica}, retirada de ATT&CK`}
        {a.equipo && ` en ${a.equipo}`}
      </p>
      <p className="mt-3 flex items-center gap-2 font-medium">
        <span aria-hidden className={cn('size-3.5 shrink-0 rounded-[3px]', CLASE[a.etapa])} />
        {NOMBRE_ETAPA_ACCION[a.etapa]}
      </p>
      {a.motivo && <p className="mt-0.5 text-texto-suave">{mayuscula(a.motivo)}.</p>}
      {a.criterio.length > 0 && (
        <div className="mt-3 rounded-lg bg-superficie-alterna px-3 py-2">
          <p>{eventos}</p>
          <ul className="mt-1 grid gap-0.5 font-mono text-xs break-all text-texto-suave">
            {a.criterio.map((c) => (
              <li key={c.campo}>
                {c.campo} {c.op} «{legible(c.valor)}»
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
        {a.desde && a.hasta && (
          <Link to={`/cronologia?caso=${caso}&desde=${a.desde}&hasta=${a.hasta}${a.equipo ? `&equipo=${a.equipo}` : ''}`} className={ENLACE}>
            Cronología, {a.desde}
          </Link>
        )}
        {a.familia && (
          <Link to={`/attack?caso=${caso}&tecnica=${a.familia}`} className={ENLACE}>
            Técnica
          </Link>
        )}
      </p>
    </>
  )
}
