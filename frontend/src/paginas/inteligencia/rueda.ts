/**
 * El sitio de cada técnica de ATT&CK en la rueda. Es el mismo en 3D y en plano.
 *
 *   const rueda = disponer(catalogo, uso)
 *   rueda.sitio.get('T1003.001')   // { x, z, r, tactica }
 *
 * Una cuña por táctica, tan ancha como técnicas tiene, y dentro los asientos en filas, como en un parlamento. En cada
 * cuña las técnicas que usan más grupos se sientan más cerca del centro. Una técnica de varias tácticas sale una vez, en
 * la primera de la matriz. Los ángulos crecen como las agujas del reloj desde arriba (en 3D, desde el fondo).
 */
import { TACTICA_ES, type Catalogo } from '@/dominio/cobertura'

export interface Sector {
  clave: string
  nombre: string
  /** Para cuando no cabe el entero. */
  corto: string
  desde: number
  hasta: number
  total: number
}

export interface Asiento {
  id: string
  tactica: string
  x: number
  z: number
  /** A qué distancia del centro. */
  r: number
}

export interface Rueda {
  sectores: readonly Sector[]
  asientos: readonly Asiento[]
  sitio: ReadonlyMap<string, Asiento>
}

/** De dentro afuera: la plaza del centro, el canto de las cuñas, la primera fila y la última, y el borde. */
export const RADIO = { plaza: 2.05, canto: 2.72, primera: 3.15, ultima: 9.98, borde: 10.4 } as const
const FILAS = Array.from({ length: 12 }, (_, i) => RADIO.primera + (i * (RADIO.ultima - RADIO.primera)) / 11)
/** Lo que separa dos cuñas, igual de ancho dentro que fuera. */
export const CALLE = 0.15
/** Las cuñas estrechas quedan a la izquierda, donde sus nombres van uno debajo de otro y caben. */
const GIRO = -0.72

const CORTO: Record<string, string> = {
  reconnaissance: 'Reconocer',
  'resource-development': 'Recursos',
  'initial-access': 'Acceso',
  'privilege-escalation': 'Permisos',
  'defense-impairment': 'Defensas',
  'credential-access': 'Credenciales',
  'lateral-movement': 'Lateral',
  collection: 'Recogida',
  'command-and-control': 'Control',
  exfiltration: 'Salida',
}

/** Reparte `n` asientos entre las filas en proporción a lo que mide cada una, sin que sobre ni falte ninguno. */
export function repartir(n: number, largos: readonly number[]): number[] {
  const total = largos.reduce((s, l) => s + l, 0)
  const exactos = largos.map((l) => (n * l) / total)
  const cuentas = exactos.map(Math.floor)
  let faltan = n - cuentas.reduce((s, c) => s + c, 0)
  const porResto = exactos.map((e, i) => [e - Math.floor(e), i]).sort((a, b) => b[0] - a[0] || b[1] - a[1])
  for (const [, i] of porResto) if (faltan-- > 0) cuentas[i]++
  return cuentas
}

export const punto = (angulo: number, r: number) => ({ x: r * Math.sin(angulo), z: -r * Math.cos(angulo) })

export function disponer(catalogo: Catalogo, uso: ReadonlyMap<string, number>): Rueda {
  const suyas = new Map<string, string[]>(catalogo.tacticas.map((t) => [t.clave, []]))
  for (const [id, { tacticas }] of Object.entries(catalogo.tecnicas)) suyas.get(catalogo.tacticas.find((t) => tacticas.includes(t.clave))!.clave)!.push(id)
  const total = [...suyas.values()].reduce((s, t) => s + t.length, 0)

  const sectores: Sector[] = []
  const asientos: Asiento[] = []
  let desde = GIRO
  for (const { clave, nombre } of catalogo.tacticas) {
    const tecnicas = suyas.get(clave)!.sort((a, b) => (uso.get(b) ?? 0) - (uso.get(a) ?? 0) || a.localeCompare(b))
    const hasta = desde + (tecnicas.length / total) * 2 * Math.PI
    const largo = TACTICA_ES[clave] ?? nombre
    sectores.push({ clave, nombre: largo, corto: CORTO[clave] ?? largo, desde, hasta, total: tecnicas.length })
    const largos = FILAS.map((r) => (hasta - desde) * r - CALLE)
    let sentadas = 0
    repartir(tecnicas.length, largos).forEach((cuantas, i) => {
      const r = FILAS[i]
      const fila = tecnicas.slice(sentadas, sentadas + cuantas).sort()
      sentadas += cuantas
      fila.forEach((id, j) => asientos.push({ id, tactica: clave, r, ...punto(desde + (CALLE / 2 + ((j + 0.5) / cuantas) * largos[i]) / r, r) }))
    })
    desde = hasta
  }
  return { sectores, asientos, sitio: new Map(asientos.map((a) => [a.id, a])) }
}

export const medio = (s: Sector) => (s.desde + s.hasta) / 2

/**
 * Donde va en 3D el nombre de cada cuña: en medio de su borde o, al fondo, a un lado de la columna que lo taparía. Se
 * aparta hacia la vecina más ancha, que deja más sitio.
 */
export function sitiosNombres(sectores: readonly Sector[], columnas: readonly { x: number; z: number }[]) {
  const r = RADIO.borde + 0.25
  const estorba = (x: number) => columnas.some((c) => c.z < -7 && Math.abs(c.x - x) < 1.15)
  return new Map(
    sectores.map((s, i) => {
      const [antes, despues] = [sectores.at(i - 1)!, sectores[(i + 1) % sectores.length]]
      const lado = despues.total > antes.total ? 1 : -1
      const tope = (s.hasta - s.desde) / 2 - 0.9 / r
      const libre = [0, 1.5, -1.5, 2.3, -2.3].map((d) => (d * lado) / r).find((d) => Math.abs(d) <= tope && !estorba(punto(medio(s) + d, r).x))
      return [s.clave, punto(medio(s) + (punto(medio(s), r).z < 0 ? (libre ?? 0) : 0), r)] as const
    }),
  )
}

export interface Rotulo {
  clave: string
  texto: string
  /** El ángulo de su centro y la mitad de lo que ocupa. */
  en: number
  mitad: number
}

/**
 * Los nombres que caben alrededor del plano. El corto puede salirse de su cuña si el sitio de al lado está libre; si no
 * caben todos, van antes los de `primero` y, entre iguales, los de las cuñas anchas.
 */
export function rotular(sectores: readonly Sector[], letra: number, primero: (clave: string) => boolean): Rotulo[] {
  const separados = (a: number, b: number) => Math.abs(((a - b + 3 * Math.PI) % (2 * Math.PI)) - Math.PI)
  const puestos: Rotulo[] = []
  for (const s of sectores.toSorted((a, b) => Number(primero(b.clave)) - Number(primero(a.clave)) || b.total - a.total)) {
    const mitad = (texto: string) => (texto.length * letra * 0.55 + 0.4) / 2 / RADIO.borde
    const texto = 2 * mitad(s.nombre) <= s.hasta - s.desde ? s.nombre : s.corto
    const rotulo = { clave: s.clave, texto, en: medio(s), mitad: mitad(texto) }
    if (puestos.every((p) => separados(p.en, rotulo.en) > p.mitad + rotulo.mitad)) puestos.push(rotulo)
  }
  return puestos
}

/** El contorno de una cuña en el plano: los cantos rectos van paralelos, así la calle mide lo mismo en todo su largo. */
export function cuna(s: Sector, dentro: number = RADIO.canto, fuera: number = RADIO.borde): string {
  const esquina = (r: number, lado: 1 | -1) => punto((lado === 1 ? s.desde : s.hasta) + (lado * CALLE) / 2 / r, r)
  const [a, b, c, d] = [esquina(dentro, 1), esquina(fuera, 1), esquina(fuera, -1), esquina(dentro, -1)]
  const grande = s.hasta - s.desde > Math.PI ? 1 : 0
  return `M${a.x} ${a.z}L${b.x} ${b.z}A${fuera} ${fuera} 0 ${grande} 1 ${c.x} ${c.z}L${d.x} ${d.z}A${dentro} ${dentro} 0 ${grande} 0 ${a.x} ${a.z}Z`
}
