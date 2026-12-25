import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { renderizarRutas } from '@/pruebas/utilidades'

const panel = () => screen.findByRole('complementary', { name: 'Grupos conocidos' })
const rueda = () => screen.getByRole('region', { name: 'Rueda de técnicas' })
const lista = async () => within(await panel()).getByRole('list', { name: 'Grupos por parecido' })

async function abrir(ruta: string) {
  const usuario = userEvent.setup()
  const { enrutador } = renderizarRutas(ruta)
  await panel()
  return { usuario, enrutador, donde: () => enrutador.state.location.search }
}

describe('a quién se parece', () => {
  it('ordena los grupos por lo que comparten con lo visto, y dice que eso no prueba quién ha sido', async () => {
    await abrir('/inteligencia')
    expect(within(await lista()).getAllByRole('button')[0]).toHaveAccessibleName('1.º APT29, 19 de 38 técnicas vistas')
    expect(within(rueda()).getByRole('status')).toHaveTextContent('APT29 es quien más se parece: usa 19 de las 38 técnicas vistas')
    expect(within(rueda()).getByText(/parecerse no prueba quién ha sido/)).toBeInTheDocument()
  })

  it('en otro momento del ataque el que más se parece es otro', async () => {
    await abrir('/inteligencia?t=07:56:00')
    expect(within(await lista()).getAllByRole('button')[0]).toHaveAccessibleName(/^1\.º Lazarus Group/)
    expect(within(rueda()).getByText(/^La captura imita a APT29/)).toBeInTheDocument()
  })

  it('un grupo abre su ficha; una técnica, la suya; Escape vuelve sobre los pasos', async () => {
    const { usuario, donde } = await abrir('/inteligencia')
    await usuario.click(within(await lista()).getByRole('button', { name: /APT29/ }))
    expect(donde()).toBe('?actor=G0016')
    const ficha = within(await panel())
    expect(ficha.getByRole('heading', { name: 'APT29' })).toBeInTheDocument()
    expect(ficha.getByRole('link', { name: /Su ficha en MITRE/ })).toHaveAttribute('href', 'https://attack.mitre.org/groups/G0016/')
    expect(ficha.getByText(/no las busca ninguna regla\./)).toHaveTextContent('fuera de la red, antes de entrar')

    const [tecnica] = within(ficha.getByRole('heading', { name: 'Lo que comparten' }).closest('section')!).getAllByRole('button')
    const nombre = tecnica.querySelector('.truncate')!.textContent!
    await usuario.click(tecnica)
    expect(within(await panel()).getByRole('heading', { name: nombre })).toBeInTheDocument()
    expect(within(await panel()).getByRole('link', { name: 'Ver en la matriz' })).toHaveAttribute('href', expect.stringMatching(/^\/attack\?.*tecnica=T/))

    await usuario.keyboard('{Escape}')
    await waitFor(() => expect(donde()).toBe('?actor=G0016'))
    await usuario.keyboard('{Escape}')
    await waitFor(() => expect(donde()).toBe(''))
  })

  it('se busca por el alias, y si no hay nadie se puede quitar la búsqueda', async () => {
    const { usuario, donde } = await abrir('/inteligencia?buscar=cozy')
    expect(within(await lista()).getAllByRole('button')).toHaveLength(1)
    const caja = within(await panel()).getByRole('searchbox', { name: 'Buscar un grupo' })
    await usuario.clear(caja)
    await usuario.type(caja, 'zzz')
    expect(await within(await panel()).findByText('Ningún grupo se llama así')).toBeInTheDocument()
    await usuario.click(within(await panel()).getByRole('button', { name: 'Quitar la búsqueda' }))
    expect(donde()).toBe('')
    expect(within(await lista()).getAllByRole('button')).toHaveLength(10)
  })

  it('un grupo o una técnica inventados en la dirección no cuentan', async () => {
    await abrir('/inteligencia?actor=<script>&tecnica=T9999')
    expect(within(await lista()).getAllByRole('button')).toHaveLength(10)
  })
})

describe('qué buscar', () => {
  it('separa lo que hay que mirar a mano de lo que ya vigila una regla', async () => {
    const { usuario, donde } = await abrir('/inteligencia')
    await usuario.click(within(await panel()).getByRole('radio', { name: 'Qué buscar' }))
    expect(donde()).toBe('?ver=buscar')
    const manual = within(await panel()).queryByRole('list', { name: 'Buscar a mano' })
    const vigiladas = within(await panel()).getByRole('list', { name: 'Vigilar las reglas' })
    expect((manual ? within(manual).getAllByRole('button').length : 0) + within(vigiladas).getAllByRole('button').length).toBe(15)
    expect(within(await panel()).getByRole('button', { name: 'Copiar la lista' })).toBeInTheDocument()
  })

  it('a mitad del ataque dice cuáles acabaron saltando', async () => {
    await abrir('/inteligencia?ver=buscar&t=07:58:00')
    expect(within(await panel()).getAllByText(/^Saltó a las \d\d:\d\d:\d\d$/).length).toBeGreaterThan(0)
  })
})
