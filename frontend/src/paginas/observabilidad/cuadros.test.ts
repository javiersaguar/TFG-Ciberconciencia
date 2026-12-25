import { describe, expect, it } from 'vitest'

import { normalizarCalidad, normalizarDeteccion, normalizarPlataforma } from '@/api/observabilidad'
import crudoCalidad from '@/api/datos/cuadro-calidad.json'
import crudoDeteccion from '@/api/datos/cuadro-deteccion.json'
import crudoPlataforma from '@/api/datos/cuadro-plataforma.json'
import { GRUPOS_CAPTURA, grupoDe, nombreCanal, nombreCarga, nombreClase } from '@/dominio/cuadros'
import { tamano } from '@/dominio/texto'
import { ACTIVIDAD_DIA1, ACTIVIDAD_DIA2 } from '@/pruebas/escenarios'

import { caudales, enGrafana, leerCuadro, masCercano, porCanal, repartirCaudal, sinProcesoDeSerie, solape, totalCargas, trazoCinta } from './cuadros'

const PLATAFORMA = normalizarPlataforma(crudoPlataforma)
const CALIDAD = normalizarCalidad(crudoCalidad)
const DETECCION = normalizarDeteccion(crudoDeteccion)

describe('salud', () => {
  it('cada registro leído acaba traducido o apartado', () => {
    expect(totalCargas(PLATAFORMA.cargas)).toEqual({ leidos: 4_295_424, normalizados: 4_261_716, apartados: 33_708, perdidos: 0 })
    expect(totalCargas([{ id: 'x', leidos: 10, normalizados: 7, apartados: 1 }]).perdidos).toBe(2)
  })

  it('todas las cargas tienen nombre', () => {
    for (const c of PLATAFORMA.cargas) expect(nombreCarga(c.id), c.id).not.toBe(c.id)
  })
})

describe('calidad', () => {
  it('junta los tipos por canal sin perder eventos y con todos los nombres', () => {
    const canales = porCanal(CALIDAD.tipos)
    expect(canales.reduce((n, c) => n + c.eventos, 0)).toBe(CALIDAD.eventos)
    expect(canales.map((c) => c.eventos)).toEqual(canales.map((c) => c.eventos).toSorted((a, b) => b - a))
    for (const c of canales) expect(nombreCanal(c.canal), c.canal).not.toBe(c.canal)
    for (const t of CALIDAD.tipos) expect(nombreClase(t.clase), t.clase).not.toBe(t.clase)
  })

  it('casi todos los eventos sin proceso son de tipos que nunca lo traen', () => {
    const deSerie = sinProcesoDeSerie(CALIDAD)
    expect(deSerie.eventos).toBeLessThanOrEqual(CALIDAD.sinProceso)
    expect(deSerie.eventos / CALIDAD.sinProceso).toBeGreaterThan(0.9)
  })

  it('el solape es lo que comparten todos los canales', () => {
    expect(solape([{ desde: 0, hasta: 10 }, { desde: 5, hasta: 10 }])).toBe(0.5)
    expect(solape([{ desde: 0, hasta: 4 }, { desde: 5, hasta: 10 }])).toBe(0)
  })

  it('cada captura cae en un grupo de la lista', () => {
    for (const c of CALIDAD.cargadas) expect(Object.keys(GRUPOS_CAPTURA)).toContain(grupoDe(c.origen))
  })
})

describe('detección', () => {
  it('el reparto por nivel suma todas las alertas', () => {
    expect(DETECCION.niveles.reduce((n, x) => n + x.alertas, 0)).toBe(DETECCION.alertas)
  })
})

describe('conexiones', () => {
  it.each([
    ['día 1', ACTIVIDAD_DIA1.conexiones, 39],
    ['día 2', ACTIVIDAD_DIA2.conexiones, 46],
  ] as const)('%s: agrupa todas y las tres columnas ocupan lo mismo', (_, conexiones, total) => {
    const grupos = caudales(conexiones)
    expect(grupos.reduce((n, g) => n + g.conexiones.length, 0)).toBe(total)
    const { columnas, cintas } = repartirCaudal(grupos, 300, 12)
    for (const c of columnas) {
      expect(c.reduce((n, b) => n + b.cuantas, 0)).toBe(total)
      // Nada se sale por arriba ni por abajo, y los bloques no se pisan.
      expect(c[0].arriba).toBeGreaterThanOrEqual(-0.001)
      expect(c.at(-1)!.arriba + c.at(-1)!.alto).toBeLessThanOrEqual(300.001)
      for (let i = 1; i < c.length; i++) expect(c[i].arriba).toBeCloseTo(c[i - 1].arriba + c[i - 1].alto + 12)
    }
    // Cada cinta tiene el mismo grosor en las tres columnas.
    for (const c of cintas) expect(new Set(c.en.map(([, alto]) => alto.toFixed(6))).size).toBe(1)
  })

  it('una cinta es una forma cerrada', () => {
    expect(trazoCinta([0, 10], [20, 10], 0, 100)).toBe('M0,0C50,0 50,20 100,20L100,30C50,30 50,10 0,10Z')
  })
})

describe('utilidades', () => {
  it('el cuadro va en la dirección con el nombre que tiene en Grafana', () => {
    expect(leerCuadro('tfg-data-quality')).toBe('tfg-data-quality')
    expect(leerCuadro('otra-cosa')).toBe('tfg-pipeline-health')
    expect(leerCuadro(null)).toBe('tfg-pipeline-health')
    expect(enGrafana('tfg-lateral-movement')).toBe('http://localhost:3001/d/tfg-lateral-movement')
  })

  it('elige el punto más cercano', () => {
    expect(masCercano([[0, 1], [10, 2], [20, 3]], 14)).toEqual([10, 2])
    expect(masCercano([], 14)).toBeUndefined()
  })

  it('escribe los tamaños con tres cifras', () => {
    expect([0, 999, 4778, 356_931_651, 17_525_123_931].map(tamano)).toEqual(['0 B', '999 B', '4,78 kB', '357 MB', '17,5 GB'])
  })
})
