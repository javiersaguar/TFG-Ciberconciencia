import { describe, expect, it } from 'vitest'

import { EVIDENCIAS, evidenciaDe } from '@/pruebas/escenarios'

import { contar, decodificar, interpretar, sinEntidades } from './historia'

const historia = (id: string) => contar(evidenciaDe(id).hechos)

describe('la historia de un incidente', () => {
  it('cuenta con una frase lo que hizo una herramienta aunque le cambien el nombre', () => {
    const [momento] = historia('e29e7a29b586626ae6b4680ad11a5651')
    expect(momento.frase).toBe('Mimikatz copia la clave krbtgt del dominio')
    expect(momento.principal.proceso).toMatch(/m\.exe$/)
    expect(momento.principal.nombreOriginal).toBe('mimikatz.exe')
  })

  it('junta los registros que cuentan lo mismo y separa los que ocurren más tarde', () => {
    expect(historia('f87d452ee61d147fdc67c99124fd2396').map((m) => [m.frase, m.hechos.length])).toEqual([
      ['Se abre una sesión remota de PowerShell', 6],
      ['Se crea la cuenta toby', 2],
    ])
    expect(historia('9aa0ad4a43e47e83eba4928f1959ead3').map((m) => m.hechos.length)).toEqual([3, 9])
  })

  it('no pierde ni desordena ninguna prueba', () => {
    for (const e of EVIDENCIAS) {
      const momentos = contar(e.hechos)
      expect(momentos.flatMap((m) => m.hechos).length).toBe(e.hechos.length)
      expect(momentos.map((m) => m.desde)).toEqual(momentos.map((m) => m.desde).sort((a, b) => a - b))
    }
  })

  it('nunca deja una ruta ni una frase vacía en el titular', () => {
    for (const h of EVIDENCIAS.flatMap((e) => e.hechos)) {
      const { frase } = interpretar(h)
      expect(frase).not.toMatch(/\\|undefined|\s$|\s{2}/)
    }
  })
})

describe('el texto de las órdenes', () => {
  it('deshace los signos escapados', () => {
    expect(sinEntidades('net.exe user /add toby pamBeesly&lt;3')).toBe('net.exe user /add toby pamBeesly<3')
  })

  it('lee una orden codificada, también si se guardó cortada', () => {
    const utf16 = [...'whoami /groups'].map((c) => `${c}\0`).join('')
    expect(decodificar(`powershell -noP -enc ${btoa(utf16)}`)).toBe('whoami /groups')
    expect(decodificar(`powershell -noP -enc ${btoa(utf16).slice(0, 26)}`)).toBe('whoami /g')
    expect(decodificar('whoami /groups')).toBeUndefined()
  })
})
