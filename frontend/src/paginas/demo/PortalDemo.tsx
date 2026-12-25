/**
 * La pantalla del ataque: lo que se proyecta o se graba mientras alguien lo cuenta con el mando en la mano.
 *
 * Quien mira está lejos, no toca nada y oye una explicación a la vez. Por eso el mapa ocupa todo el ancho, cada hito
 * se resume debajo en una sola idea y lo único que se mueve es lo que acaba de pasar. Los controles (vista 3D, notas,
 * tema) están en la cabecera para quien maneja el ordenador, y todo lo ya visto se puede recuperar en la línea de
 * tiempo. La pantalla solo lee: el avance lo decide el mando (o las flechas, en el ensayo sin mando).
 */
import { Box, CircleAlert, Network, WifiOff } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import type { Sesion } from '@/api/demo'
import { useMovimientoReducido } from '@/componentes/datos/useMovimientoReducido'
import { Logo } from '@/componentes/shell/Logo'
import { BotonTema } from '@/componentes/tema/BotonTema'

import { hayWebGL } from '../conciencia/webgl'
import { comoVariables, compasDe } from './coreografia'
import { EscenaMaqueta } from './EscenaMaqueta'
import { EscenaDecision, EscenaLaboratorio, EscenaPistas, EscenaRutas } from './Escenas'
import { EscenaRed } from './EscenaRed'
import { procedencia } from './guion'
import { LineaTiempo } from './LineaTiempo'
import { leerMomento } from './momento'
import { Notas } from './Notas'
import { Relato } from './Relato'
import { Relevo } from './Relevo'
import { Reloj } from './Reloj'
import { useSesion, type Conexion, type Enlace } from './useSesion'
import './base.css'
import './portal.css'

const ESTADO: Record<Conexion, string> = {
  local: 'Ensayo local',
  conectando: 'Conectando',
  conectada: 'Conectado',
  cortada: 'Sin conexión',
  caducada: 'Enlace caducado',
}

/** Qué hacer cuando algo va mal. Si va bien, en su lugar está el identificador de la sesión, el mismo que en el mando. */
const CONSEJO: Partial<Record<Conexion, string>> = {
  local: 'Con las flechas',
  cortada: 'Vista congelada',
  caducada: 'Abre el nuevo desde Conectar',
}

/** Lo que dura un hito nuevo: da tiempo a todo lo del grafo, y en la maqueta el punto recorre el salto dos veces. */
const NUEVO_MS = 3600

/** Qué hito se ve: el último, salvo que se elija uno anterior. `nuevo` es cierto un momento, cuando llega el siguiente. */
function useHito(n: number) {
  const [marca, setMarca] = useState<{ n: number; nuevo: boolean; elegido: number | null }>({ n, nuevo: false, elegido: null })
  if (marca.n !== n) setMarca({ n, nuevo: n === marca.n + 1 && marca.elegido === null, elegido: null })

  useEffect(() => {
    if (!marca.nuevo) return
    const reloj = window.setTimeout(() => setMarca((m) => ({ ...m, nuevo: false })), NUEVO_MS)
    return () => window.clearTimeout(reloj)
  }, [marca.n, marca.nuevo])

  return {
    indice: marca.elegido ?? n - 1,
    directo: marca.elegido === null,
    nuevo: marca.nuevo,
    elegir: (elegido: number | null) => setMarca({ n, nuevo: false, elegido }),
  }
}

function Vista({ s, enlace }: { s: Sesion; enlace: Enlace }) {
  const { indice, directo, nuevo, elegir } = useHito(s.steps.length)
  const [disponible] = useState(hayWebGL)
  const [tres, verTres] = useState(false)
  const reducido = useMovimientoReducido()
  const anima = nuevo && !reducido
  const { mover, conexion } = enlace

  const momento = useMemo(() => leerMomento(s, indice), [s, indice])
  const { escena, proyeccion, mapa, relato, hora } = momento
  const enMapa = escena === 'red' && proyeccion !== null
  const enEscenario = useMemo(() => ({ ...momento, tres: tres && enMapa }), [momento, tres, enMapa])
  const compas = compasDe(anima ? (enMapa && mapa ? mapa.compas : 'texto') : 'quieto', mapa?.evidencias)

  useEffect(() => {
    if (!mover) return
    const alPulsar = (e: KeyboardEvent) => {
      if (e.defaultPrevented || document.querySelector('[role="dialog"]')) return
      if (e.key === 'ArrowRight' || e.key === 'PageDown') mover(1)
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') mover(-1)
    }
    window.addEventListener('keydown', alPulsar)
    return () => window.removeEventListener('keydown', alPulsar)
  }, [mover])

  return (
    <main className="demo" data-anima={anima} style={comoVariables(compas)}>
      <header className="demo-cabecera">
        <div className="demo-titulo">
          <Logo className="demo-logo" />
          <div className="demo-dato">
            <h1>{s.title}</h1>
            <small>{procedencia(s)}</small>
          </div>
        </div>
        <Reloj hora={hora} anima={anima} />
        <div className="demo-mandos">
          {enMapa && (
            <div className="demo-conmutador" role="group" aria-label="Vista del mapa">
              <button type="button" aria-pressed={!tres} title="Grafo 2D" onClick={() => verTres(false)}>
                <Network aria-hidden />
                Grafo 2D
              </button>
              <button type="button" aria-pressed={tres} disabled={!disponible} title={disponible ? 'Maqueta 3D' : 'WebGL no disponible'} onClick={() => verTres(true)}>
                <Box aria-hidden />
                Maqueta 3D
              </button>
            </div>
          )}
          <Notas s={s} indice={indice} proyeccion={proyeccion} hayRuta={(mapa?.ruta.length ?? 0) > 0} />
          <BotonTema className="demo-tema" />
          <div className="demo-dato demo-conexion" role="status" data-conexion={conexion}>
            <span>
              {(conexion === 'cortada' || conexion === 'caducada') && <WifiOff aria-hidden />}
              {ESTADO[conexion]}
            </span>
            {CONSEJO[conexion] ? <small>{CONSEJO[conexion]}</small> : <code>{s.run}</code>}
          </div>
        </div>
      </header>

      <Relevo className="demo-escenario" clave={enEscenario.tres ? 'maqueta' : escena} dato={enEscenario}>
        {(m) => {
          if (m.escena === 'rutas') return <EscenaRutas s={m.vista} />
          if (m.escena === 'decision') return <EscenaDecision s={m.vista} />
          if (m.escena === 'pistas') return <EscenaPistas s={m.vista} />
          if (!m.proyeccion || !m.mapa) return <EscenaLaboratorio s={m.vista} />
          if (!m.tres) return <EscenaRed proyeccion={m.proyeccion} mapa={m.mapa} anima={anima} />
          return <EscenaMaqueta proyeccion={m.proyeccion} mapa={m.mapa} anima={anima} alVolver={() => verTres(false)} />
        }}
      </Relevo>

      <section className="demo-banda" aria-label="Qué está pasando" aria-live="polite">
        <Relevo clave={String(indice)} dato={relato}>
          {(r) => <Relato relato={r} />}
        </Relevo>
      </section>

      <LineaTiempo s={s} indice={indice} directo={directo} alElegir={elegir} alMover={mover} />
    </main>
  )
}

/** Todavía no hay nada que enseñar: o se está conectando, o el enlace ya no vale. */
function SinSesion({ conexion }: { conexion: Conexion }) {
  const caducada = conexion === 'caducada'
  return (
    <main className="demo demo-espera" role="status">
      {caducada ? <CircleAlert aria-hidden /> : <Logo className="demo-logo" />}
      <h1>{caducada ? 'Este enlace ha caducado' : conexion === 'cortada' ? 'No se encuentra el mando' : 'Conectando con el mando'}</h1>
      <p>{caducada ? 'Abre el nuevo enlace desde Conectar.' : 'La pantalla aparecerá sola en cuanto responda.'}</p>
    </main>
  )
}

export default function PortalDemo() {
  const enlace = useSesion()
  const s = enlace.sesion
  if (!s) return <SinSesion conexion={enlace.conexion} />
  // al cambiar de caso, o al revelar uno que iba a ciegas, la vista empieza de cero
  return <Vista key={`${s.run}-${s.caseId ?? 'ciegas'}`} s={s} enlace={enlace} />
}
