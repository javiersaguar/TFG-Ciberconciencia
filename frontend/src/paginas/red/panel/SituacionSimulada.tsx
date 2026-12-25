/** Cómo va el ataque simulado: lo grave que es y por qué, qué controla, a dónde va y qué corre más prisa. */
import { ArrowRight, Flag, Gem } from 'lucide-react'

import { Boton, BotonEnlace } from '@/componentes/Boton'
import { Plegable } from '@/componentes/Plegable'
import { enumerar, porciento } from '@/dominio/texto'
import { useEnlace } from '@/estado/useCaso'
import type { Puntuacion } from '@/paginas/conciencia/asistente/puntuacion'
import { porId, type Organizacion } from '@/paginas/conciencia/modelo'
import { comprometidosActivos } from '@/paginas/conciencia/simulacion'
import { cn } from '@/lib/utils'

import { ICONO_NODO } from '../iconos'
import { valiosos, type Analisis } from '../simulada'
import { Bloque, FilaEquipo } from './piezas'

interface Props {
  org: Organizacion
  analisis: Analisis
  segundo: number
  alElegir: (id: string) => void
  alVerMedidas: () => void
}

export function SituacionSimulada({ org, analisis: { ev, ruta, puntuacion, recomendaciones, areas, final }, segundo, alElegir, alVerMedidas }: Props) {
  const enlace = useEnlace()
  const activos = porId(org.activos)
  const suyos = comprometidosActivos(ev).map((id) => activos.get(id)!)
  const atacadas = areas.atacadas.filter((a) => a !== 'Externo')
  const [urgente] = recomendaciones

  if (!ev.empezado) {
    return (
      <>
        <p className="text-pretty">
          Es una farmacéutica inventada, con oficinas, laboratorio y planta de producción. Sirve para ensayar la respuesta a un ataque completo: decide qué medidas aplicar mientras avanza y mira qué habría
          pasado.
        </p>
        <Bloque titulo="Lo que hay que proteger">
          <ul>
            {org.activos
              .filter((a) => a.joya)
              .map((a) => (
                <FilaEquipo key={a.id} icono={Gem} tinta="text-acento" titulo={a.nombre} detalle={a.area} alPulsar={() => alElegir(a.id)} />
              ))}
          </ul>
        </Bloque>
      </>
    )
  }
  return (
    <>
      {final?.tono === 'contenido' && <p className="mb-5 text-pretty">{final.texto}</p>}
      <Gravedad puntuacion={puntuacion} />
      {!final && urgente && (
        <section className="mt-5 rounded-xl bg-superficie-alterna p-3.5">
          <h2 className="text-base">Lo más urgente</h2>
          <p className="mt-1">{urgente.titulo}</p>
          <Boton className="mt-3 w-full" onClick={alVerMedidas}>
            {recomendaciones.length === 1 ? 'Ver la medida' : `Ver las ${recomendaciones.length} medidas`}
            <ArrowRight aria-hidden />
          </Boton>
        </section>
      )}
      {ev.impactos.length > 0 && (
        <Bloque titulo="Objetivos que ha conseguido">
          <ul className="grid gap-1.5">
            {ev.impactos.map((p) => (
              <li key={p.id} className="flex items-start gap-3">
                <Flag className="mt-[0.2rem] size-[1.125rem] shrink-0 text-peligro" aria-hidden />
                {p.impacto}
              </li>
            ))}
          </ul>
        </Bloque>
      )}
      {suyos.length > 0 && (
        <Bloque titulo="Lo que controla el atacante">
          <ul>
            {suyos.map((a) => (
              <FilaEquipo key={a.id} icono={ICONO_NODO[a.tipo]} tinta="text-peligro" titulo={a.nombre} detalle={a.area} alPulsar={() => alElegir(a.id)} />
            ))}
          </ul>
        </Bloque>
      )}
      <Bloque titulo="A dónde va">
        {ruta ? (
          <ul>
            {ruta.camino.slice(1).map((id, i, resto) => {
              const a = activos.get(id)!
              const ultimo = i === resto.length - 1
              return (
                <FilaEquipo
                  key={id}
                  icono={ultimo ? Gem : ICONO_NODO[a.tipo]}
                  tinta="text-aviso"
                  titulo={a.nombre}
                  detalle={ultimo ? `Lo más valioso a su alcance, a ${ruta.saltos} ${ruta.saltos === 1 ? 'salto' : 'saltos'}` : `Desde ${activos.get(ruta.camino[i])!.nombre}`}
                  alPulsar={() => alElegir(id)}
                />
              )
            })}
          </ul>
        ) : (
          <p className="text-texto-suave">
            {suyos.length === 0
              ? 'No controla ningún equipo desde el que seguir.'
              : valiosos(org, ev).aSalvo.length === 0
                ? 'Ya ha tomado todo lo que había que proteger.'
                : 'Desde lo que controla no tiene camino a nada más que haya que proteger.'}
          </p>
        )}
      </Bloque>
      {(atacadas.length > 0 || areas.enRiesgo.length > 0) && (
        <Bloque titulo="Áreas de la empresa">
          {atacadas.length > 0 && <p>Afectadas: {enumerar(atacadas)}.</p>}
          {areas.enRiesgo.length > 0 && <p>En riesgo: {enumerar(areas.enRiesgo)}.</p>}
        </Bloque>
      )}
      <BotonEnlace to={enlace('/respuesta', { caso: 'helios', t: String(Math.round(segundo)) })} tono="sutil" tamano="menor" className="mt-5 -ml-2.5">
        Plan completo de este momento
        <ArrowRight aria-hidden />
      </BotonEnlace>
    </>
  )
}

const TINTA: Record<Puntuacion['nivel'], string> = { 'Sin incidente': 'text-texto-suave', Baja: 'text-sev-baja', Media: 'text-sev-media', Alta: 'text-sev-alta', Crítica: 'text-sev-critica' }

/** De 0 a 100, siempre con lo que pesa cada factor. */
function Gravedad({ puntuacion: { total, nivel, factores } }: { puntuacion: Puntuacion }) {
  return (
    <section aria-label="Gravedad">
      <p className="flex items-baseline gap-2">
        <span className="cifra text-3xl font-semibold tracking-tight">{total}</span>
        <span className="text-texto-suave">de 100</span>
        <span className={cn('font-semibold', TINTA[nivel])}>Gravedad {nivel.toLowerCase()}</span>
      </p>
      {factores.length > 0 && (
        <Plegable titulo="Por qué" className="mt-1">
          <ul className="grid gap-2.5" aria-label="Factores de la gravedad">
            {factores.map((f) => (
              <li key={f.clave}>
                <span className="flex items-baseline justify-between gap-3">
                  <span className="font-medium">{f.titulo}</span>
                  <span className="cifra shrink-0">{porciento(f.valor)}</span>
                </span>
                <span className="block text-sm text-texto-suave">
                  {f.explicacion} Pesa un {porciento(f.peso)}.
                </span>
              </li>
            ))}
          </ul>
        </Plegable>
      )}
    </section>
  )
}
