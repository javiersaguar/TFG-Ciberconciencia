/** La rueda en plano: las cuñas, sus nombres y lo que hay marcado. Se dibuja a la medida que se le pida. */
import { useId, useMemo, type RefObject } from 'react'

import { cn } from '@/lib/utils'

import { cuna, punto, RADIO, rotular, type Rotulo, type Rueda } from './rueda'
import { altura, type VistaRueda } from './vista'

interface Props {
  rueda: Rueda
  vista: VistaRueda
  /** Las alertas de la técnica que más tiene: su círculo es el más grande. */
  maximo: number
  /** Lo que enseña, para quien no lo ve. */
  etiqueta: string
  elegida?: string
  /** Solo los nombres de las tácticas que tienen alguna marca. */
  soloMarcadas?: boolean
  /** Lo que mide de lado, en píxeles. */
  lado: number
  ref?: RefObject<SVGSVGElement | null>
}

/** Medio lado del dibujo: la rueda y, alrededor, los nombres. */
const LADO = 11.9

export function DibujoRueda({ rueda, vista, maximo, etiqueta, elegida, soloMarcadas, lado, ref }: Props) {
  /** Unidades del dibujo que mide un píxel. */
  const px = (2 * LADO) / lado
  const puntos = useMemo(() => rueda.asientos.map((a) => `M${a.x} ${a.z}h0`).join(''), [rueda])
  const suyo = elegida ? rueda.sitio.get(elegida) : undefined
  const lineas = enLineas(vista.centro.titulo)
  const cuerpo = Math.min(15 * px, 5.6 / Math.max(...lineas.map((l) => l.length)))
  const letra = (lado < 480 ? 10.5 : 12) * px
  const marcadas = new Set([...vista.marcas].filter(([, m]) => soloMarcadas || m.alertas > 0).map(([id]) => rueda.sitio.get(id)!.tactica))
  const rotulos = rotular(soloMarcadas ? rueda.sectores.filter((s) => marcadas.has(s.clave)) : rueda.sectores, letra, (clave) => marcadas.has(clave))
  return (
    <svg ref={ref} role="img" aria-label={etiqueta} width={lado} height={lado} viewBox={`${-LADO} ${-LADO} ${2 * LADO} ${2 * LADO}`} className="block overflow-visible">
      {rueda.sectores.map((s) => (
        <path key={s.clave} d={cuna(s)} className="fill-superficie" />
      ))}
      <path d={puntos} className="stroke-borde-fuerte/40" strokeWidth={0.22} strokeLinecap="round" />
      {vista.hilos.map((id) => {
        const { x, z, r } = rueda.sitio.get(id)!
        const desde = RADIO.plaza / r
        return <path key={`${vista.centro.titulo} ${id}`} d={`M${x * desde} ${z * desde}L${x} ${z}`} pathLength={1} className={cn('trazo-dibuja', vista.marcas.get(id)!.tipo === 'comun' ? 'stroke-acento/45' : 'stroke-borde-fuerte/70')} strokeWidth={1.4 * px} />
      })}
      {[...vista.marcas].map(([id, m]) => {
        const { x, z } = rueda.sitio.get(id)!
        const columna = m.alertas > 0
        return (
          <circle
            key={id}
            cx={x}
            cy={z}
            r={columna ? 0.16 + 0.2 * altura(m.alertas, maximo) : 0.15}
            strokeWidth={0.1}
            className={cn('aparece-trazo', m.tipo === 'comun' ? 'fill-acento' : m.tipo === 'vista' ? 'fill-borde-fuerte' : m.tipo === 'con_regla' ? 'fill-texto' : 'fill-superficie stroke-relleno-media')}
          />
        )
      })}
      {suyo && <circle cx={suyo.x} cy={suyo.z} r={0.46} className="fill-none stroke-acento" strokeWidth={2 * px} />}
      <circle r={RADIO.plaza} className="fill-superficie" />
      <text textAnchor="middle" className="fill-texto font-semibold" fontSize={cuerpo}>
        {lineas.map((l, i) => (
          <tspan key={l} x={0} y={(i - (lineas.length - 1) / 2 - 0.12) * cuerpo * 1.1}>
            {l}
          </tspan>
        ))}
      </text>
      <text textAnchor="middle" y={(lineas.length / 2 + 0.75) * cuerpo * 1.1} className="cifra fill-texto-suave" fontSize={Math.min(12 * px, 0.72)}>
        {vista.centro.detalle}
      </text>
      {rotulos.map((r) => (
        <NombreTactica key={r.clave} rotulo={r} letra={letra} marcada={marcadas.has(r.clave)} />
      ))}
    </svg>
  )
}

/** Como mucho dos líneas: «Threat» y «Group-3390». */
function enLineas(texto: string): string[] {
  const palabras = texto.split(' ')
  if (palabras.length === 1 || texto.length <= 9) return [texto]
  const corte = palabras.findIndex((_, i) => i > 0 && palabras.slice(0, i + 1).join(' ').length > texto.length / 2 + 1)
  const i = corte < 1 ? palabras.length - 1 : corte
  return [palabras.slice(0, i).join(' '), palabras.slice(i).join(' ')]
}

/** El nombre sigue el borde de su cuña, y en la mitad de abajo se le da la vuelta para que no quede boca abajo. */
function NombreTactica({ rotulo: { en, mitad, texto }, letra, marcada }: { rotulo: Rotulo; letra: number; marcada: boolean }) {
  const id = useId()
  const abajo = Math.cos(en) < 0
  const r = RADIO.borde + (abajo ? 0.3 + letra * 0.74 : 0.34)
  // Un poco más de lo que mide, para que no se coma la última letra.
  const [a, b] = [punto(en - (abajo ? -1.3 : 1.3) * mitad, r), punto(en + (abajo ? -1.3 : 1.3) * mitad, r)]
  return (
    <>
      <path id={id} d={`M${a.x} ${a.z}A${r} ${r} 0 0 ${abajo ? 0 : 1} ${b.x} ${b.z}`} fill="none" />
      <text fontSize={letra} textAnchor="middle" className={marcada ? 'fill-texto font-medium' : 'fill-texto-suave'}>
        <textPath href={`#${id}`} startOffset="50%">
          {texto}
        </textPath>
      </text>
    </>
  )
}
