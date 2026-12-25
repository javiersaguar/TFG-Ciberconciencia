/** De dónde sale la prioridad. La calcula la API; aquí solo se enseña cuánto suma cada factor y con qué prueba. */
import { Plegable } from '@/componentes/Plegable'
import { NOMBRE_FACTOR, type DetalleIncidente } from '@/dominio/incidente'
import { mayuscula, miles } from '@/dominio/texto'

export function Prioridad({ detalle: d, comparables }: { detalle: DetalleIncidente; comparables: number }) {
  const factores = d.factores.toSorted((a, b) => b.aporta - a.aporta)
  const mayor = Math.max(...factores.map((f) => f.peso))
  return (
    <>
      <p className="max-w-[65ch] text-texto-suave">
        Puesto <strong className="cifra font-semibold text-texto">{miles(d.puesto)}</strong> de los {miles(comparables)} incidentes con los mismos datos. Lo que más cuenta:{' '}
        {factores.slice(0, 2).map((f) => (NOMBRE_FACTOR[f.nombre] ?? f.nombre).toLowerCase()).join(' y ')}.
      </p>
      <ul className="mt-5 grid gap-5">
        {factores.map((f, n) => (
          <li key={f.nombre}>
            <div className="flex items-baseline justify-between gap-4">
              <span className="font-medium">{NOMBRE_FACTOR[f.nombre] ?? f.nombre}</span>
              <span className="cifra text-sm text-texto-suave">
                <strong className="text-base font-semibold text-texto">{Math.round(f.aporta * 100)}</strong> de {Math.round(f.peso * 100)}
              </span>
            </div>
            {/* El largo es lo que suma, a la misma escala en todos; la marca del final, lo máximo que podía sumar. */}
            <div className="relative my-1.5 h-1.5" aria-hidden>
              <span className="barra-ancha absolute inset-y-0 left-0 rounded-r-full bg-acento" style={{ width: `${(f.aporta / mayor) * 100}%`, '--i': n } as React.CSSProperties} />
              <span className="absolute -inset-y-0.5 w-px bg-borde-fuerte" style={{ left: `calc(${(f.peso / mayor) * 100}% - 1px)` }} />
            </div>
            <p className="text-sm break-words text-texto-suave">
              {mayuscula(f.evidencia)}.{f.origen === 'sintetico' && ' Es un dato asignado para el proyecto, no observado.'}
            </p>
          </li>
        ))}
      </ul>
      {d.sinDato.length > 0 && (
        <section className="mt-6">
          <h3>No cuentan, porque falta el dato</h3>
          <ul className="mt-1.5 grid gap-1 text-sm text-texto-suave">
            {d.sinDato.map((s) => (
              <li key={s.nombre}>
                <span className="font-medium text-texto">{NOMBRE_FACTOR[s.nombre] ?? s.nombre}.</span> {mayuscula(s.motivo)}.
              </li>
            ))}
          </ul>
        </section>
      )}
      <Plegable titulo="Todo en un párrafo" className="mt-5">
        <p className="max-w-[70ch] break-words text-texto-suave">{d.resumen}</p>
      </Plegable>
    </>
  )
}
