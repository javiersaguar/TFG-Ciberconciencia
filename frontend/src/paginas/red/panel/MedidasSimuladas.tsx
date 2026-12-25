/**
 * Las medidas de la simulación, de más a menos urgente, y quién las aplica.
 *
 * «Aplicar» solo cambia la simulación, y siempre hace falta un clic. Los niveles de autonomía son una propuesta en
 * estudio: funcionan los dos en los que decide una persona; los demás se explican, no se ofrecen.
 */
import { ShieldCheck, TriangleAlert } from 'lucide-react'
import { useState } from 'react'

import { Boton } from '@/componentes/Boton'
import { Plegable } from '@/componentes/Plegable'
import { Segmentos } from '@/componentes/Segmentos'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/componentes/ui/dialog'
import { cn } from '@/lib/utils'
import { urgencia, type Recomendacion } from '@/paginas/conciencia/asistente/reglas'
import type { AccionAplicada, Organizacion } from '@/paginas/conciencia/modelo'

import { relojEscenario } from '../simulada'
import { Bloque } from './piezas'

const NIVELES = [
  { valor: 'recomienda', texto: 'Recomienda', detalle: 'Decides y aplicas cada medida con un clic.' },
  { valor: 'aprobacion', texto: 'Pide aprobación', detalle: 'Antes de cada medida enseña su efecto, su coste y en qué se basa, y espera tu confirmación.' },
] as const
type Nivel = (typeof NIVELES)[number]['valor']

const EN_ESTUDIO = [
  ['Autónomo en lo reversible', 'En estudio.'],
  ['Autónomo con política', 'En estudio.'],
  ['Autónomo pleno', 'Descartado por diseño: es incompatible con la supervisión humana.'],
] as const

const EFECTO: Record<Recomendacion['efecto']['tipo'], string> = {
  aislar: 'El equipo deja de poder usarse como origen o destino del ataque.',
  proteger: 'El equipo queda protegido frente a los pasos posteriores.',
  'bloquear-cuenta': 'La cuenta deja de servir al atacante en los pasos posteriores.',
  'bloquear-canal': 'El canal (correo, mando y control o salida de datos) queda cortado.',
  informativa: 'No cambia el curso del ataque: queda registrada como hecha.',
}

const TINTA: Record<ReturnType<typeof urgencia>, string> = { Inmediata: 'text-peligro', Alta: 'text-aviso', Media: 'text-texto-suave' }
/** Las que se enseñan antes de plegar el resto. */
const PRIMERAS = 4

interface Props {
  org: Organizacion
  empezado: boolean
  recomendaciones: readonly Recomendacion[]
  aplicadas: readonly AccionAplicada[]
  alAplicar: (r: Recomendacion) => void
}

export function MedidasSimuladas({ org, empezado, recomendaciones, aplicadas, alAplicar }: Props) {
  const [nivel, setNivel] = useState<Nivel>('recomienda')
  const [pendiente, setPendiente] = useState<Recomendacion>()
  const pedir = (r: Recomendacion) => (nivel === 'aprobacion' ? setPendiente(r) : alAplicar(r))
  const lista = (suyas: readonly Recomendacion[]) => (
    <ol className="grid gap-5">
      {suyas.map((r) => (
        <Medida key={r.clave} r={r} alPedir={() => pedir(r)} />
      ))}
    </ol>
  )
  return (
    <>
      <section aria-label="Quién aplica las medidas">
        <Segmentos etiqueta="Nivel de autonomía" opciones={NIVELES} valor={nivel} alElegir={setNivel} className="w-full" />
        <p className="mt-2 text-sm text-pretty text-texto-suave">{NIVELES.find((n) => n.valor === nivel)!.detalle}</p>
        <Plegable titulo="Niveles que no se ofrecen" className="mt-1 text-sm">
          <dl className="grid gap-1.5">
            {EN_ESTUDIO.map(([nombre, porque]) => (
              <div key={nombre}>
                <dt className="font-medium">{nombre}</dt>
                <dd className="text-texto-suave">{porque}</dd>
              </div>
            ))}
          </dl>
        </Plegable>
      </section>
      <Bloque titulo="Qué hacer ahora">
        {recomendaciones.length === 0 ? (
          <p className="text-texto-suave">{empezado ? 'Nada pendiente con lo que se sabe ahora.' : 'Nada todavía: el ataque no ha empezado.'}</p>
        ) : (
          <div role="group" aria-label="Medidas recomendadas">
            {lista(recomendaciones.slice(0, PRIMERAS))}
            {recomendaciones.length > PRIMERAS && (
              <Plegable titulo={`Otras ${recomendaciones.length - PRIMERAS}, menos urgentes`} className="mt-5">
                {lista(recomendaciones.slice(PRIMERAS))}
              </Plegable>
            )}
          </div>
        )}
      </Bloque>
      {aplicadas.length > 0 && (
        <Bloque titulo="Aplicadas">
          <ol className="grid gap-1.5" aria-label="Medidas aplicadas">
            {aplicadas.map((a) => (
              <li key={a.clave} className="entrada-pieza flex items-start gap-3">
                <ShieldCheck className="mt-[0.2rem] size-[1.125rem] shrink-0 text-ok" aria-hidden />
                <span>
                  {a.titulo} <span className="cifra text-sm text-texto-suave">{relojEscenario(org, a.t)}</span>
                </span>
              </li>
            ))}
          </ol>
        </Bloque>
      )}
      <p className="mt-6 text-sm text-pretty text-texto-suave">Aplicar una medida solo cambia la simulación: no se ejecuta nada fuera del navegador.</p>
      <Dialog open={pendiente !== undefined} onOpenChange={(abierto) => !abierto && setPendiente(undefined)}>
        {pendiente && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>¿Aplicar en la simulación?</DialogTitle>
              <DialogDescription>{pendiente.titulo}. Se deshace con «Reiniciar».</DialogDescription>
            </DialogHeader>
            <dl className="grid gap-3">
              <Dato nombre="Efecto">{EFECTO[pendiente.efecto.tipo]}</Dato>
              {pendiente.impactoNegocio && <Dato nombre="Coste">{pendiente.impactoNegocio}</Dato>}
              <Dato nombre="En qué se basa">
                <ul className="grid gap-1">
                  {pendiente.porque.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </Dato>
              <Dato nombre="Regla">
                {pendiente.fase}, táctica {pendiente.d3fend} de MITRE D3FEND, prioridad {pendiente.prioridad} de 100
              </Dato>
            </dl>
            <DialogFooter>
              <Boton onClick={() => setPendiente(undefined)}>Cancelar</Boton>
              <Boton
                tono="principal"
                onClick={() => {
                  alAplicar(pendiente)
                  setPendiente(undefined)
                }}
              >
                Aplicar
              </Boton>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </>
  )
}

function Medida({ r, alPedir }: { r: Recomendacion; alPedir: () => void }) {
  const prisa = urgencia(r.prioridad)
  return (
    <li>
      <p className="text-sm text-texto-suave">
        <span className={cn('font-semibold', TINTA[prisa])}>Urgencia {prisa.toLowerCase()}</span>, {r.fase.toLowerCase()}
      </p>
      <h3 className="mt-0.5">{r.titulo}</h3>
      {r.impactoNegocio && (
        <p className="mt-1 flex items-start gap-1.5 text-sm text-aviso">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {r.impactoNegocio}
        </p>
      )}
      <div className="mt-1.5 flex items-start justify-between gap-3">
        <Plegable titulo="Por qué" className="min-w-0 text-sm">
          <p>{r.detalle}</p>
          <ul className="mt-2 grid gap-1 text-texto-suave">
            {r.porque.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          <p className="mt-2 text-texto-suave">Táctica {r.d3fend} de MITRE D3FEND.</p>
        </Plegable>
        <Boton tamano="menor" onClick={alPedir}>
          {r.efecto.tipo === 'informativa' ? 'Hecha' : 'Aplicar'}
          <span className="sr-only">: {r.titulo}</span>
        </Boton>
      </div>
    </li>
  )
}

function Dato({ nombre, children }: { nombre: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-texto-suave">{nombre}</dt>
      <dd>{children}</dd>
    </div>
  )
}
