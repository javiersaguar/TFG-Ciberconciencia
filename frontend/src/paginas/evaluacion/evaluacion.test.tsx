import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { renderizarRutas } from '@/pruebas/utilidades'

import { VISTAS } from './preguntas'

const titulo = (nombre: RegExp) => screen.findByRole('heading', { level: 2, name: nombre })

describe('página de evaluación', () => {
  it('empieza por la detección y deja a la vista las seis preguntas con su cifra', async () => {
    renderizarRutas('/evaluacion')
    await titulo(/13 de las 51 acciones/)
    const lista = screen.getByRole('navigation', { name: 'Qué se ha medido' })
    expect(within(lista).getAllByRole('link')).toHaveLength(6)
    expect(within(lista).getByRole('link', { name: /¿Acierta al formar incidentes\?/ })).toHaveTextContent('53 de 69')
    expect(within(lista).getByRole('link', { name: /¿Explica cómo llegó el atacante\?/ })).toHaveTextContent('7 de 10')
  })

  it('elegir un punto de la cadena explica qué se pierde ahí', async () => {
    renderizarRutas('/evaluacion?ver=deteccion')
    const cadena = await screen.findByRole('group', { name: 'De la acción al incidente' })
    const alerta = within(cadena).getByRole('button', { name: /Dan alerta/ })
    await userEvent.click(alerta)
    expect(alerta).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText(/Hay 36 que están guardadas/)).toBeInTheDocument()
  })

  it('cada acción del ejercicio abre su ficha, con qué se buscaba y a dónde seguir', async () => {
    renderizarRutas('/evaluacion')
    const mapa = await screen.findByRole('toolbar', { name: 'Acciones del ejercicio de APT29' })
    expect(within(mapa).getAllByRole('button')).toHaveLength(140)
    await userEvent.click(within(mapa).getByRole('button', { name: /^3\.B\.1,.*En un incidente/ }))
    const ficha = await screen.findByRole('dialog')
    expect(ficha).toHaveTextContent('Acción 3.B.1')
    expect(within(ficha).getByRole('link', { name: /Cronología/ })).toHaveAttribute('href', expect.stringMatching(/^\/cronologia\?caso=dia1&desde=/))
    expect(within(ficha).getByRole('link', { name: 'Técnica' })).toHaveAttribute('href', expect.stringMatching(/^\/attack\?caso=dia1&tecnica=T/))
  })

  it('enseña el 0,995 del detector de anomalías junto a su control de 0,941 y dice con cuántas ventanas', async () => {
    renderizarRutas('/evaluacion?ver=modelos')
    const ml1 = await screen.findByRole('region', { name: 'Detectar actividad rara' })
    expect(ml1).toHaveAttribute('aria-labelledby', 'titulo-ml1')
    expect(ml1).toHaveTextContent(/0,995/)
    expect(ml1).toHaveTextContent(/contar los eventos ya da 0,941/)
    expect(ml1).toHaveTextContent(/28 ventanas, 15 con ataque/)
    await userEvent.click(within(ml1).getByText('Las siete pruebas'))
    expect(within(within(ml1).getByRole('table')).getAllByRole('row')).toHaveLength(8)
  })

  it('dice que añadir el detector de anomalías a las reglas da más avisos y ningún hallazgo', async () => {
    renderizarRutas('/evaluacion?ver=modelos')
    const anade = await screen.findByRole('region', { name: 'Lo que añade a las reglas' })
    expect(anade).toHaveTextContent('avisan en las 4 ventanas con ataque y en 3 de las 65 normales. Con el detector son las mismas 4, y 58 normales.')
    expect(anade).toHaveTextContent('ve 2 ventanas más del segundo día de APT29, y marca 56 normales de más')
  })

  it('no da por demostrada la mejora al ordenar incidentes, y dice cuándo es mejor el nivel', async () => {
    renderizarRutas('/evaluacion?ver=prioridad')
    await titulo(/En las primeras filas gana el nivel/)
    expect(screen.getByRole('region', { name: 'Las primeras filas' })).toHaveTextContent('el nivel enseña más en 6 de 8 casos')
    expect(screen.getByText(/La ventaja no está demostrada/)).toBeInTheDocument()
    expect(screen.getByText(/puede ser casualidad/)).toHaveTextContent('−0,13 a +0,27')
  })

  it('dice cuánto tarda en verse una alerta y deja mirar la cola en cada momento', async () => {
    renderizarRutas('/evaluacion?ver=ritmo')
    await titulo(/se puede ver a los 1,9 segundos/)
    const espera = screen.getByRole('region', { name: 'Lo que tarda en verse cada alerta' })
    const momento = within(espera).getByRole('slider', { name: 'Momento de la captura' })
    // Empieza donde la cola es más larga
    expect(momento).toHaveAttribute('aria-valuetext', '08:02:46: 18.863 eventos en cola. La alerta más lenta de ese momento tardó 21,1 s.')
    await userEvent.click(within(espera).getByRole('radio', { name: 'Día 1' }))
    expect(within(espera).getByRole('slider')).toHaveAttribute('aria-valuetext', expect.stringMatching(/^03:19:\d\d: 17\.661 eventos en cola/))
    expect(screen.getByRole('region', { name: 'Por qué se forma la cola' })).toHaveTextContent(/pasan de 25\.000.*Admiten seis detectores836.*Llegan en el peor minuto1203/)
  })

  it('dice lo que cuestan los modelos', async () => {
    renderizarRutas('/evaluacion?ver=modelos')
    expect(await screen.findByRole('region', { name: 'Lo que cuestan' })).toHaveTextContent(/137 frases: 0,75 s y 2,2 GB/)
  })

  it.each(VISTAS)('la respuesta «%s» dice qué falta por medir', async (vista) => {
    renderizarRutas(`/evaluacion?ver=${vista}`)
    expect(await screen.findByText('Falta por medir.')).toBeInTheDocument()
  })

  it('una vista que no existe enseña la primera', async () => {
    renderizarRutas('/evaluacion?ver=otra')
    await titulo(/13 de las 51/)
  })
})
