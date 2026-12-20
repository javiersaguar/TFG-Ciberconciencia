/**
 * Lo que se cuenta debajo del mapa, como el subtítulo de una película: qué pasa, cómo lo sabemos y por qué importa.
 * Un hito que no es una detección solo tiene la primera parte, y se lleva todo el ancho.
 */
import { CircleSlash } from 'lucide-react'
import type { CSSProperties } from 'react'

import { enumerar, mayuscula, nombreOrigen, type Factor, type Prueba, type Puesto, type Relato as DatosRelato } from './guion'

/** Cuatro decimales, los que da el motor: así la suma de los factores cuadra con la prioridad que se enseña. */
const decimal = (n: number) => n.toLocaleString('es-ES', { minimumFractionDigits: 4, maximumFractionDigits: 4 })

/** Cada factor pesa como mucho 0,2 (cinco, a partes iguales): es el largo de la barra entera. */
const PESO_MAXIMO = 0.2

function ComoLoSabemos({ prueba }: { prueba: Prueba }) {
  return (
    <section className="demo-prueba">
      <h3 className="demo-rotulo">Cómo lo sabemos</h3>
      <div className="demo-cifras">
        {prueba.evidencias !== undefined && (
          <p>
            <strong>{prueba.evidencias}</strong> {prueba.evidencias === 1 ? 'evidencia' : 'evidencias'}
          </p>
        )}
        {prueba.confianza !== undefined && (
          <p>
            <strong>{prueba.confianza}</strong> de confianza, sobre 100
          </p>
        )}
      </div>
      {prueba.etapas.length > 0 && <p>{mayuscula(enumerar(prueba.etapas))}.</p>}
      {prueba.ruta && <p>{prueba.ruta}</p>}
    </section>
  )
}

function PorQueImporta({ total, factores }: { total: number; factores: Factor[] }) {
  return (
    <section className="demo-prioridad">
      <h3 className="demo-rotulo">Por qué importa</h3>
      <div className="demo-cifras">
        <p>
          <strong>{decimal(total)}</strong> de prioridad, sobre 1
        </p>
        <small>Antes de la revisión</small>
      </div>
      <ul>
        {factores.map((f, i) => (
          <li key={f.clave} style={{ '--i': i, '--largo': Math.min(1, f.aporta / PESO_MAXIMO) } as CSSProperties}>
            <span>
              {f.nombre} <small>{nombreOrigen(f.origen)}</small>
            </span>
            <i aria-hidden />
            <b>{decimal(f.aporta)}</b>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Las detecciones por orden de atención. Al descartar una en la revisión, se ve cómo baja al final. */
function Orden({ puestos, reordena }: { puestos: Puesto[]; reordena: boolean }) {
  const maximo = Math.max(...puestos.map((p) => p.prioridad))
  return (
    <section className="demo-orden" data-reordena={reordena}>
      <h3 className="demo-rotulo">Qué se atiende primero</h3>
      <ol style={{ '--filas': puestos.length } as CSSProperties}>
        {puestos.map((p, i) => (
          <li key={p.clave} data-descartada={p.descartada} style={{ '--puesto': i, '--antes': p.antes, '--largo': p.prioridad / maximo } as CSSProperties}>
            <span>
              {p.titulo} <small>{p.equipos}</small>
            </span>
            <i aria-hidden />
            <b>{p.descartada ? 'Falso positivo' : decimal(p.prioridad)}</b>
          </li>
        ))}
      </ol>
    </section>
  )
}

export function Relato({ relato: r }: { relato: DatosRelato }) {
  return (
    <div className="demo-relato">
      <section className="demo-que">
        <p className="demo-rotulo">{r.rotulo}</p>
        <h2>{r.titulo}</h2>
        {r.frase && <p>{r.frase}</p>}
        {r.aviso && (
          <p className="demo-aviso">
            <CircleSlash aria-hidden />
            {r.aviso}
          </p>
        )}
      </section>
      {r.prueba && <ComoLoSabemos prueba={r.prueba} />}
      {r.prioridad && <PorQueImporta {...r.prioridad} />}
      {r.etapas && (
        <ul className="demo-etapas" aria-label="Etapas">
          {r.etapas.map((e, i) => (
            <li key={e} style={{ '--i': i } as CSSProperties}>
              {mayuscula(e)}
            </li>
          ))}
        </ul>
      )}
      {r.orden && <Orden puestos={r.orden} reordena={r.reordena ?? false} />}
    </div>
  )
}
