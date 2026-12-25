/**
 * Lo que tarda en verse cada alerta y la cola que se forma delante de los detectores, sobre la misma línea de tiempo: las
 * esperas largas coinciden con las colas. Las dos escalas van en gráficos separados porque miden cosas distintas.
 */
import { useId, useState } from 'react'

import { Deslizador, SALIENTE } from '@/componentes/Deslizador'
import { Lamina } from '@/componentes/Lamina'
import { Segmentos } from '@/componentes/Segmentos'
import { useAncho } from '@/componentes/useAncho'
import { decimal, type Reproduccion } from '@/dominio/evaluacion'
import { hora, horaCorta, miles } from '@/dominio/texto'

import { lecturaEn, marcasDeHora, puntaDe } from './espera'

/** Sitio para las cifras del eje. */
const EJE = 52
const ESPERA = { alto: 150, tope: 25, marcas: [0, 10, 20] }
const COLA = { alto: 96, tope: 20_000, marcas: [0, 10_000, 20_000] }
/** Entre los dos gráficos, con sitio para el nombre del segundo. */
const HUECO = 44
const NOMBRE = 24

export function Espera({ dias }: { dias: readonly Reproduccion[] }) {
  const [dia, setDia] = useState('2')
  const r = dias.find((d) => String(d.dia) === dia)!
  return (
    <Lamina
      titulo="Lo que tarda en verse cada alerta"
      detalle="Cada punto es una alerta. Debajo, los eventos que esperaban a los detectores en ese momento: cuando se juntan muchos, se tarda más."
      accion={<Segmentos etiqueta="Día del ejercicio" opciones={[{ valor: '1', texto: 'Día 1' }, { valor: '2', texto: 'Día 2' }]} valor={dia} alElegir={setDia} />}
    >
      <Grafico key={dia} reproduccion={r} />
    </Lamina>
  )
}

function Grafico({ reproduccion: r }: { reproduccion: Reproduccion }) {
  const punta = puntaDe(r)
  const [elegido, setElegido] = useState(punta)
  const [caja, medido] = useAncho<HTMLDivElement>()
  const recorte = useId()
  const ancho = Math.max(120, (medido || 640) - EJE)
  const final = r.cola.at(-1)![0]
  const x = (s: number) => (s / final) * ancho
  const yEspera = (s: number) => NOMBRE + ESPERA.alto * (1 - Math.min(s, ESPERA.tope) / ESPERA.tope)
  const base = NOMBRE + ESPERA.alto + HUECO + COLA.alto
  const yCola = (n: number) => base - COLA.alto * (Math.min(n, COLA.tope) / COLA.tope)
  const linea = r.cola.map(([s, n]) => `${x(s).toFixed(1)} ${yCola(n).toFixed(1)}`).join('L')

  const l = lecturaEn(r, elegido)
  const enCola = l.enCola === 1 ? '1 evento en cola' : `${miles(l.enCola)} eventos en cola`
  const alertas = l.espera === undefined ? 'Sin alertas en ese momento.' : `${l.alertas === 1 ? 'La alerta' : 'La alerta más lenta'} de ese momento tardó ${decimal(l.espera, 1)} s.`

  return (
    <>
      <p aria-hidden className="cifra flex flex-wrap items-baseline gap-x-3">
        <span className="text-2xl font-semibold">{hora(l.momento)}</span>
        <span className="text-texto-suave">
          {enCola}. {alertas}
        </span>
      </p>
      <div ref={caja} className="relative mt-3 rounded-lg has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-acento">
        <svg width={ancho + EJE} height={base + 26} className="block max-w-full overflow-visible" aria-hidden>
          <clipPath id={recorte}>
            <rect y={-8} width={ancho + 8} height={base + 8} className="barra-ancha" />
          </clipPath>
          <text y={12} className="fill-texto text-sm font-medium">
            Espera, en segundos
          </text>
          <text y={base - COLA.alto - 14} className="fill-texto text-sm font-medium">
            Eventos en cola
          </text>
          {[...ESPERA.marcas.map((v) => ({ y: yEspera(v), texto: String(v) })), ...COLA.marcas.map((v) => ({ y: yCola(v), texto: miles(v) }))].map((m) => (
            <g key={m.y} transform={`translate(0 ${m.y})`}>
              <line x1={EJE} x2={EJE + ancho} className="stroke-borde" />
              <text x={EJE - 8} dy="0.32em" textAnchor="end" className="cifra fill-texto-suave text-xs">
                {m.texto}
              </text>
            </g>
          ))}
          <g transform={`translate(${EJE} 0)`}>
            <g clipPath={`url(#${recorte})`}>
              {r.esperas.map(([s, espera], i) => (
                <circle key={i} cx={x(s)} cy={yEspera(espera)} r={3} className="fill-acento/45" />
              ))}
              <path d={`M0 ${base}L${linea}L${ancho} ${base}Z`} className="fill-calor-3" />
              <path d={`M${linea}`} className="fill-none stroke-acento stroke-[1.5]" />
            </g>
            {marcasDeHora(r.desde, final, ancho < 420 ? 10 : 5).map((m) => (
              <text key={m.segundo} x={x(m.segundo)} y={base + 18} textAnchor="middle" className="cifra fill-texto-suave text-xs">
                {horaCorta(m.momento)}
              </text>
            ))}
            <g style={{ transform: `translateX(${x(r.cola[elegido][0])}px)` }}>
              <line y1={NOMBRE - 4} y2={base} className="stroke-texto stroke-[1.5]" />
              <circle cy={yCola(l.enCola)} r={5} className="fill-texto stroke-superficie stroke-2" />
            </g>
          </g>
        </svg>
        <Deslizador
          etiqueta="Momento de la captura"
          texto={`${hora(l.momento)}: ${enCola}. ${alertas}`}
          valor={elegido}
          maximo={r.cola.length - 1}
          alMover={setElegido}
          alSalir={() => setElegido(punta)}
          style={{ left: EJE - SALIENTE, width: ancho + SALIENTE * 2, height: base }}
        />
      </div>
    </>
  )
}
