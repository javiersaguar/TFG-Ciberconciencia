import { describe, expect, it } from 'vitest'

import { desactivar, esPrivada, limpiar, parteDe, tipoDe } from './indicador'

const HASH = '7ebbf1ced6ef059e21b2504595bcc0a4671e1c713c975e21ee1d7d21441d62d0'

describe('lo que se pega en el comprobador', () => {
  it('se entiende aunque venga desactivado o entre comillas', () => {
    expect(limpiar(' hxxps://malo[.]com/a.php ')).toBe('https://malo.com/a.php')
    expect(limpiar('hXXp[:]//malo(dot)com')).toBe('http://malo.com')
    expect(limpiar('203[.]0[.]113[.]7[:]443')).toBe('203.0.113.7:443')
    expect(limpiar(`"${HASH}"`)).toBe(HASH)
  })

  it('se reconoce por su forma', () => {
    const casos: [string, ReturnType<typeof tipoDe>][] = [
      ['203.0.113.7', 'direccion'],
      ['203.0.113.7:443', 'direccion'],
      ['malo.example', 'dominio'],
      ['xn--80ak6aa92e.xn--p1ai', 'dominio'],
      ['http://203.0.113.7/a', 'url'],
      ['https://malo.example', 'url'],
      [HASH, 'hash'],
      [HASH.slice(0, 32), 'hash'],
      [HASH.slice(0, 40), 'hash'],
      ['999.1.1.1', undefined],
      ['T1059.001', undefined],
      ['Lateral movement', undefined],
      ['PsExec64.exe', undefined],
      ['', undefined],
    ]
    for (const [valor, tipo] of casos) expect(tipoDe(valor), valor).toBe(tipo)
  })

  it('si no está entero, se mira su servidor o la dirección sin puerto', () => {
    expect(parteDe('https://usuario@malo.example:8080/a?b#c')).toBe('malo.example')
    expect(parteDe('203.0.113.7:443')).toBe('203.0.113.7')
    expect(parteDe('203.0.113.7')).toBeUndefined()
    expect(parteDe(HASH)).toBeUndefined()
  })

  it('sabe cuáles son privadas', () => {
    for (const v of ['192.168.0.4', '10.0.1.5:445', '172.16.0.1', '172.31.255.1', '127.0.0.1', '169.254.1.1', 'http://10.0.0.4/x']) expect(esPrivada(v), v).toBe(true)
    for (const v of ['172.32.0.1', '203.0.113.7', 'malo.example', HASH]) expect(esPrivada(v), v).toBe(false)
  })

  it('se enseña de forma que no se pueda abrir', () => {
    expect(desactivar('https://malo.example/a.php?x=1.2')).toBe('hxxps://malo[.]example/a.php?x=1.2')
    expect(desactivar('203.0.113.7:443')).toBe('203[.]0[.]113[.]7:443')
    expect(desactivar(HASH)).toBe(HASH)
    for (const v of ['https://malo.example/a.php', '203.0.113.7:443', 'malo.example', HASH]) expect(limpiar(desactivar(v))).toBe(v)
  })
})
