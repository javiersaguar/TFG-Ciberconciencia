/**
 * Qué se cuenta en cada hito. Cada uno trae un título, un detalle y a veces una detección; aquí se convierten en las
 * tres preguntas que se hace quien mira: qué pasa, cómo lo sabemos y por qué importa.
 *
 * La pantalla la ve un tribunal, a distancia y sin tocarla: las frases explican la jerga, las cifras que ya van en su
 * sitio no se repiten en el texto y nada de lo que aún no ha llegado aparece. Lógica pura, sin React.
 */
import type { Hito, Sesion } from '@/api/demo'

export type Escena = 'red' | 'rutas' | 'decision' | 'laboratorio' | 'pistas'

export interface Prueba {
  evidencias?: number
  confianza?: number
  etapas: string[]
  /** Lo que ha respaldado el motor de reglas, si la detección trae ruta. */
  ruta?: string
}

export interface Factor {
  clave: string
  nombre: string
  origen: string
  aporta: number
}

export interface Puesto {
  clave: string
  titulo: string
  equipos: string
  prioridad: number
  descartada: boolean
  /** Puesto que tenía solo por su prioridad, antes de que la revisión descartase nada. */
  antes: number
}

export interface Relato {
  rotulo: string
  titulo: string
  frase: string
  aviso?: string
  prueba?: Prueba
  prioridad?: { total: number; factores: Factor[] }
  /** Las etapas como protagonistas (casos de investigación). */
  etapas?: string[]
  /** Las detecciones por orden de atención, con las descartadas al final. */
  orden?: Puesto[]
  /** Este hito es el que descarta una detección: el orden cambia a la vista. */
  reordena?: boolean
}

/** El área de negocio de un equipo, si se conoce. */
export type AreaDe = (equipo: string) => string | undefined

const FACTORES: Record<string, string> = {
  confidence: 'Confianza',
  tactic_progress: 'Avance táctico',
  asset_criticality: 'Criticidad del activo',
  path_proximity: 'Proximidad al objetivo',
  exploitability: 'Explotabilidad',
  anomaly: 'Anomalías',
  cti_match: 'Inteligencia de amenazas',
}

const ORIGENES: Record<string, string> = { observado: 'Observado', derivado: 'Derivado', sintetico: 'Sintético' }

/** Las etapas llegan como identificadores del detector (`acceso_lsass`), sin tildes. */
const ETAPAS: Record<string, string> = {
  conexion_lateral: 'conexión lateral',
  ejecucion_remota: 'ejecución remota',
  ejecucion_herramienta: 'ejecución de una herramienta',
  acceso_lsass: 'acceso a LSASS',
  volcado_a_disco: 'volcado a disco',
  servicio: 'creación de un servicio',
  credenciales: 'uso de credenciales',
}

export const nombreFactor = (clave: string) => FACTORES[clave] ?? clave
export const nombreOrigen = (clave: string) => ORIGENES[clave] ?? clave

export function nombreEtapa(etapa: string): string {
  const clave = etapa.trim().replace(/\s+/g, '_')
  return ETAPAS[clave] ?? clave.replaceAll('_', ' ')
}

export const mayuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1)

/** «a, b y c» (o «e» delante de i: «escalada e intrusión»). */
export function enumerar(partes: readonly string[]): string {
  if (partes.length < 2) return partes.join('')
  const ultima = partes[partes.length - 1]
  return `${partes.slice(0, -1).join(', ')} ${/^h?i(?![aeo])/i.test(ultima) ? 'e' : 'y'} ${ultima}`
}

export const esPatron = (tag: string) => /^P[123]$/.test(tag)

/** Los equipos de un hito: «A → B» es un salto; «A · B», dos equipos a la vez. */
export function equipos(hosts: string): string[] {
  return hosts.split(/ → | · /).map((x) => x.trim()).filter(Boolean)
}

const esSalto = (hosts: string) => hosts.includes(' → ')

/** El catálogo compone las frases con la cifra dentro y no concuerda el singular. */
function concordar(texto: string): string {
  return texto.replace(/\b1 campañas\b/, '1 campaña').replace(/\bde 1 pasos respaldados\b/, 'de 1 paso respaldado')
}

/** Las campañas históricas no traen hallazgo: solo «Confianza 70/100 · etapa → etapa» en el detalle. */
function leerResumen(detalle: string): Prueba | undefined {
  const m = /^Confianza (\d+)\/100 · (.+)$/.exec(detalle)
  return m ? { confianza: Number(m[1]), etapas: m[2].split('→').map(nombreEtapa) } : undefined
}

function leerPrueba(h: Hito): Prueba | undefined {
  const f = h.finding
  if (!f) return leerResumen(h.detail)
  const ruta = f.routes?.[0]
  return {
    evidencias: f.evidence_count,
    confianza: f.confidence,
    etapas: f.stages.map(nombreEtapa),
    ruta: ruta && `Ruta calculada por Datalog: ${ruta.confirmed} de ${ruta.total} pasos respaldados.`,
  }
}

function leerFactores(h: Hito): Factor[] {
  return (h.finding?.factors ?? [])
    .map((f) => ({ clave: f.name, nombre: nombreFactor(f.name), origen: f.origin, aporta: f.contribution }))
    .sort((a, b) => b.aporta - a.aporta)
}

/** Qué ha visto cada patrón, dicho sin jerga. Son señales, no pruebas: ninguna frase da por hecho el robo. */
function frasePatron(h: Hito, prueba: Prueba, areaDe: AreaDe): string {
  const [a, b] = equipos(h.hosts)
  const conArea = (equipo: string) => {
    const area = areaDe(equipo)
    return area ? `${equipo}, un equipo de ${area}` : equipo
  }
  if (h.tag === 'P2' && esSalto(h.hosts)) {
    const [deA, deB] = [areaDe(a), areaDe(b)]
    const salto = deA && deB && deA !== deB ? `un salto de ${deA} a ${deB}` : 'un salto entre equipos'
    const ordenes = prueba.etapas.includes(ETAPAS.ejecucion_remota)
    return `Señales de ${salto}: desde ${a} ${ordenes ? `se ejecutan órdenes en ${b}` : `se abre una conexión con ${b}`}.`
  }
  if (h.tag === 'P3') return `Señales de que alguien consigue permisos de administrador en ${conArea(a)}.`
  return `Señales compatibles con el robo de contraseñas en ${conArea(a)}.`
}

/** ¿Ha llegado ya la revisión que descarta esta detección? Antes de ella solo se dice que está pendiente. */
function revisada(pasos: readonly Hito[], indice: number): boolean {
  return pasos.slice(indice + 1).some((h) => h.tag === 'Revisión' && h.hosts === pasos[indice].hosts)
}

const excluida = (h: Hito) => h.finding?.exclude_from_automatic_response ?? false

export function clasificar(pasos: readonly Hito[]): Puesto[] {
  const porPrioridad = pasos
    .flatMap((h, i) =>
      h.finding
        ? [{ clave: h.finding.id, titulo: h.title, equipos: h.hosts, prioridad: h.finding.score_before_review, descartada: excluida(h) && revisada(pasos, i) }]
        : [],
    )
    .sort((a, b) => b.prioridad - a.prioridad)
    .map((p, antes) => ({ ...p, antes }))
  return porPrioridad.sort((a, b) => Number(a.descartada) - Number(b.descartada) || a.antes - b.antes)
}

export function escenaDe(s: Sesion): Escena {
  if (!s.caseId) return 'pistas'
  if (s.steps.some((h) => h.options)) return 'decision'
  if (s.steps.some((h) => h.tag.startsWith('Ruta'))) return 'rutas'
  return /^[CHRF]/.test(s.caseId) ? 'red' : 'laboratorio'
}

/** De dónde sale lo que se ve, siempre junto al título: resultado calculado antes o ficción sin telemetría. */
export function procedencia(s: Sesion): string {
  const partes = s.source.split(' · ')
  const clase = /fict|ficción/i.test(s.source) ? 'Ejercicio ilustrativo' : 'Análisis precalculado'
  return partes.length > 1 ? `${partes[0]} · ${clase}` : clase
}

function portada(s: Sesion): Relato {
  const rotulo = 'Antes de empezar'
  if (!s.caseId) return { rotulo, titulo: 'Un caso a ciegas', frase: 'Las conclusiones se revelarán al terminar.' }
  if (/^[BV]/.test(s.caseId)) {
    return { rotulo, titulo: 'Un equipo de laboratorio', frase: 'Captura independiente. No se asigna a ningún equipo de DMEVALS.' }
  }
  const ataque = /^[CH]/.test(s.caseId)
  return { rotulo, titulo: ataque ? 'La red antes del ataque' : 'La red de la organización', frase: 'Los equipos, por zonas, y por dónde se comunican.' }
}

/** El relato del hito `indice`, sabiendo lo que ha llegado hasta ahora (una revisión puede cambiar lo anterior). */
export function relatar(s: Sesion, indice = s.steps.length - 1, areaDe: AreaDe = () => undefined): Relato {
  const h = s.steps[indice]
  if (!h) return portada(s)

  const prueba = leerPrueba(h)
  if (esPatron(h.tag) && h.hosts && prueba) {
    const pendiente = !revisada(s.steps, indice) && s.steps.length < s.total
    return {
      rotulo: `Detección ${h.tag}`,
      titulo: h.title,
      frase: frasePatron(h, prueba, areaDe),
      aviso: !excluida(h)
        ? undefined
        : pendiente
          ? 'Pendiente de revisión: todavía no cuenta en el mapa.'
          : 'Falso positivo revisado: queda fuera del mapa y de la respuesta automática.',
      prueba,
      prioridad: h.finding && { total: h.finding.score_before_review, factores: leerFactores(h) },
    }
  }

  const base = { rotulo: h.tag, titulo: h.title, frase: concordar(h.detail) }
  if (/^¿.+\?$/.test(h.detail)) return { rotulo: h.title, titulo: h.detail, frase: '' }
  if (h.tag === 'Etapas') {
    return { ...base, frase: 'Las evidencias de la detección se reparten en estas etapas.', etapas: h.detail.split('→').map(nombreEtapa) }
  }
  if (h.tag.startsWith('Ruta')) return { ...base, rotulo: 'Ruta calculada' }
  if (esPatron(h.tag)) return { ...base, rotulo: 'Evidencia' }
  if (h.tag === 'Debate' && !h.hosts) return { ...base, rotulo: 'Decisión', frase: leerDecision(s)?.analisis || h.detail }
  if (h.tag === 'Revisión' || h.tag === 'Prioridad') {
    const orden = clasificar(s.steps.slice(0, indice + 1))
    if (orden.length > 1) return { ...base, orden, reordena: h.tag === 'Revisión' }
  }
  return base
}

// --- Casos que no transcurren en el mapa ------------------------------------------------------------------------

export interface Cifra {
  clave: string
  valor: number
  nombre: string
}

export interface Laboratorio {
  equipo: string
  /** De lo mucho que se registra a lo poco que acaba importando. */
  embudo: Cifra[]
  resultado?: string
}

/** Las cifras de una captura suelta, leídas de los hitos que ya han llegado. */
export function leerLaboratorio(s: Sesion): Laboratorio {
  const texto = s.steps.map((h) => h.detail).join(' ')
  const cifra = (clave: string, patron: RegExp, uno: string, varios: string): Cifra[] => {
    const m = patron.exec(texto)
    return m ? [{ clave, valor: Number(m[1]), nombre: Number(m[1]) === 1 ? uno : varios }] : []
  }
  const confianza = /Confianza histórica (\d+)\/100/.exec(texto)
  const falso = s.steps.some((h) => h.detail.startsWith('Falso positivo'))
  return {
    equipo: s.steps.find((h) => h.hosts)?.hosts ?? '',
    embudo: [
      ...cifra('eventos', /(\d+) eventos/, 'evento normalizado', 'eventos normalizados'),
      ...cifra('alertas', /(\d+) alertas/, 'alerta', 'alertas'),
      ...cifra('evidencias', /(\d+) evidencias/, 'evidencia de P1', 'evidencias de P1'),
      ...cifra('campanas', /(\d+) campañas?/, 'campaña', 'campañas'),
    ],
    resultado: falso ? 'Falso positivo' : confianza ? `Confianza ${confianza[1]} sobre 100` : undefined,
  }
}

export interface RutaActivo {
  activo: string
  respaldados: number
  total: number
  tipo: string
}

const TIPO_RUTA: Record<string, string> = {
  'evidencia / corta': 'La más corta y la que reúne más evidencia',
  evidencia: 'La que reúne más evidencia',
  corta: 'La más corta',
}

export function leerRutas(s: Sesion): RutaActivo[] {
  return s.steps.flatMap((h) => {
    const m = /^(\d+) de (\d+) pasos/.exec(h.detail)
    const tipo = h.tag.split(' · ')[1] ?? ''
    return m && h.tag.startsWith('Ruta') ? [{ activo: h.title, respaldados: Number(m[1]), total: Number(m[2]), tipo: TIPO_RUTA[tipo] ?? tipo }] : []
  })
}

export interface Decision {
  opciones: string[]
  /** `null` hasta que se elige en el mando. */
  elegida: number | null
  analisis: string
}

/** El análisis llega como «opción elegida. Comentario»: de ahí sale cuál se eligió. */
export function leerDecision(s: Sesion): Decision | null {
  const i = s.steps.findIndex((h) => h.options)
  if (i < 0) return null
  const opciones = s.steps[i].options ?? []
  const respuesta = s.steps[i + 1]?.detail ?? ''
  const elegida = opciones.findIndex((o) => respuesta.startsWith(`${o}. `))
  return {
    opciones,
    elegida: elegida < 0 ? null : elegida,
    analisis: elegida < 0 ? '' : respuesta.slice(opciones[elegida].length + 2),
  }
}

export interface Pista {
  hora: string
  equipos: string[]
  salto: boolean
}

export function leerPistas(s: Sesion): Pista[] {
  return s.steps.map((h) => ({ hora: h.time, equipos: equipos(h.hosts), salto: esSalto(h.hosts) }))
}
