import { describe, expect, it } from 'vitest'

import { AMENAZAS } from '@/pruebas/amenazas'
import { ACTIVIDAD_DIA1, ACTIVIDAD_DIA2, DIA1, DIA2, EVIDENCIAS, INCIDENTES } from '@/pruebas/escenarios'

import { situar } from './razonador'
import { acciones, FASES, observado, porFase, type Caso } from './respuesta'

const evidencias = new Map(EVIDENCIAS.map((x) => [x.incidente, x]))
const caso = (e: typeof DIA1, actividad: typeof ACTIVIDAD_DIA1): Caso => ({
  incidentes: INCIDENTES.filter((i) => i.captura === e.captura),
  evidencias,
  red: { escenario: e, punto: situar(e, e.fin), actividad },
})
const dia1 = acciones(caso(DIA1, ACTIVIDAD_DIA1))
const dia2 = acciones(caso(DIA2, ACTIVIDAD_DIA2))
const titulos = (lista: typeof dia1) => lista.map((a) => a.titulo)

describe('acciones para todo un ataque', () => {
  it('empieza por lo que decide el razonador, y deja aparte lo que no hace falta para cortarle el paso', () => {
    expect(titulos(dia2).slice(0, 2)).toEqual(['Aislar NEWYORK', 'Cambiar la contraseña de kmalone'])
    expect(dia2[0]).toMatchObject({ medida: { tipo: 'aislar', valor: 'NEWYORK' }, adicional: false, costeGeneral: true })
    expect(titulos(dia2.filter((a) => a.adicional))).toEqual(['Aislar SCRANTON', 'Aislar UTICA', 'Cambiar la contraseña de dschrute', 'Cambiar la contraseña de mscott'])
    expect(titulos(dia1).slice(0, 2)).toEqual(['Aislar NASHUA', 'Aislar SCRANTON'])
  })

  it('bloquea las direcciones del atacante que se han visto', () => {
    expect(titulos(dia1).filter((t) => t.startsWith('Bloquear'))).toEqual(['Bloquear 192.168.0.4 en el cortafuegos', 'Bloquear 192.168.0.5 en el cortafuegos'])
    expect(titulos(dia2).filter((t) => t.startsWith('Bloquear'))).toEqual(['Bloquear 192.168.0.4 en el cortafuegos'])
  })

  it('no propone cortar SMB hacia el controlador de dominio: dejaría a todos sin iniciar sesión', () => {
    expect(titulos(dia2)).toContain('Cortar WinRM de UTICA a NEWYORK')
    expect(titulos(dia2).filter((t) => t.startsWith('Cortar SMB'))).toEqual([])
    expect(titulos(dia1)).toContain('Cortar SMB y RPC de SCRANTON a NASHUA')
  })

  it('cita mitigaciones que ATT&CK da de verdad para lo que se quiere frenar', () => {
    const FRENA: Record<string, string> = {
      credenciales: 'T1003',
      copias: 'T1486',
      lsass: 'T1003.001',
      uac: 'T1548.002',
      powershell: 'T1059.001',
      smb: 'T1021.002',
      winrm: 'T1021.006',
      fuera: 'T1071',
    }
    const citadas = [...dia1, ...dia2].filter((a) => a.fuente?.nombre.startsWith('MITRE'))
    expect(citadas.length).toBeGreaterThan(8)
    for (const a of citadas) {
      const suya = AMENAZAS.mitigaciones.find((m) => `MITRE ${m.id}` === a.fuente!.nombre)
      expect(suya?.tecnicas, `${a.clave}: ${a.fuente!.nombre}`).toContain(FRENA[a.clave.split('-')[0]])
    }
  })

  it('solo pide cambiar krbtgt si se ha visto copiarla o usarla', () => {
    const krbtgt = dia2.find((a) => a.clave === 'krbtgt')!
    expect(krbtgt.porque[0]).toEqual({ texto: 'NEWYORK: Mimikatz copia la clave krbtgt del dominio', cuando: '08:04:25' })
    expect(krbtgt.fuente?.url).toMatch(/^https:\/\/learn\.microsoft\.com\//)
    expect(dia1.some((a) => a.clave === 'krbtgt')).toBe(false)
  })
})

describe('acciones para un incidente sin mapa de la red', () => {
  const de = (id: string) => acciones({ incidentes: INCIDENTES.filter((i) => i.id.startsWith(id)), evidencias })
  const laterales = INCIDENTES.filter((i) => i.patron === 'P2' && i.cobertura < 1).map((i) => de(i.id))

  it('aísla los dos equipos del salto y corta el servicio con el que entró', () => {
    const conWinrm = laterales.filter((l) => l.some((a) => a.titulo === 'Cortar WinRM de WORKSTATION5 a WORKSTATION6'))
    expect(conWinrm.length).toBeGreaterThan(0)
    for (const lista of laterales) {
      expect(lista.filter((a) => a.titulo.startsWith('Aislar'))).toHaveLength(2)
      expect(lista.filter((a) => a.titulo.startsWith('Cortar'))).toHaveLength(1)
    }
    // Aislado uno de los dos, cortar el camino entre ellos sobra.
    expect(conWinrm[0].find((a) => a.titulo.startsWith('Cortar'))!.sobraCon).toEqual(['aislar-WORKSTATION5', 'aislar-WORKSTATION6'])
  })

  it('si ha borrado su rastro, primero se sacan los registros', () => {
    expect(titulos(de('a69a98e8'))).toEqual([
      'Aislar TFGCIBER',
      'Sacar los registros de TFGCIBER',
      'Cambiar las contraseñas usadas en TFGCIBER',
      'Recuperar los ficheros de TFGCIBER',
      'Proteger la memoria de contraseñas de TFGCIBER',
      'Avisar a quien responde de TFGCIBER',
    ])
  })
})

describe('todos los planes', () => {
  const todos = INCIDENTES.map((i) => acciones({ incidentes: [i], evidencias }))

  it('cada acción lleva su prueba, y ninguna se repite', () => {
    for (const lista of [dia1, dia2, ...todos]) {
      expect(new Set(lista.map((a) => a.clave)).size).toBe(lista.length)
      for (const a of lista) expect(a.porque.length, a.titulo).toBeGreaterThan(0)
    }
  })

  it('siempre hay algo que contener y a quien avisar, con las fases en orden', () => {
    for (const lista of todos) {
      const fases = porFase(lista).map((g) => g.fase)
      expect(fases[0]).toBe('contener')
      expect(fases.at(-1)).toBe('avisar')
      expect(fases).toEqual(FASES.filter((f) => fases.includes(f)))
    }
  })

  it('las fuentes son de MITRE o de Microsoft', () => {
    for (const a of [...dia1, ...dia2, ...todos.flat()]) if (a.fuente) expect(a.fuente.url).toMatch(/^https:\/\/(attack\.mitre\.org\/mitigations\/M\d{4}\/|learn\.microsoft\.com\/)/)
  })
})

it('lo observado de un ataque no repite el mismo hecho de dos incidentes', () => {
  const momentos = observado(caso(DIA2, ACTIVIDAD_DIA2))
  expect(new Set(momentos.map((m) => m.principal.id)).size).toBe(momentos.length)
  expect(momentos.map((m) => m.desde)).toEqual(momentos.map((m) => m.desde).toSorted((a, b) => a - b))
})
