import { Link } from 'react-router'

import { ENLACE } from '@/componentes/clases'
import { Hallazgo } from '@/componentes/Hallazgo'
import { Lamina } from '@/componentes/Lamina'
import { Plegable } from '@/componentes/Plegable'
import { decimal, NOMBRE_PAPEL, PRUEBA_ANOMALIAS, type ConReglas, type Evaluacion, type MetodoEnlaces } from '@/dominio/evaluacion'
import { cn } from '@/lib/utils'

import { Cuadros, Datos, Falta, Intervalos, Pesas } from './piezas'

const METODO: Record<MetodoEnlaces, string> = {
  knn_entidades: 'Actores parecidos',
  combinado: 'Todo combinado',
  knn_tecnicas: 'Técnicas que van juntas',
  popularidad: 'Las más usadas',
  fastrp: 'Vectores del grafo',
}

const ACOMPANADAS: Record<ConReglas, string> = {
  nada: 'Las reglas solas',
  volumen: 'Con el recuento de eventos',
  anomalias: 'Con el detector',
}

export function Modelos({ evaluacion: e }: { evaluacion: Evaluacion }) {
  const { anomalias, informes, enlaces, coste, gasto } = e.modelos
  const con = (nivel: 'medium' | 'high', que: ConReglas) => coste.opciones.find((o) => o.nivel === nivel && o.con === que)!
  const [solas, acompanadas] = [con('medium', 'nada'), con('medium', 'anomalias')]
  const [altas, altasCon] = [con('high', 'nada'), con('high', 'anomalias')]
  const de = (clave: string) => anomalias.resultados.find((r) => r.clave === clave)!
  const [detector, control, recortado] = [de('C'), de('E'), de('F')]
  return (
    <>
      <Hallazgo titulo="Dos modelos mejoran lo que había. El tercero da más trabajo y no encuentra más">
        Cada modelo se compara con la forma más sencilla de hacer lo mismo. Si no la supera, no aporta.
      </Hallazgo>

      <Lamina
        titulo="Leer informes"
        detalle={
          <>
            Encuentra qué técnicas describe un informe de amenazas. La comparación es buscar las palabras de un diccionario. Los informes leídos están en{' '}
            <Link to="/informes" className={ENLACE}>
              Informes
            </Link>
            .
          </>
        }
      >
        <Pesas
          titulo="Acierto al encontrar técnicas en informes (F1)"
          claves={['Diccionario', 'Zenit']}
          filas={[
            { nombre: 'Frase a frase', valores: [informes.diccionario.frase, informes.zenit.frase] },
            { nombre: 'En el informe entero', valores: [informes.diccionario.informe, informes.zenit.informe] },
          ]}
        />
      </Lamina>

      <Lamina titulo="Adelantar la siguiente técnica" detalle="Dadas unas técnicas ya vistas, ordena las que faltan por ver. Un 1 es acertar siempre a la primera. Gana mirar qué hacen los actores más parecidos; los modelos más complejos no lo mejoran.">
        <Intervalos
          titulo="Acierto al proponer la siguiente técnica (MRR)"
          escala={[0.5, 0.75]}
          marcas={[0.5, 0.6, 0.7]}
          filas={[...enlaces].sort((a, b) => b.mrr - a.mrr).map((m) => ({ nombre: METODO[m.metodo], medida: { valor: m.mrr, ic: null }, elegida: m.metodo === 'knn_entidades' }))}
        />
      </Lamina>

      <Lamina
        id="titulo-ml1"
        titulo="Detectar actividad rara"
        detalle={`Aprende cómo es una ventana normal de ${anomalias.minutos} minutos y avisa de las que se salen. Llega a ${decimal(detector.aucRoc, 3)}, pero contar los eventos ya da ${decimal(control.aucRoc, 3)}: casi todo lo que ve es que hay más actividad.`}
      >
        <Intervalos
          titulo="Acierto del detector de anomalías (AUC-ROC)"
          escala={[0.5, 1]}
          marcas={[0.5, 0.75, 1]}
          comoTexto={(v) => decimal(v, 3)}
          comoMarca={(v) => decimal(v)}
          filas={[
            { nombre: 'El detector', medida: { valor: detector.aucRoc, ic: null }, elegida: true },
            { nombre: 'Solo contar eventos', medida: { valor: control.aucRoc, ic: null } },
            { nombre: 'Sin mirar el volumen', medida: { valor: recortado.aucRoc, ic: null } },
          ]}
        />
        <p className="mt-3 max-w-[72ch] text-texto-suave">
          Son solo {detector.muestras} ventanas, {detector.positivos} con ataque: cambiar una mueve la cifra. Y «con ataque» quiere decir que saltó una regla, así que mide si coincide con las reglas y no qué ve que ellas no vean.
        </p>
        <Plegable titulo="Las siete pruebas" className="mt-3">
          <TablaAnomalias resultados={anomalias.resultados} />
        </Plegable>
      </Lamina>

      <Lamina
        titulo="Lo que añade a las reglas"
        detalle={`En el laboratorio, las reglas solas avisan en las ${coste.ventanas.prueba} ventanas con ataque y en ${solas.referencia} de las ${coste.ventanas.referencia} normales. Con el detector son las mismas ${acompanadas.prueba}, y ${acompanadas.referencia} normales.`}
      >
        <ul className="grid gap-4">
          {(['nada', 'volumen', 'anomalias'] as const).map((que) => {
            const o = con('medium', que)
            return (
              <li key={que} className="grid gap-x-6 gap-y-1.5 md:grid-cols-[13rem_minmax(0,1fr)]">
                <p>
                  {ACOMPANADAS[que]}
                  <span className="cifra block text-sm text-texto-suave">
                    {o.referencia} de {coste.ventanas.referencia} avisos de más
                  </span>
                </p>
                <Cuadros
                  grupos={[
                    { cuantos: o.referencia, clase: 'bg-acento' },
                    { cuantos: coste.ventanas.referencia - o.referencia, clase: 'bg-calor-1' },
                  ]}
                />
              </li>
            )
          })}
        </ul>
        <p className="mt-4 max-w-[72ch] text-texto-suave">
          Solo gana algo si se quitan las reglas de nivel medio: ve {altasCon.dia2 - altas.dia2} ventanas más del segundo día de APT29, y marca {altasCon.referencia - altas.referencia} normales de más. Por eso sigue como prueba y no da alertas.
        </p>
      </Lamina>

      <Lamina titulo="Lo que cuestan" detalle="Medido en el equipo de desarrollo, con los datos ya preparados.">
        <Datos>
          <li>
            Leer un informe de {gasto.frases} frases: <strong>{decimal(gasto.informe / 1000)} s</strong> y <strong>{decimal(gasto.memoriaMib / 1024, 1)} GB</strong> de memoria de la tarjeta gráfica. Entrenar cada red llevó unos {Math.round(gasto.entrenar / 60)} minutos.
          </li>
          <li>
            Entrenar el detector de actividad rara: <strong>{decimal(gasto.anomalias / 1000, 1)} s</strong>.
          </li>
          <li>
            Preparar los actores parecidos para adelantar técnicas: <strong>{decimal(gasto.enlaces, 1)} ms</strong>.
          </li>
        </Datos>
      </Lamina>

      <Falta>Si el detector ve algún ataque que las reglas no ven. Para saberlo, una persona tendría que decir qué ventanas tienen ataque, sin mirar las reglas.</Falta>
    </>
  )
}

function TablaAnomalias({ resultados }: { resultados: Evaluacion['modelos']['anomalias']['resultados'] }) {
  const numero = 'cifra py-1.5 pl-5 text-right whitespace-nowrap'
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[40rem] text-sm">
        <caption className="sr-only">Resultados del detector de anomalías en cada prueba</caption>
        <thead className="border-b border-borde text-texto-suave">
          <tr>
            <th scope="col" className="py-1.5 text-left font-medium">Qué mira</th>
            <th scope="col" className="py-1.5 pl-5 text-left font-medium">Papel</th>
            <th scope="col" className={cn(numero, 'font-medium')}>AUC-ROC</th>
            <th scope="col" className={cn(numero, 'font-medium')}>AUC-PR</th>
            <th scope="col" className={cn(numero, 'font-medium')}>Variables</th>
            <th scope="col" className={cn(numero, 'font-medium')}>Ventanas</th>
          </tr>
        </thead>
        <tbody>
          {resultados.map((r) => (
            <tr key={r.clave}>
              <th scope="row" className="py-1.5 text-left font-normal">{PRUEBA_ANOMALIAS[r.clave]?.texto ?? r.clave}</th>
              <td className="py-1.5 pl-5 text-texto-suave">{NOMBRE_PAPEL[PRUEBA_ANOMALIAS[r.clave]?.papel ?? 'control']}</td>
              <td className={cn(numero, 'font-semibold')}>{decimal(r.aucRoc, 3)}</td>
              <td className={numero}>{decimal(r.aucPr, 3)}</td>
              <td className={numero}>{r.variables}</td>
              <td className={numero}>{r.entrenamiento}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
