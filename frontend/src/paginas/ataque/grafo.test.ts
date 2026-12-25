import { describe, expect, it } from 'vitest'

import { ACTIVIDAD_DIA1, ACTIVIDAD_DIA2, DIA1, DIA2, EVIDENCIAS } from '@/pruebas/escenarios'

import { construirGrafo, EXTERIOR, type NodoHecho } from './grafo'

const evidencias = new Map(EVIDENCIAS.map((x) => [x.incidente, x]))
const dia2 = construirGrafo(DIA2, ACTIVIDAD_DIA2, evidencias)
const dia1 = construirGrafo(DIA1, ACTIVIDAD_DIA1, evidencias)
const hechos = (g: typeof dia2) => g.nodos.filter((n): n is NodoHecho => n.tipo === 'hecho')

describe('el grafo del ataque', () => {
  it('no tiene piezas repetidas ni relaciones que no lleven a ninguna parte', () => {
    for (const g of [dia1, dia2]) {
      const ids = [...g.nodos, ...g.aristas].map((x) => x.id)
      expect(new Set(ids).size).toBe(ids.length)
      const nodos = new Set(g.nodos.map((n) => n.id))
      expect(g.aristas.filter((a) => !nodos.has(a.origen) || !nodos.has(a.destino))).toEqual([])
      const carriles = new Set([EXTERIOR, ...g.nodos.filter((n) => n.tipo === 'equipo').map((n) => n.titulo)])
      expect(g.nodos.filter((n) => n.tipo !== 'equipo' && !carriles.has(n.carril))).toEqual([])
    }
  })

  it('cuenta el día 2 en orden, de la entrada a lo que podría venir después', () => {
    expect(dia2.hitos.map((h) => h.titulo)).toEqual([
      'UTICA contacta con el atacante',
      'Se usa sdclt para saltarse el control de cuentas',
      'PowerShell descarga código y lo ejecuta',
      'Mimikatz lee las contraseñas guardadas en memoria',
      'Salta de UTICA a NEWYORK',
      'Mimikatz copia la clave krbtgt del dominio',
      'Mimikatz copia la clave krbtgt del dominio',
      'Mimikatz fabrica un acceso falso al dominio',
      'Salta de UTICA a SCRANTON',
      'Se crea la cuenta toby',
      'Lo que podría hacer después',
    ])
    expect(dia2.hitos.map((h) => h.numero)).toEqual(dia2.hitos.map((_, n) => n + 1))
    expect(dia2.hitos.map((h) => h.ms)).toEqual(dia2.hitos.map((h) => h.ms).toSorted((a, b) => a - b))
  })

  it('un hecho que es prueba de dos incidentes aparece una vez y apunta a los dos', () => {
    const enNashua = hechos(dia1).filter((h) => h.titulo === 'Una sesión remota abre la memoria de LSASS')
    expect(enNashua).toHaveLength(1)
    expect(enNashua[0].incidentes).toHaveLength(2)
    expect(dia1.aristas.filter((a) => a.relacion === 'evidencia' && a.origen === enNashua[0].id)).toHaveLength(2)
  })

  it('separa lo observado, lo deducido y lo que es una hipótesis', () => {
    expect(new Set(dia2.nodos.filter((n) => n.tipo === 'incidente').map((n) => n.fundamento))).toEqual(new Set(['inferido']))
    expect(new Set(hechos(dia2).map((n) => n.fundamento))).toEqual(new Set(['observado']))
    const hipotesis = dia2.aristas.filter((a) => a.fundamento === 'hipotesis')
    expect(hipotesis.map((a) => a.relacion)).toEqual(hipotesis.map(() => 'hipotesis'))
    expect(dia2.nodos.filter((n) => n.tipo === 'posible').map((n) => n.carril)).toEqual(['NASHUA', '10.0.1.10'])
  })

  it('un salto sale del programa que lo hizo y llega a lo primero que pasa al otro lado', () => {
    const salto = dia2.aristas.find((a) => a.id === 'conexion-programa-utica-newyork-powershell.exe')!
    expect(dia2.nodos.find((n) => n.id === salto.destino)?.titulo).toBe('Se abre una sesión remota de PowerShell')
    expect(salto.titulo).toBe('WinRM y RPC/DCOM, 11 conexiones')
  })

  it('el tráfico que hace solo Windows con el controlador no se confunde con un salto', () => {
    const programas = dia2.nodos.filter((n) => n.tipo === 'programa').map((n) => n.titulo)
    expect(programas).toEqual(['powershell.exe', 'powershell.exe'])
    expect(dia2.aristas.filter((a) => a.relacion === 'dominio').map((a) => a.destino)).toEqual(['host-newyork', 'host-newyork', 'host-newyork'])
  })
})
