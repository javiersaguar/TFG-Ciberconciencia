/**
 * Moverse por un ataque real para ver qué se sabía en cada momento: el perfil de alertas por minuto, una marca por
 * incidente y el momento que se mira. Reproducir lo recorre solo (`useReproductor`).
 */
import { Pause, Play, SkipForward } from 'lucide-react'
import { useMemo } from 'react'

import { Boton } from '@/componentes/Boton'
import { porMinuto, type AlertaSuelta } from '@/dominio/actividad'
import type { Escenario } from '@/dominio/escenario'
import { dia, enumerar, hora, horaCorta } from '@/dominio/texto'
import { cn } from '@/lib/utils'

import { Barra, type MarcaBarra } from './Barra'
import { cambios, marcas, posicion } from './marcas'
import type { Reproductor } from './useReproductor'

interface Props {
  escenario: Escenario
  /** Las alertas del ataque, para el perfil. */
  alertas: readonly AlertaSuelta[]
  momento: number
  /** Mientras se arrastra o se reproduce. */
  alMover: (t: number) => void
  /** Al soltar y con cualquier otra forma de cambiarlo. */
  alFijar: (t: number) => void
  reproductor: Reproductor
  /** Reproducir es la acción principal de la página: el botón lleva su nombre. */
  principal?: boolean
  className?: string
}

export function LineaTiempo({ escenario: e, alertas, momento, alMover, alFijar, reproductor, principal, className }: Props) {
  const saltos = useMemo(() => cambios(e), [e])
  const puntos = useMemo(
    () =>
      marcas(e).map(
        ({ en, donde, titulos }): MarcaBarra => ({
          en,
          donde,
          nombre: `Ir a las ${hora(en)}: ${enumerar(titulos)}`,
          pista: (
            <>
              <span className="cifra font-semibold">{hora(en)}</span>
              {titulos.map((t) => (
                <span key={t} className="block">
                  {t}
                </span>
              ))}
            </>
          ),
        }),
      ),
    [e],
  )
  const { enMarcha, velocidad, alternar, parar, cambiarVelocidad } = reproductor
  const Icono = enMarcha ? Pause : Play
  const accion = enMarcha ? 'Pausar' : 'Reproducir'
  return (
    <Barra
      etiqueta="Momento del ataque"
      inicio={e.inicio}
      fin={e.fin}
      valor={momento}
      texto={hora(momento)}
      detalle={`${dia(momento)}, hora UTC`}
      extremos={[horaCorta(e.inicio), horaCorta(e.fin)]}
      marcas={puntos}
      saltos={saltos}
      enMarcha={enMarcha}
      parar={parar}
      alMover={alMover}
      alFijar={alFijar}
      className={className}
      mandos={
        <>
          <Boton tono={principal ? 'principal' : 'normal'} tamano={principal ? 'normal' : 'icono'} aria-label={principal ? undefined : accion} title={principal ? undefined : accion} onClick={alternar} className={cn(principal && 'w-32')}>
            <Icono aria-hidden />
            {principal && accion}
          </Boton>
          <Boton
            tamano="icono"
            tono="neutro"
            aria-label="Ir al final"
            title="Ir al final"
            disabled={momento >= e.fin}
            onClick={() => {
              parar()
              alFijar(e.fin)
            }}
          >
            <SkipForward aria-hidden />
          </Boton>
          <Boton tamano="icono" tono="neutro" className="cifra text-sm" aria-label={`Velocidad ×${velocidad}. Cambiar`} title="Velocidad" onClick={cambiarVelocidad}>
            ×{velocidad}
          </Boton>
        </>
      }
      fondo={
        <>
          <Perfil e={e} alertas={alertas} className="fill-borde-fuerte/45" />
          <Perfil e={e} alertas={alertas} className="linea-perfil-hecho fill-acento/55" recorte={posicion(e, momento)} />
        </>
      }
    />
  )
}

const MINUTO = 60_000

/** Una barra por minuto. Sirve para ver dónde se concentra el ataque; las cifras están en la página. */
function Perfil({ e, alertas, recorte, className }: { e: Escenario; alertas: readonly AlertaSuelta[]; recorte?: number; className: string }) {
  const minutos = useMemo(() => porMinuto(alertas, e.inicio, e.fin).filter((m) => m.total), [alertas, e])
  const alto = Math.max(1, ...minutos.map((m) => m.total))
  return (
    <svg className={cn('linea-perfil', className)} viewBox={`0 0 ${e.fin - e.inicio} ${alto}`} preserveAspectRatio="none" style={recorte === undefined ? undefined : { clipPath: `inset(0 ${(1 - recorte) * 100}% 0 0)` }}>
      {minutos.map((m) => {
        const h = Math.max(m.total, alto * 0.07)
        return <rect key={m.en} x={m.en - e.inicio + MINUTO * 0.09} y={alto - h} width={MINUTO * 0.82} height={h} />
      })}
    </svg>
  )
}
