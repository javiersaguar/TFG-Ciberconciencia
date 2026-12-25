import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { renderizarRutas } from '@/pruebas/utilidades'

async function abrir(ruta = '/informes') {
  const usuario = userEvent.setup()
  const { enrutador } = renderizarRutas(ruta)
  return { usuario, donde: () => enrutador.state.location.search, informe: await screen.findByRole('article') }
}

const filas = () => screen.getAllByRole('link').filter((a) => a.getAttribute('href')?.startsWith('/informes?') && a.closest('li'))

describe('los informes', () => {
  it('abre el más reciente y agrupa los demás por el grupo del que hablan', async () => {
    const { informe } = await abrir()
    expect(filas()).toHaveLength(15)
    for (const titulo of ['APT29', 'Otros grupos', 'Sin grupo en ATT&CK']) expect(screen.getByRole('heading', { name: new RegExp(`^${titulo.replace('&', '&')}`) })).toBeInTheDocument()
    expect(within(informe).getByText('Hay reglas para todo lo que ocurre dentro de la red')).toBeInTheDocument()
    expect(within(informe).getByRole('heading', { name: /^Fuera de la red/ })).toBeInTheDocument()
  })

  it('cada técnica lleva a la matriz, el grupo a su ficha y el botón al original', async () => {
    const { informe } = await abrir('/informes?id=MS-2021-03-04')
    expect(within(informe).getByText('Ninguna regla busca «Encrypted Channel»')).toBeInTheDocument()
    expect(within(informe).getByRole('link', { name: /Encrypted Channel/ })).toHaveAttribute('href', '/attack?tecnica=T1573')
    expect(within(informe).getByRole('link', { name: 'APT29' })).toHaveAttribute('href', '/inteligencia?actor=G0016')
    const original = within(informe).getByRole('link', { name: 'Leer el original' })
    expect(original).toHaveAttribute('href', expect.stringMatching(/^https:\/\/www\.microsoft\.com\//))
    expect(original).toHaveAttribute('rel', 'noopener noreferrer')
    expect(within(informe).getByText(/las frases suman los 6 informes sobre APT29/)).toBeInTheDocument()
  })

  it('se filtra por lo que no vería nadie y por texto, y se pueden quitar los filtros', async () => {
    const { usuario, donde } = await abrir()
    await usuario.click(screen.getByRole('radio', { name: /^Con huecos/ }))
    expect(donde()).toBe('?ver=con_huecos')
    expect(filas()).toHaveLength(2)
    await usuario.type(screen.getByRole('searchbox', { name: 'Buscar informes' }), 'zzz')
    expect(screen.getByText('Ningún informe coincide')).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Quitar filtros' }))
    expect(donde()).toBe('')
    expect(filas()).toHaveLength(15)
  })

  it('un informe inventado en la dirección abre el primero', async () => {
    const { informe } = await abrir('/informes?id=<script>')
    expect(within(informe).getByRole('heading', { level: 2 })).toBeInTheDocument()
  })
})
