import { describe, expect, it } from 'vitest'

import { anchoDe, colocar, partir, porOrden, type PorColocar } from './rotulos'
import { describirMundo, describirTraza, ladosDeRotulo, type Sitio, type Traza, type VistaMundo } from './vista'

const HUECO = { ancho: 800, margen: { izquierda: 16, derecha: 16, arriba: 0, abajo: 0 } }
const en = (id: string, x: number, y: number, lado: PorColocar['lado'] = 'derecha', ancho = 80): PorColocar => ({ id, x, y, ancho, lado })
const sitio = (nombre: string, extra: Partial<Sitio> = {}): Sitio => ({ id: nombre, nombre, codigoPais: 'ESP', lat: 0, lon: 0, clase: 'ciudad', ...extra })

describe('los nombres no se pisan', () => {
  it('cada uno va al lado que prefiere si está libre', () => {
    expect([...colocar([en('a', 100, 100), en('b', 400, 100, 'izquierda')], HUECO)]).toEqual([
      ['a', 'derecha'],
      ['b', 'izquierda'],
    ])
  })

  it('el que choca con otro más importante se cambia de lado, y si tampoco cabe no se escribe', () => {
    const lados = colocar([en('a', 400, 100), en('b', 405, 108), en('c', 410, 95)], HUECO)
    expect([...lados]).toEqual([
      ['a', 'derecha'],
      ['b', 'izquierda'],
    ])
  })

  it('a distinta altura caben los dos en el mismo lado', () => {
    expect(colocar([en('a', 400, 100), en('b', 400, 130)], HUECO).get('b')).toBe('derecha')
  })

  it('uno que se saldría del lienzo pasa al otro lado', () => {
    expect(colocar([en('a', 760, 100)], HUECO).get('a')).toBe('izquierda')
    expect(colocar([en('a', 40, 100, 'izquierda')], HUECO).get('a')).toBe('derecha')
  })

  it('sin hueco (el globo que gira) nadie cambia de lado: el menos importante se quita', () => {
    expect([...colocar([en('a', 400, 100), en('b', 405, 108)])]).toEqual([['a', 'derecha']])
  })

  it('en un lienzo estrecho el nombre va sin el paréntesis', () => {
    expect(partir('Ashburn (Virginia)')).toEqual(['Ashburn', ' (Virginia)'])
    expect(partir('São Paulo')).toEqual(['São Paulo', ''])
    expect(anchoDe(sitio('Ashburn (Virginia)'), 390)).toBeLessThan(anchoDe(sitio('Ashburn (Virginia)'), 1200))
    expect(anchoDe(sitio('Madrid', { rotulo: { lado: 'derecha', orden: 0, cifra: 9 } }), 1200)).toBeGreaterThan(anchoDe(sitio('Madrid'), 1200))
  })

  it('van por orden de importancia, y solo los que llevan nombre', () => {
    const sitios = [sitio('b', { rotulo: { lado: 'derecha', orden: 1 } }), sitio('sin'), sitio('a', { rotulo: { lado: 'derecha', orden: 0 } })]
    expect(porOrden(sitios).map((s) => s.id)).toEqual(['a', 'b'])
  })
})

describe('a qué lado va cada nombre', () => {
  const madrid = { lat: 40.4, lon: -3.7 }
  const virginia = { lat: 39, lon: -77.5 }
  const amsterdam = { lat: 52.4, lon: 4.9 }
  const francfort = { lat: 50.1, lon: 8.7 }

  it('al contrario de por donde sale su traza', () => {
    expect(ladosDeRotulo([virginia, madrid], [[madrid], [virginia]])).toEqual(['izquierda', 'derecha'])
  })

  it('dos ciudades cercanas, a lados distintos', () => {
    expect(ladosDeRotulo([amsterdam, francfort])).toEqual(['izquierda', 'derecha'])
  })

  it('por el Pacífico, lo corto es hacia el oeste', () => {
    const [sanFrancisco, sidney] = [{ lat: 37.8, lon: -122.4 }, { lat: -33.9, lon: 151.2 }]
    expect(ladosDeRotulo([sanFrancisco, sidney], [[sidney], [sanFrancisco]])).toEqual(['derecha', 'izquierda'])
  })
})

describe('lo que oye quien no lo ve', () => {
  const traza: Traza = { id: 't', desde: sitio('Madrid'), hasta: sitio('Singapur'), tono: 'critical', nombre: 'Transferencia de datos' }
  const vista: VistaMundo = { nombre: 'El flujo de alertas', sitios: [], trazas: [], iluminados: [], maximo: 0 }

  it('cada traza dice qué es, entre dónde y lo grave que es', () => {
    expect(describirTraza(traza)).toBe('Transferencia de datos, de Madrid a Singapur. Gravedad crítica')
    expect(describirTraza({ ...traza, tono: 'ataque' })).toBe('Transferencia de datos, de Madrid a Singapur')
    expect(describirTraza({ ...traza, tono: 'cortada' })).toBe('Transferencia de datos, de Madrid a Singapur. No llegó a pasar')
  })

  it('el dibujo entero, también cuando está vacío', () => {
    expect(describirMundo(vista)).toBe('El flujo de alertas. Ahora mismo no hay ninguna traza')
    expect(describirMundo({ ...vista, trazas: [traza] })).toBe('El flujo de alertas, con 1 traza: de Madrid a Singapur')
  })
})
