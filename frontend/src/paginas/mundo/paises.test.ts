import { describe, expect, it } from 'vitest'

import { ANCHO, caminoEnPlano, centroDePais, enPlano, PAISES, pintarPaises, recorrido } from './paises'

const madrid = { lat: 40.42, lon: -3.7 }
const singapur = { lat: 1.35, lon: 103.82 }
const sanFrancisco = { lat: 37.77, lon: -122.42 }
const sidney = { lat: -33.87, lon: 151.21 }

describe('los países', () => {
  it('están todos, con su dibujo', () => {
    expect(PAISES.length).toBeGreaterThan(170)
    expect(PAISES.every((p) => p.trazo.startsWith('M') && !/NaN|Infinity/.test(p.trazo))).toBe(true)
  })

  it('se centran en su parte principal, no en territorios lejanos', () => {
    const espana = centroDePais('ESP')!
    expect(espana.lat).toBeGreaterThan(36)
    expect(espana.lat).toBeLessThan(44)
    expect(espana.lon).toBeGreaterThan(-10)
    expect(espana.lon).toBeLessThan(4)
    // Francia sin la Guayana; Estados Unidos sin Alaska
    expect(centroDePais('FRA')!.lon).toBeGreaterThan(-5)
    expect(centroDePais('USA')!.lon).toBeGreaterThan(-125)
    expect(centroDePais('XXX')).toBeNull()
  })

  it('en el globo se pintan con relleno y contorno, una vez cada uno y sin dejar el contexto cambiado', () => {
    const llamadas: string[] = []
    const ctx = new Proxy({} as Record<string, unknown>, {
      get:
        (_, clave: string) =>
        (...args: unknown[]) => {
          llamadas.push(clave)
          return args
        },
      set: () => true,
    }) as unknown as CanvasRenderingContext2D
    pintarPaises(ctx, 2048, ['ESP', 'JPN', 'ESP', 'XXX'], '#345f9e')
    expect(llamadas.filter((l) => l === 'fill')).toHaveLength(2)
    expect(llamadas.filter((l) => l === 'stroke')).toHaveLength(2)
    expect(llamadas[0]).toBe('save')
    expect(llamadas.at(-1)).toBe('restore')
  })
})

describe('el camino entre dos sitios', () => {
  it('empieza y acaba en ellos', () => {
    const en = recorrido(madrid, singapur)
    en(0).forEach((v, i) => expect(v).toBeCloseTo(enPlano(madrid)[i]))
    en(1).forEach((v, i) => expect(v).toBeCloseTo(enPlano(singapur)[i]))
    expect(en(7)).toEqual(en(1))
  })

  it('la línea acaba justo donde va la cabeza', () => {
    const { partes, dibujado, en } = caminoEnPlano(madrid, singapur)
    expect(partes).toHaveLength(1)
    expect(partes[0]).toMatchObject({ desde: 0, largo: 1 })
    expect(dibujado(0)).toBe(0)
    expect(dibujado(1)).toBeCloseTo(1)
    // lo dibujado hasta la mitad es lo que mide el camino hasta ese punto
    let [medido, total] = [0, 0]
    for (let i = 1; i <= 2000; i++) {
      const [a, b] = [en((i - 1) / 2000), en(i / 2000)]
      const d = Math.hypot(b[0] - a[0], b[1] - a[1])
      total += d
      if (i <= 1000) medido += d
    }
    expect(dibujado(0.5)).toBeCloseTo(medido / total, 2)
  })

  it('por el Pacífico sale por un lado del mapa y vuelve por el otro, sin cruzar Europa', () => {
    const { partes, en } = caminoEnPlano(sanFrancisco, sidney)
    expect(partes).toHaveLength(2)
    expect(partes[0].desde).toBe(0)
    expect(partes[1].desde).toBeCloseTo(partes[0].largo)
    expect(partes[0].largo + partes[1].largo).toBeCloseTo(1)
    const [x] = en(0.5)
    expect(x < ANCHO * 0.2 || x > ANCHO * 0.8).toBe(true)
  })

  it('entre un sitio y él mismo no hay nada que dibujar', () => {
    expect(caminoEnPlano(madrid, madrid).dibujado(1)).toBe(0)
  })
})
