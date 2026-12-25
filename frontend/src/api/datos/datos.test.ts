/// <reference types="node" />
/**
 * Las copias de `src/api/datos/` son las de `npm run sincronizar-datos`: su SHA-256 coincide con el anotado en
 * `procedencia.json` (una copia editada a mano o a medias se detecta aquí) y cuadran entre sí, porque el portal cruza
 * unas con otras.
 */
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

const DATOS = resolve(process.cwd(), 'src/api/datos')
const leer = (fichero: string) => readFileSync(resolve(DATOS, fichero), 'utf8')
const filas = (fichero: string) =>
  leer(fichero)
    .split('\n')
    .filter((l) => l.trim() !== '')
    .map((l) => JSON.parse(l) as Record<string, unknown>)

const procedencia = JSON.parse(leer('procedencia.json')) as {
  ficheros: { copia: string; origen: string; sha256: string; bytes: number; filas?: number }[]
}

describe('datos sincronizados', () => {
  it.each(procedencia.ficheros.map((f) => [f.copia, f] as const))('%s coincide con la huella de su origen', (_copia, f) => {
    const contenido = readFileSync(resolve(DATOS, f.copia))
    expect(createHash('sha256').update(contenido).digest('hex')).toBe(f.sha256)
    expect(contenido.byteLength).toBe(f.bytes)
    expect(f.origen.startsWith('frontend/')).toBe(false)
    if (f.filas !== undefined) expect(filas(f.copia)).toHaveLength(f.filas)
  })

  it('no queda ninguna copia sin procedencia', () => {
    const copias = readdirSync(DATOS).filter((f) => /\.jsonl?$/.test(f) && f !== 'procedencia.json')
    expect(copias.sort()).toEqual(procedencia.ficheros.map((f) => f.copia).sort())
  })

  it('no guardan ninguna dirección de correo', () => {
    for (const { copia } of procedencia.ficheros) expect(leer(copia)).not.toMatch(/[\w.+-]+@[\w-]+\.(com|es|org|net|edu)\b/i)
  })

  it('cada incidente tiene su evidencia, y los de un ataque con grafo están en su escenario', () => {
    const incidentes = filas('incidentes.jsonl')
    const ids = incidentes.map((i) => i.incident_id).sort()
    expect(filas('evidencias.jsonl').map((e) => e.incident_id).sort()).toEqual(ids)
    for (const e of filas('escenarios.jsonl')) {
      const deLaCaptura = incidentes.filter((i) => i.dataset_id === e.dataset_id).map((i) => i.incident_id)
      expect((e.incidents as { incident_id: string }[]).map((i) => i.incident_id).sort()).toEqual(deLaCaptura.sort())
    }
  })

  it('el resumen cuadra con las listas', () => {
    const resumen = JSON.parse(leer('resumen.json')) as Record<string, number>
    expect(resumen.incidents).toBe(filas('incidentes.jsonl').length)
    expect(resumen.alerts).toBe(filas('filas-alertas.jsonl').reduce((s, f) => s + (f.alert_count as number), 0))
    const fiabilidad = JSON.parse(leer('fiabilidad.json')) as Record<string, number>
    expect(fiabilidad.campanas).toBe(resumen.incidents)
    expect(fiabilidad.reales + fiabilidad.falsas).toBe(fiabilidad.campanas)
  })
})
