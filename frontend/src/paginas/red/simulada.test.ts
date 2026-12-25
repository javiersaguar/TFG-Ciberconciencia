import { HELIOS } from '@/paginas/conciencia/organizaciones/helios'
import type { AccionAplicada } from '@/paginas/conciencia/modelo'

import { analizar, marcasSimuladas, paradosPorMedida, relojEscenario, titularSimulado } from './simulada'
import { vistaSimulada } from './vista'

const AISLAR: AccionAplicada = { clave: 'aislar:pc-mkt', titulo: 'Aislar PC-MKT-07 de la red', efecto: { tipo: 'aislar', activo: 'pc-mkt' }, t: 30 }
const en = (tiempo: number, acciones: AccionAplicada[] = []) => analizar(HELIOS, { tiempo, acciones })
const titular = (tiempo: number, acciones?: AccionAplicada[]) => titularSimulado(HELIOS, en(tiempo, acciones).ev)

describe('el reloj del escenario', () => {
  it('va de paso en paso, a ritmo constante entre dos', () => {
    expect(relojEscenario(HELIOS, 0)).toBe('09:12')
    expect(relojEscenario(HELIOS, 28)).toBe('09:34')
    expect(relojEscenario(HELIOS, 32)).toBe('09:37')
    expect(relojEscenario(HELIOS, 120)).toBe('11:30')
    expect(relojEscenario(HELIOS, 500)).toBe('11:30')
  })
})

describe('el titular', () => {
  it('cuenta lo que tiene el atacante en cada momento', () => {
    expect(titular(0)).toBe('Helios Farmacéutica está en calma')
    expect(titular(30)).toBe('El atacante ha tomado PC-MKT-07')
    expect(titular(62)).toMatch(/^El atacante ha tomado el controlador de dominio y 3 equipos más$/)
    expect(titular(125)).toMatch(/^El atacante ha conseguido \d objetivos$/)
  })
  it('con el primer equipo aislado a tiempo, el ataque queda contenido', () => {
    expect(titular(30, [AISLAR])).toBe('El atacante ya no controla ningún equipo')
    expect(titular(125, [AISLAR])).toBe('Ataque contenido')
  })
})

describe('lo que impide una medida', () => {
  it('volver atrás deshace lo que se aplicó más tarde', () => {
    expect(en(25, [AISLAR]).aplicadas).toEqual([])
    expect(en(30, [AISLAR]).aplicadas).toEqual([AISLAR])
  })
  it('distingue lo que paró la medida de lo que ya no iba a pasar', () => {
    const { ev } = en(120, [AISLAR])
    const parados = paradosPorMedida(ev)
    expect(ev.bloqueados.length).toBeGreaterThan(parados.size)
    for (const { paso, motivo } of ev.bloqueados) {
      if (parados.has(paso.id)) expect(motivo).toBe('PC-MKT-07 está aislado')
      else expect(motivo).not.toBe('PC-MKT-07 está aislado')
    }
    // En la red solo se cortan los primeros: el resto llenaría el plano de líneas que no dicen nada.
    const cortados = vistaSimulada(HELIOS, ev, null, new Set()).saltos.filter((s) => s.tipo === 'cortado')
    expect(cortados.length).toBeGreaterThan(0)
    expect(cortados.every((s) => s.origen === 'pc-mkt')).toBe(true)
  })
  it('las marcas del tiempo dicen qué pasó y qué no', () => {
    const marcas = marcasSimuladas(HELIOS, en(120, [AISLAR]).ev)
    expect(marcas).toHaveLength(HELIOS.pasos.length)
    expect(marcas[0]).toMatchObject({ className: undefined, pista: '09:12 Correo de phishing a Marketing' })
    expect(marcas.find((m) => String(m.pista).includes('PC-MKT-07 está aislado'))).toMatchObject({ className: 'marca-impedida' })
    expect(marcas.at(-1)!.pista).toMatch(/No llegó a pasar: dependía de un paso impedido$/)
  })
})
