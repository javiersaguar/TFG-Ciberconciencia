/**
 * npm run sincronizar-datos
 *
 * Copia a `src/api/datos/` los resultados que viven fuera de `frontend/` y que el portal enseña: las exportaciones de
 * `eval/portal/` (hechas con el código de la API, para cuando no está) y la revisión de los incidentes de
 * `scoring/resultados.json`. Los originales no se tocan: solo se leen.
 *
 * Antes de copiar, cada fichero se valida: los `.json` enteros y los `.jsonl` LÍNEA A LÍNEA (una línea inválida
 * detiene el script diciendo cuál, sin copiar nada a medias). Se copian tal cual, byte a byte, así que la huella
 * de la copia es la del original.
 *
 * Deja constancia de la procedencia en `src/api/datos/procedencia.json`: ruta de origen (relativa al repositorio),
 * SHA-256, tamaño, filas (en los `.jsonl`) y fecha de modificación del original. Un test comprueba que cada copia
 * coincide con su huella, así que una copia editada a mano o desfasada se detecta. Volver a ejecutarlo es seguro.
 *
 * Sin dependencias: solo módulos de Node.
 */
import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const FRONTEND = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const REPO = resolve(FRONTEND, '..')
const DESTINO = join(FRONTEND, 'src', 'api', 'datos')

/** Origen (relativo al repositorio) → nombre de la copia. */
const FICHEROS = [
  ['eval/portal/incidentes.jsonl', 'incidentes.jsonl'],
  ['eval/portal/evidencias.jsonl', 'evidencias.jsonl'],
  ['eval/portal/rutas-incidentes.jsonl', 'rutas-incidentes.jsonl'],
  ['eval/portal/escenarios.jsonl', 'escenarios.jsonl'],
  ['eval/portal/actividad-apt29-day1.json', 'actividad-apt29-day1.json'],
  ['eval/portal/actividad-apt29-day2.json', 'actividad-apt29-day2.json'],
  ['eval/portal/filas-alertas.jsonl', 'filas-alertas.jsonl'],
  ['eval/portal/capturas-alertas.json', 'capturas-alertas.json'],
  ['eval/portal/cobertura.json', 'cobertura.json'],
  ['eval/portal/resumen.json', 'resumen.json'],
  ['eval/portal/attack-catalogo-v19.json', 'attack-catalogo-v19.json'],
  ['eval/portal/evaluacion.json', 'evaluacion.json'],
  ['eval/portal/cuadro-plataforma.json', 'cuadro-plataforma.json'],
  ['eval/portal/cuadro-calidad.json', 'cuadro-calidad.json'],
  ['eval/portal/cuadro-deteccion.json', 'cuadro-deteccion.json'],
  ['eval/portal/amenazas.json', 'amenazas.json'],
  ['scoring/resultados.json', 'fiabilidad.json'],
]

const huella = (contenido) => createHash('sha256').update(contenido).digest('hex')

/** Valida el original y devuelve cuántas filas tiene (solo en `.jsonl`). Lanza con la línea exacta si algo falla. */
function validar(origen, texto) {
  if (!origen.endsWith('.jsonl')) {
    JSON.parse(texto)
    return undefined
  }
  const lineas = texto.split('\n')
  let filas = 0
  lineas.forEach((linea, i) => {
    if (linea.trim() === '') return
    try {
      const fila = JSON.parse(linea)
      if (fila === null || typeof fila !== 'object' || Array.isArray(fila)) throw new Error('no es un objeto')
      filas += 1
    } catch (error) {
      throw new Error(`${origen}, línea ${i + 1}: ${error instanceof Error ? error.message : String(error)}`)
    }
  })
  return filas
}

// Primero se validan TODOS; solo si todos son válidos se copia.
const leidos = FICHEROS.map(([origen, copia]) => {
  const ruta = join(REPO, origen)
  const contenido = readFileSync(ruta)
  return { origen, copia, ruta, contenido, filas: validar(origen, contenido.toString('utf8')) }
})

mkdirSync(DESTINO, { recursive: true })
const procedencia = {
  nota: 'Copias generadas por `npm run sincronizar-datos`. No editar a mano: editar el original y volver a sincronizar.',
  ficheros: leidos.map(({ origen, copia, ruta, contenido, filas }) => {
    copyFileSync(ruta, join(DESTINO, copia))
    const datos = statSync(ruta)
    console.log(`${origen} → ${relative(FRONTEND, join(DESTINO, copia))}${filas === undefined ? '' : ` (${filas} filas)`}`)
    return { copia, origen, sha256: huella(contenido), bytes: datos.size, ...(filas === undefined ? {} : { filas }), modificado: datos.mtime.toISOString() }
  }),
}
writeFileSync(join(DESTINO, 'procedencia.json'), `${JSON.stringify(procedencia, null, 2)}\n`)
console.log(`Procedencia en ${relative(FRONTEND, join(DESTINO, 'procedencia.json'))}`)
