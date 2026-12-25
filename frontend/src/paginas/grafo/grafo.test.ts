import { ACTIVIDAD_DIA1, ACTIVIDAD_DIA2, DIA1, DIA2, hora, INCIDENTES } from '@/pruebas/escenarios'

import { cifras, estadoEn } from './cifras'
import { claveTramo, PIEZAS, TRAMOS, ZONAS } from './piezas'
import { encuadrar, medirLienzo, redondear, trazar, vecinas } from './trazado'

const en = (hms: string) => estadoEn(DIA2, ACTIVIDAD_DIA2, INCIDENTES, hora(hms))

describe('las cifras de cada pieza', () => {
  it.each([
    [DIA1, ACTIVIDAD_DIA1],
    [DIA2, ACTIVIDAD_DIA2],
  ])('$id: lo leído menos lo rechazado es lo que hay guardado', (e, actividad) => {
    const s = estadoEn(e, actividad, INCIDENTES, e.fin)
    expect(s.lectura!.lineas - s.lectura!.rechazadas).toBe(s.eventos)
    expect(s.alertas).toBe(actividad.alertas.length)
    expect(s.incidentes).toHaveLength(e.incidentes.length)
    expect(s.prioridades).toHaveLength(e.incidentes.length)
  })

  it('al principio no hay nada y después solo crecen', () => {
    expect(en('07:50:00')).toMatchObject({ eventos: 0, alertas: 0, incidentes: [], pasos: 0, prioridades: [] })
    const momentos = ['07:55:00', '07:58:10', '08:04:26', '08:17:40', '08:21:30'].map(en)
    for (const clave of ['eventos', 'alertas', 'pasos'] as const) {
      const valores = momentos.map((s) => s[clave])
      expect(valores).toEqual(valores.toSorted((a, b) => a - b))
    }
    expect(momentos.map((s) => s.incidentes.length)).toEqual([0, 1, 3, 5, 6])
  })

  it('ordena por la puntuación de la API los que ya se conocen', () => {
    expect(en('08:04:25').prioridades.map((i) => i.equipos)).toEqual([['UTICA'], ['UTICA']])
    expect(cifras(en('08:29:22')).scoring).toEqual({ valor: '0,90', texto: 'el primero, en NEWYORK' })
    expect(cifras(en('07:51:00')).scoring).toBeUndefined()
  })
})

describe('las piezas', () => {
  it('cada una está en una zona, dentro de ella y sin pisar a otra', () => {
    expect(ZONAS.flatMap((z) => z.piezas).toSorted()).toEqual(PIEZAS.map((p) => p.id).toSorted())
    const casillas = PIEZAS.flatMap((p) => Array.from({ length: p.filas ?? 1 }, (_, i) => `${p.columna}-${p.fila + i}`))
    expect(new Set(casillas).size).toBe(casillas.length)
    for (const z of ZONAS)
      for (const id of z.piezas) {
        const p = PIEZAS.find((x) => x.id === id)!
        expect(p.columna).toBeGreaterThanOrEqual(z.columna)
        expect(p.columna).toBeLessThan(z.columna + z.columnas)
        expect(p.fila).toBeGreaterThanOrEqual(z.fila)
        expect(p.fila + (p.filas ?? 1)).toBeLessThanOrEqual(z.fila + z.filas)
      }
  })

  it('el camino del dato va seguido, de la telemetría al portal', () => {
    const camino = TRAMOS.filter((t) => t.tipo === 'camino')
    expect(camino[0].desde).toBe('telemetria')
    expect(camino.at(-1)!.hasta).toBe('portal')
    for (const [i, t] of camino.entries()) if (i) expect(t.desde).toBe(camino[i - 1].hasta)
    expect(new Set(TRAMOS.map(claveTramo)).size).toBe(TRAMOS.length)
  })
})

describe('el trazado', () => {
  const MARCOS = [
    { ancho: 1024, alto: 645 },
    { ancho: 1183, alto: 745 },
    { ancho: 1663, alto: 925 },
    { ancho: 2300, alto: 1250 },
  ]

  it.each(MARCOS)('cabe en un marco de $ancho × $alto sin encoger la letra más de la cuenta', (marco) => {
    const lienzo = medirLienzo(marco)
    expect(lienzo.ancho * lienzo.escala).toBeLessThanOrEqual(marco.ancho)
    expect(lienzo.alto * lienzo.escala).toBeLessThanOrEqual(marco.alto)
    expect(lienzo.escala).toBeGreaterThan(0.9)
    const { cajas, zonas } = trazar(lienzo)
    for (const c of [...Object.values(cajas), ...zonas.map((z) => z.caja)]) {
      expect(c.x).toBeGreaterThanOrEqual(0)
      expect(c.y).toBeGreaterThanOrEqual(0)
      expect(c.x + c.ancho).toBeLessThanOrEqual(lienzo.ancho + 0.5)
      expect(c.y + c.alto).toBeLessThanOrEqual(lienzo.alto + 0.5)
    }
  })

  it('escribe el nombre del canal si cabe y, si no, lo que lleva', () => {
    const rotulo = (ancho: number) => trazar(medirLienzo({ ancho, alto: 745 })).lineas.find((l) => l.clave === 'replay-normalizador')!.rotulo
    expect(rotulo(1663)).toMatchObject({ lineas: ['raw.host.windows'], mono: true })
    expect(rotulo(1024)).toMatchObject({ lineas: ['registros'], mono: false })
  })

  it('al abrir una ficha deja a la vista la pieza y sus vecinas, y el borde izquierdo o el derecho si no caben', () => {
    const marco = { ancho: 1183, alto: 745 }
    const lienzo = medirLienzo(marco)
    const { cajas } = trazar(lienzo)
    const visible = { ...marco, ancho: marco.ancho - 364 }
    for (const p of PIEZAS) {
      const { x } = encuadrar(lienzo, visible, cajas, p.id)
      const caja = cajas[p.id]
      expect(x + caja.x * lienzo.escala).toBeGreaterThanOrEqual(0)
      expect(x + (caja.x + caja.ancho) * lienzo.escala).toBeLessThanOrEqual(visible.ancho)
    }
    // Sin ficha, el dibujo va centrado.
    const centro = encuadrar(lienzo, marco, cajas)
    expect(centro.x).toBeCloseTo((marco.ancho - lienzo.ancho * lienzo.escala) / 2, 0)
  })

  it('redondea las esquinas sin pasarse de la mitad de un tramo corto', () => {
    expect(redondear([[0, 0], [10, 0], [10, 40]])).toBe('M0,0 L5,0 Q10,0 10,5 L10,40')
  })

  it('las vecinas son recíprocas', () => {
    for (const p of PIEZAS) for (const v of vecinas(p.id)) expect(vecinas(v).has(p.id)).toBe(true)
  })
})
