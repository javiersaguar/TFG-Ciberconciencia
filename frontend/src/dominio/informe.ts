/**
 * Informes en Markdown, para pegar en un ticket o dejar en el relevo de turno.
 *
 * Las órdenes y los nombres salen del registro y son ENTRADA HOSTIL: van siempre dentro de código, para que quien los
 * reciba no los vea como formato ni como enlaces.
 */
import type { Escenario } from './escenario'
import { nombreUsuario, sinEntidades, type Momento } from './historia'
import { NOMBRE_NIVEL, type Incidente, type Regla } from './incidente'
import type { Juicio, Razon } from './juicio'
import { nombreMedida } from './pasos'
import { tituloIncidente } from './patrones'
import type { Resultado } from './plan'
import { consecuencias } from './preguntas'
import type { Punto } from './razonador'
import { llamar, titular } from './situacion'
import { dia, enumerar, hora } from './texto'
import { NOMBRE_TRIAJE, type Triaje } from './triaje'

/** Un texto ajeno como código de una línea, aunque lleve acentos graves dentro. */
export function codigo(texto: string): string {
  const linea = texto.replace(/\s+/g, ' ').trim()
  const cerca = '`'.repeat(Math.max(0, ...[...linea.matchAll(/`+/g)].map((m) => m[0].length)) + 1)
  return cerca.length > 1 ? `${cerca} ${linea} ${cerca}` : `\`${linea}\``
}

/** Un texto con nombres ajenos dentro de una frase: sin nada que el lector de Markdown entienda como formato. */
export const plano = (texto: string) => texto.replace(/[\\`*_[\]<>#|~]/g, '\\$&')

const puntos = (razones: readonly Razon[]) => razones.map((r) => `- ${r.texto}${r.nota ? `. ${r.nota}` : ''}`)
const seccion = (titulo: string, lineas: readonly string[]) => (lineas.length ? ['', `## ${titulo}`, '', ...lineas] : [])

export interface DatosInforme {
  incidente: Incidente
  captura: string
  momentos: readonly Momento[]
  reglas: readonly Regla[]
  juicio: Juicio
  triaje?: Triaje
}

export function informeIncidente({ incidente: i, captura, momentos, reglas, juicio, triaje }: DatosInforme): string {
  return [
    `# ${tituloIncidente(i)}`,
    '',
    `- Captura: ${captura}`,
    `- Cuándo: ${dia(i.desde)}, de ${hora(i.desde)} a ${hora(i.hasta)} (UTC)`,
    `- Prioridad: ${Math.round(i.puntuacion * 100)} sobre 100`,
    `- Revisión: ${triaje ? NOMBRE_TRIAJE[triaje.estado] : 'sin revisar'}${triaje?.nota ? `. ${codigo(triaje.nota)}` : ''}`,
    ...(i.tecnicas.length ? [`- Técnicas de ATT&CK: ${i.tecnicas.join(', ')}`] : []),
    `- Identificador: ${i.id}`,
    ...seccion(
      'Qué pasó',
      momentos.flatMap((m) => {
        const { orden, usuario } = m.principal
        return [`- ${hora(m.desde)}, ${m.equipo}: ${plano(m.frase)}${usuario ? ` (${codigo(nombreUsuario(usuario))})` : ''}`, ...(orden ? [`  - ${codigo(sinEntidades(orden).slice(0, 300))}`] : [])]
      }),
    ),
    ...seccion('A favor de que sea un ataque', puntos(juicio.aFavor)),
    ...seccion('En contra', puntos(juicio.enContra)),
    ...seccion('No se sabe', puntos(juicio.noSeSabe)),
    ...seccion('Reglas que saltaron', reglas.map((r) => `- ${r.titulo} (nivel ${NOMBRE_NIVEL[r.nivel].toLowerCase()}), de ${r.autor}`)),
    '',
  ].join('\n')
}

export function informePlan(e: Escenario, punto: Punto, actual: Resultado, plan: Resultado, incidentes: readonly Incidente[]): string {
  const { titulo, detalle } = titular(e, punto, actual)
  return [
    `# Plan de contención: ${e.titulo}, ${hora(punto.momento)} (UTC)`,
    '',
    `${titulo}. ${detalle}`,
    ...seccion('Medidas', plan.medidas.length ? plan.medidas.map((m, n) => `${n + 1}. ${nombreMedida(e, m)}`) : ['Ninguna.']),
    ...seccion('Qué se corta', consecuencias(e, plan.impacto).map((x) => `- ${x}`)),
    ...seccion('Qué le queda al alcance', [plan.equipos.length ? `Todavía puede llegar a ${enumerar(plan.equipos.map((x) => llamar(e, x)))}.` : 'No se conoce ninguna forma de que llegue a más equipos.']),
    ...seccion('Incidentes en los que se apoya', incidentes.map((i) => `- ${tituloIncidente(i)}, ${hora(i.hasta)} (${i.id})`)),
    ...seccion('Límites', LIMITES.map((x) => `- ${x}`)),
    '',
  ].join('\n')
}

/** Lo que el cálculo no contempla. Se enseña en la pantalla y va en el informe. */
export const LIMITES: readonly string[] = [
  'Supone que las medidas se aplican enteras y a la vez.',
  'No contempla que vuelva a entrar desde fuera por otro equipo.',
  'Solo conoce las rutas que salen de los datos y del inventario: si falta una, no la verá.',
]
