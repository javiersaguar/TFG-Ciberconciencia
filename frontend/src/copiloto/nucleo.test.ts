import { afterEach, describe, expect, it, vi } from 'vitest'

import { contextoDe } from '@/pruebas/copiloto'

import { MAX_PREGUNTA } from './intenciones'
import { MAX_MENSAJES, nuevaConversacion, preguntar, proveedorLlmRag, proveedorLocal, PROVEEDORES, verificarFragmento } from './nucleo'
import { responderLocal } from './respuestas'
import type { Fragmento } from './tipos'

const dia2 = contextoDe('dia2')
const cita = { id: `incidente:${dia2.incidentes[0].id}`, etiqueta: 'x', enlace: '/incidentes?id=1' }
const recoger = async (partes: AsyncIterable<Fragmento>) => {
  const todas: Fragmento[] = []
  for await (const f of partes) todas.push(f)
  return todas
}

afterEach(() => vi.restoreAllMocks())

describe('conversación', () => {
  it('es de un solo caso', () => {
    const c = preguntar(nuevaConversacion('dia2'), 'dia2', 'hola')
    expect(c.mensajes).toEqual([{ rol: 'usuario', texto: 'hola' }])
    expect(() => preguntar(c, 'helios', 'hola')).toThrow(/es de dia2; la pregunta es de helios/)
  })

  it('acorta lo que se escribe y lo que se guarda', () => {
    let c = nuevaConversacion('dia1')
    for (let n = 0; n < MAX_MENSAJES + 5; n++) c = preguntar(c, 'dia1', 'a'.repeat(MAX_PREGUNTA + 50))
    expect(c.mensajes).toHaveLength(MAX_MENSAJES)
    expect(c.mensajes[0]).toMatchObject({ texto: 'a'.repeat(MAX_PREGUNTA) })
  })
})

describe('verificarFragmento', () => {
  const afirma = (citas: { id: string; etiqueta: string; enlace?: string }[]): Fragmento => ({ tipo: 'texto', bloque: 'hechos', texto: 'Algo.', citas })

  it('deja pasar lo que cita un registro o una búsqueda de este caso', () => {
    for (const f of [afirma([cita]), afirma([{ id: 'filtro:dia2:x', etiqueta: 'x', enlace: '/cronologia?equipo=UTICA' }])]) expect(verificarFragmento(f, dia2)).toBe(f)
  })

  it('descarta lo que no lleva cita, la cita de otro caso o un registro que no existe', () => {
    for (const citas of [[], [{ id: 'incidente:no-existe', etiqueta: 'x' }], [cita, { id: 'filtro:helios:x', etiqueta: 'x' }]]) {
      expect(verificarFragmento(afirma(citas), dia2)).toEqual({ tipo: 'aviso', texto: expect.stringMatching(/sin una prueba/) })
    }
  })

  it('no deja salir del portal', () => {
    for (const enlace of ['https://ejemplo.com', '//ejemplo.com', 'javascript:alert(1)', '/otra']) {
      expect(verificarFragmento(afirma([{ ...cita, enlace }]), dia2).tipo).toBe('aviso')
      expect(verificarFragmento({ tipo: 'remision', a: enlace, etiqueta: 'Ir' }, dia2).tipo).toBe('aviso')
    }
    const plan: Fragmento = { tipo: 'remision', a: '/respuesta?caso=dia2', etiqueta: 'Ver el plan' }
    expect(verificarFragmento(plan, dia2)).toBe(plan)
  })
})

describe('proveedores', () => {
  it('por partes sale lo mismo que de una vez, y no se llama a ningún servidor', async () => {
    const red = vi.spyOn(globalThis, 'fetch')
    expect(await recoger(proveedorLocal.responder('¿Qué está pasando?', dia2))).toEqual(responderLocal('¿Qué está pasando?', dia2))
    expect(red).not.toHaveBeenCalled()
  })

  it('se puede detener a mitad', async () => {
    const control = new AbortController()
    const partes: Fragmento[] = []
    await expect(
      (async () => {
        for await (const f of proveedorLocal.responder('¿Qué está pasando?', dia2, { retardoMs: 1, senal: control.signal })) {
          partes.push(f)
          if (partes.length === 2) control.abort()
        }
      })(),
    ).rejects.toMatchObject({ name: 'AbortError' })
    expect(partes).toHaveLength(2)
  })

  it('el modelo de lenguaje está declarado y no disponible: viviría en el servidor', async () => {
    expect(PROVEEDORES.filter((p) => p.disponible)).toEqual([proveedorLocal])
    await expect(recoger(proveedorLlmRag.responder('hola', dia2))).rejects.toThrow(/en el servidor/)
  })
})
