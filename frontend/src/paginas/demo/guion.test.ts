import { describe, expect, it } from 'vitest'

import { clasificar, enumerar, escenaDe, leerDecision, leerLaboratorio, leerPistas, leerRutas, nombreEtapa, procedencia, relatar } from './guion'
import { b01, c01, c02, ciegas, f01, h01, h05, r02, v01 } from './muestras'

const area = (equipo: string) => ({ SCRANTON: 'Ventas', NASHUA: 'Finanzas', UTICA: 'Recursos Humanos', NEWYORK: 'Infraestructura TI' })[equipo]

describe('qué escena toca', () => {
  it('el mapa para los ataques, y una propia para rutas, decisiones, laboratorio y casos a ciegas', () => {
    expect([c01(0), c01(4), f01(), h05(), r02(1), r02(2), v01(), b01(0), ciegas()].map(escenaDe)).toEqual([
      'red', 'red', 'red', 'rutas', 'red', 'decision', 'laboratorio', 'laboratorio', 'pistas',
    ])
  })

  it('la procedencia va siempre a la vista y sin el hash', () => {
    expect(procedencia(c01(0))).toBe('DMEVALS · Análisis precalculado')
    expect(procedencia(f01())).toBe('Helios · Ejercicio ilustrativo')
    expect(procedencia(ciegas())).toBe('Análisis precalculado')
  })
})

describe('relato del caso principal', () => {
  it('antes de empezar presenta la red, sin adelantar nada', () => {
    const r = relatar(c01(0), undefined, area)
    expect(r.titulo).toBe('La red antes del ataque')
    expect(r.prueba ?? r.prioridad ?? r.orden).toBeUndefined()
  })

  it('el salto se explica sin jerga, con sus evidencias y su ruta', () => {
    const r = relatar(c01(4), undefined, area)
    expect(r.rotulo).toBe('Detección P2')
    expect(r.frase).toBe('Señales de un salto de Ventas a Finanzas: desde SCRANTON se ejecutan órdenes en NASHUA.')
    expect(r.prueba).toMatchObject({ evidencias: 8, confianza: 100, ruta: 'Ruta calculada por Datalog: 4 de 4 pasos respaldados.' })
    expect(r.prueba!.etapas).toEqual(['conexión lateral', 'ejecución remota', 'uso de credenciales', 'creación de un servicio'])
  })

  it('los factores van de más a menos y suman exactamente la prioridad', () => {
    for (const n of [2, 3, 4, 5]) {
      const { total, factores } = relatar(c01(n)).prioridad!
      const aportes = factores.map((f) => f.aporta)
      expect(aportes).toEqual([...aportes].sort((a, b) => b - a))
      expect(aportes.reduce((s, v) => s + v, 0)).toBeCloseTo(total, 4)
    }
  })

  it('la señal de NASHUA está pendiente hasta que llega la revisión, y entonces es un falso positivo', () => {
    expect(relatar(c01(5)).aviso).toMatch(/^Pendiente de revisión/)
    expect(relatar(c01(6), 4).aviso).toMatch(/^Falso positivo revisado/)
    expect(relatar(c01(4)).aviso).toBeUndefined()
  })

  it('la revisión manda la detección descartada al final y conserva su puntuación', () => {
    const antes = clasificar(c01(5).steps)
    const despues = clasificar(c01(6).steps)
    expect(antes.map((p) => p.prioridad)).toEqual([0.713, 0.673, 0.6563, 0.6396])
    expect(despues.map((p) => p.prioridad)).toEqual([0.713, 0.6563, 0.6396, 0.673])
    expect(despues.map((p) => p.antes)).toEqual([0, 2, 3, 1])
    expect(despues.at(-1)).toMatchObject({ equipos: 'NASHUA', descartada: true })
    expect(relatar(c01(6))).toMatchObject({ rotulo: 'Revisión', reordena: true })
    expect(relatar(c01(7))).toMatchObject({ rotulo: 'Prioridad', reordena: false })
  })
})

describe('los demás casos', () => {
  it('una campaña histórica sin hallazgo enseña su confianza y sus etapas, no una prioridad inventada', () => {
    const r = relatar(c02(1), undefined, area)
    expect(r.frase).toContain('un salto de Recursos Humanos a Infraestructura TI')
    expect(r.prueba).toEqual({ confianza: 70, etapas: ['conexión lateral', 'ejecución remota', 'uso de credenciales'] })
    expect(r.prioridad).toBeUndefined()
  })

  it('si el hito es una pregunta, la pregunta es el titular', () => {
    expect(relatar(h01(), 0)).toEqual({ rotulo: 'Pregunta del analista', titulo: '¿Qué refuerza la elevación de privilegios?', frase: '' })
    expect(relatar(f01(2)).titulo).toBe('¿Qué permisos revisarías sin detener al equipo investigador?')
    expect(relatar(h01()).etapas).toEqual(['escalada', 'descubrimiento', 'persistencia'])
  })

  it('las rutas dicen cuántos pasos están respaldados y concuerdan en singular', () => {
    expect(leerRutas(h05())).toEqual([
      { activo: 'Documentos de usuario en NASHUA', respaldados: 4, total: 4, tipo: 'La que reúne más evidencia' },
      { activo: 'Documentos de usuario en NASHUA', respaldados: 0, total: 1, tipo: 'La más corta' },
    ])
    expect(relatar(h05()).frase).toMatch(/^0 de 1 paso respaldado/)
  })

  it('el laboratorio enseña solo las cifras que ya han llegado', () => {
    expect(leerLaboratorio(b01(1))).toMatchObject({ equipo: 'TFGCIBER', embudo: [{ clave: 'eventos', valor: 7461 }] })
    expect(leerLaboratorio(b01()).embudo.map((c) => [c.valor, c.nombre])).toEqual([[7461, 'eventos normalizados'], [553, 'alertas'], [0, 'campañas']])
    expect(leerLaboratorio(v01())).toMatchObject({ equipo: 'MKT01', resultado: 'Falso positivo' })
    expect(relatar(b01(3, 1)).frase).toMatch(/^1 campaña\./)
  })

  it('una decisión no tiene opción elegida hasta que se elige en el mando', () => {
    expect(leerDecision(r02(1))).toBeNull()
    expect(leerDecision(r02(2))).toMatchObject({ elegida: null, analisis: '' })
    expect(leerDecision(r02(3))).toMatchObject({ elegida: 1, analisis: 'La exclusión preserva el servicio y deja trazabilidad.' })
    expect(relatar(r02(3)).frase).toBe('La exclusión preserva el servicio y deja trazabilidad.')
  })

  it('a ciegas solo hay horas y equipos', () => {
    expect(leerPistas(ciegas())).toEqual([
      { hora: '', equipos: ['SCRANTON', 'NASHUA'], salto: false },
      { hora: '03:09:23', equipos: ['SCRANTON', 'NASHUA'], salto: true },
    ])
    expect(relatar(ciegas()).prueba).toBeUndefined()
  })
})

describe('textos', () => {
  it('las etapas del detector se leen en castellano', () => {
    expect(['acceso_lsass', ' ejecucion remota ', 'persistencia'].map(nombreEtapa)).toEqual(['acceso a LSASS', 'ejecución remota', 'persistencia'])
  })

  it('enumera con «y», o con «e» delante de i', () => {
    expect([enumerar([]), enumerar(['a']), enumerar(['a', 'b', 'c']), enumerar(['a', 'intrusión'])]).toEqual(['', 'a', 'a, b y c', 'a e intrusión'])
  })
})
