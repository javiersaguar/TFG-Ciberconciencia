/**
 * Lo que comparten un ataque real y uno simulado: la red en 3D o en plano, la cámara, las capas, el panel de la derecha
 * y la barra del tiempo. Quien lo usa pone los datos (`Vista`) y lo que se cuenta al lado.
 */
import { Box, Layers, Map as IconoPlano } from 'lucide-react'
import { lazy, Suspense, useState, type ReactNode } from 'react'

import { Casillas } from '@/componentes/Casillas'
import { useMovimientoReducido } from '@/componentes/datos/useMovimientoReducido'
import { Mandos } from '@/componentes/Mandos'
import { MarcoLienzo } from '@/componentes/MarcoLienzo'
import { Segmentos } from '@/componentes/Segmentos'
import { useEscape } from '@/componentes/useEscape'
import { useModo } from '@/componentes/useModo'
import { usePantallaCompleta } from '@/componentes/usePantallaCompleta'

import type { MandoCamara } from './escena/Camara'
import type { Capas } from './escena/Maqueta'
import type { Trafico } from './escena/Trafico3D'
import { Leyenda } from './Leyenda'
import { Plano } from './Plano'
import type { Vista } from './vista'

// three.js solo se descarga si se va a ver el 3D.
const Maqueta = lazy(() => import('./escena/Maqueta'))

type Capa = keyof Capas
const NOMBRE_CAPA: Record<Capa, { texto: string; detalle: string }> = {
  alertas: { texto: 'Alertas', detalle: 'Cuántas lleva cada equipo, por gravedad' },
  conexiones: { texto: 'Conexiones', detalle: 'Qué equipos se han hablado' },
  posibles: { texto: 'Saltos posibles', detalle: 'Hasta dónde puede llegar' },
}

/** Lo que ocupa el titular sobre el lienzo. */
const TITULAR = 104

interface Props {
  vista: Vista
  /** Lo más importante, en grande sobre la red. */
  titular: ReactNode
  capas: readonly Capa[]
  elegido?: string
  alElegir: (id: string | undefined) => void
  enMarcha: boolean
  trafico?: Trafico
  /** Se ha pedido seguir el ataque: si está parado, que empiece. */
  alSeguir: () => void
  panel: ReactNode
  /** La barra del tiempo. */
  tiempo: ReactNode
}

export function Marco({ vista, titular, capas: admitidas, elegido, alElegir, enMarcha, trafico, alSeguir, panel, tiempo }: Props) {
  const { modo, puede3d, ancha, ver, alFallar } = useModo('tfg-vista-red')
  const quieto = useMovimientoReducido()
  const lista = modo === 'plano' && !ancha
  const [seguir, setSeguir] = useState(false)
  const [girar, setGirar] = useState(false)
  const [orden, setOrden] = useState<MandoCamara['orden']>()
  const [ocultas, setOcultas] = useState<readonly Capa[]>([])
  const { ampliada, alternar } = usePantallaCompleta()
  const visibles = admitidas.filter((c) => !ocultas.includes(c))
  const capas: Capas = { alertas: visibles.includes('alertas'), conexiones: visibles.includes('conexiones'), posibles: visibles.includes('posibles') }
  const mandar = (tipo: NonNullable<MandoCamara['orden']>['tipo']) => setOrden((o) => ({ tipo, n: (o?.n ?? 0) + 1 }))
  const elegir = (id: string) => alElegir(id === elegido ? undefined : id)
  useEscape(Boolean(elegido), () => alElegir(undefined))
  const ampliar = { activo: ampliada, alternar }

  return (
    <MarcoLienzo
      nombre={`La red de ${vista.nombre}`}
      crece={lista}
      dibujo={
        modo === '3d' ? (
          <Suspense
            fallback={
              <div role="status" className="hueco absolute inset-0">
                <span className="sr-only">Cargando la maqueta</span>
              </div>
            }
          >
            <Maqueta vista={vista} capas={capas} camara={{ seguir, girar, orden }} elegido={elegido} alElegir={elegir} enMarcha={enMarcha} trafico={trafico} alFallar={alFallar} />
            <Mandos
              alAcercar={() => mandar('acercar')}
              alAlejar={() => mandar('alejar')}
              encuadrar="Ver toda la red"
              alEncuadrar={() => {
                setSeguir(false)
                mandar('encuadrar')
              }}
              seguir={{
                activo: seguir,
                alternar: () => {
                  setSeguir(!seguir)
                  if (!seguir) alSeguir()
                },
              }}
              girar={quieto ? undefined : { texto: 'Girar la red', activo: girar, alternar: () => setGirar(!girar) }}
              ampliar={ampliar}
            />
          </Suspense>
        ) : (
          !lista && <Plano vista={vista} capas={capas} elegido={elegido} alElegir={elegir} estrecha={false} arriba={TITULAR} ampliar={ampliar} />
        )
      }
      titular={titular}
      controles={
        <>
          {puede3d && (
            <Segmentos
              etiqueta="Cómo se ve la red"
              opciones={[
                { valor: '3d', texto: '3D', icono: Box },
                { valor: 'plano', texto: 'Plano', icono: IconoPlano },
              ]}
              valor={modo}
              alElegir={ver}
            />
          )}
          <Casillas
            etiqueta={
              <>
                <Layers className="size-4" aria-hidden />
                Capas
              </>
            }
            opciones={admitidas.map((c) => ({ valor: c, ...NOMBRE_CAPA[c] }))}
            elegidas={visibles}
            alAlternar={(c) => setOcultas(ocultas.includes(c) ? ocultas.filter((x) => x !== c) : [...ocultas, c])}
          />
        </>
      }
      debajo={lista && <Plano vista={vista} capas={capas} elegido={elegido} alElegir={elegir} estrecha arriba={0} ampliar={ampliar} />}
      leyenda={<Leyenda vista={vista} alertas={capas.alertas} estados={modo === '3d' && vista.zonas.length > 3} />}
      etiquetaPanel="Qué pasa en la red"
      panel={panel}
      tiempo={tiempo}
    />
  )
}
