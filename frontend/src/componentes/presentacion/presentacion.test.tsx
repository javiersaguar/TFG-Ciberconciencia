import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import dia1 from '@/api/datos/actividad-apt29-day1.json'
import evaluacion from '@/api/datos/evaluacion.json'
import resumen from '@/api/datos/resumen.json'
import { buscarComandos, comandosBase } from '@/componentes/shell/comandos'
import { APARTADOS } from '@/componentes/shell/navegacion'
import { recomendar } from '@/dominio/plan'
import { situar } from '@/dominio/razonador'
import { miles } from '@/dominio/texto'
import { DIA1, DIA2, hora } from '@/pruebas/escenarios'
import { renderizarRutas } from '@/pruebas/utilidades'

import { CIFRAS, pasoDeUrl, PASOS, rutaDePaso } from './guion'

describe('el guion', () => {
  it('va del problema a la evaluación, y cada paso lleva a una sección que existe', () => {
    expect([PASOS[0].id, PASOS[PASOS.length - 1].id]).toEqual(['problema', 'evaluacion'])
    const rutas = APARTADOS.map((a) => a.ruta)
    for (const p of PASOS) expect(rutas, p.id).toContain(p.ruta.split('?')[0])
  })

  it('sus cifras son las de los datos', () => {
    const porRegla = new Map<string, unknown[]>()
    for (const a of dia1.alerts) porRegla.set(dia1.rules[a.rule].title, [...(porRegla.get(dia1.rules[a.rule].title) ?? []), a])
    const [regla, suyas] = [...porRegla].toSorted((a, b) => b[1].length - a[1].length)[0]
    const salto = dia1.connections.find((c) => c.service === 'WinRM' && c.source.startsWith('SCRANTON') && c.target.startsWith('NASHUA'))!
    expect(CIFRAS.dia1).toEqual({
      alertas: dia1.alerts.length,
      minutos: Math.floor((DIA1.fin - DIA1.inicio) / 60_000),
      regla,
      deEsaRegla: suyas.length,
      parte: Math.round((suyas.length / dia1.alerts.length) * 100),
      salto: salto.at.slice(11, 19),
    })
    expect(CIFRAS.todo).toEqual({ alertas: resumen.alerts, incidentes: resumen.incidents, correctos: evaluacion.campanas.total.correctas })
    expect(evaluacion.campanas.total.campanas).toBe(resumen.incidents)
  })

  it('en el momento del día 2 que enseña, lo mínimo es aislar ese equipo', () => {
    const { minimo } = recomendar(DIA2, situar(DIA2, hora(CIFRAS.dia2.momento), {}))
    expect(minimo.medidas).toEqual([{ tipo: 'aislar', valor: CIFRAS.dia2.equipo }])
  })

  it('los textos no dicen ningún otro número', () => {
    const { dia1: uno, dia2, todo } = CIFRAS
    // «NIST SP 800-61» es el nombre de una norma.
    const admitidos = [uno.alertas, uno.minutos, uno.deEsaRegla, uno.parte, uno.salto, miles(todo.alertas), todo.incidentes, todo.correctos, dia2.momento, 800, 61].map(String)
    for (const p of PASOS) {
      // No cuentan los dígitos pegados a letras (APT29, D3FEND).
      for (const n of `${p.titulo} ${p.texto}`.match(/(?<![A-Za-z\d])(?:\d{1,2}:\d{2}:\d{2}|\d[\d.,]*\d|\d)(?![A-Za-z])/g) ?? []) expect(admitidos, `«${n}» en el paso «${p.id}»`).toContain(n)
    }
  })

  it('el parámetro de la URL se valida', () => {
    expect(pasoDeUrl('1', 8)).toBe(1)
    expect(pasoDeUrl('8', 8)).toBe(8)
    for (const malo of [null, '0', '9', '-1', '1e1', '<img onerror=alert(1)>', '']) expect(pasoDeUrl(malo, 8)).toBeNull()
  })

  it('la ruta de un paso conserva su propia consulta y añade la presentación', () => {
    expect(rutaDePaso(PASOS[0], 1)).toBe('/?caso=dia1&presentacion=1')
  })

  it('se puede empezar desde Ctrl+K', () => {
    expect(buscarComandos(comandosBase(), 'presentacion')[0]).toMatchObject({ tipo: 'accion', accion: 'presentacion' })
  })
})

describe('la presentación en el portal', () => {
  const tarjeta = () => screen.findByRole('region', { name: 'Presentación' })
  const enElPaso = (n: number) => screen.findByText(`Paso ${n} de ${PASOS.length}`)

  it('avanza con la flecha y con el botón, retrocede y sale con Esc', async () => {
    const usuario = userEvent.setup()
    const { enrutador } = renderizarRutas('/?presentacion=1')
    expect(within(await tarjeta()).getByRole('heading', { name: PASOS[0].titulo })).toBeInTheDocument()
    // La tarjeta habla del día 1, así que la página también tiene que enseñarlo.
    await waitFor(() => expect(enrutador.state.location.search).toBe('?caso=dia1&presentacion=1'))

    await usuario.keyboard('{ArrowRight}')
    await waitFor(() => expect(enrutador.state.location.pathname).toBe('/cronologia'))
    expect(enrutador.state.location.search).toBe('?caso=dia1&presentacion=2')
    // la dirección cambia antes de que la tarjeta se vuelva a pintar
    await enElPaso(2)
    await usuario.click(within(await tarjeta()).getByRole('button', { name: 'Siguiente' }))
    await waitFor(() => expect(enrutador.state.location.pathname).toBe('/ataque'))
    await enElPaso(3)
    await usuario.keyboard('{ArrowLeft}')
    await enElPaso(2)
    await usuario.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Presentación' })).not.toBeInTheDocument())
    expect(enrutador.state.location.pathname + enrutador.state.location.search).toBe('/cronologia?caso=dia1')
    // recorre tres páginas enteras, la del grafo de ataque entre ellas
  }, 15_000)

  it('el resalte pasa a la pieza que sustituye a la que se vio primero, como al llegar los datos', async () => {
    renderizarRutas('/?presentacion=1')
    const resaltadas = () => [...document.querySelectorAll('.presentacion-foco')]
    await waitFor(() => expect(resaltadas()).toHaveLength(1), { timeout: 8000 })
    const [primera] = resaltadas()
    const otra = primera.cloneNode(true) as Element
    otra.classList.remove('presentacion-foco')
    primera.before(otra)
    await waitFor(() => expect(resaltadas()).toEqual([otra]))
    otra.remove()
    await waitFor(() => expect(resaltadas()).toEqual([primera]))
  }, 15_000)

  it('un número de paso escrito en cualquier página lleva a la suya', async () => {
    const { enrutador } = renderizarRutas('/?presentacion=4')
    await waitFor(() => expect(enrutador.state.location.pathname).toBe('/incidentes'))
    expect(enrutador.state.location.search).toBe('?presentacion=4')
  })

  it('un paso que no existe no la abre', async () => {
    renderizarRutas('/?presentacion=99')
    await screen.findByRole('heading', { name: 'Resumen', level: 1 })
    expect(screen.queryByRole('region', { name: 'Presentación' })).not.toBeInTheDocument()
  })

  it('en el paso del Copiloto abre el panel con una pregunta escrita', async () => {
    renderizarRutas(`/incidentes?presentacion=${PASOS.findIndex((p) => p.accion === 'abrir-copiloto') + 1}`)
    await tarjeta()
    const panel = await screen.findByRole('complementary', { name: 'Copiloto' })
    expect(await within(panel).findByRole('textbox', {}, { timeout: 8000 })).toHaveValue('¿Qué debería vigilar?')
  }, 15_000)
})
