import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { renderizarRutas } from '@/pruebas/utilidades'

const secuencia = () => screen.findByRole('group', { name: 'Secuencia del ataque' })

describe('la página del grafo', () => {
  it('recorre el ataque paso a paso', async () => {
    const usuario = userEvent.setup()
    renderizarRutas('/ataque')
    const panel = await secuencia()
    expect(within(panel).getAllByRole('listitem')).toHaveLength(11)
    await usuario.click(within(panel).getByRole('button', { name: 'Paso siguiente' }))
    await usuario.click(within(panel).getByRole('button', { name: 'Paso siguiente' }))
    const actual = within(panel).getByRole('button', { current: 'step' })
    expect(actual).toHaveTextContent('Se usa sdclt para saltarse el control de cuentas')
    expect(actual).toHaveTextContent('Con la cuenta dschrute.')
    await usuario.click(within(panel).getByRole('button', { name: 'Ver todo' }))
    expect(within(panel).queryByRole('button', { current: 'step' })).not.toBeInTheDocument()
  })

  it('empieza en el paso del momento que trae la URL', async () => {
    renderizarRutas('/ataque?t=08:03:00')
    expect(within(await secuencia()).getByRole('button', { current: 'step' })).toHaveTextContent('Salta de UTICA a NEWYORK')
  })

  it('la lista de elementos lleva al detalle, y Esc vuelve a los pasos', async () => {
    const usuario = userEvent.setup()
    renderizarRutas('/ataque?caso=dia1')
    await usuario.click(within(await secuencia()).getByRole('radio', { name: /^Elementos/ }))
    await usuario.click(screen.getByRole('button', { name: 'PsExec64.exe en SCRANTON' }))
    const detalle = screen.getByRole('region', { name: 'Detalle' })
    expect(within(detalle).getByRole('heading', { level: 2, name: 'PsExec64.exe' })).toBeInTheDocument()
    expect(detalle).toHaveTextContent('RPC/DCOM, puerto 135: 5 conexiones')
    expect(within(detalle).getByRole('button', { name: 'Movimiento lateral de SCRANTON a NASHUA' })).toBeInTheDocument()
    expect(within(detalle).getByRole('button', { name: 'Volver' })).toHaveFocus()
    await usuario.keyboard('{Escape}')
    expect(within(await secuencia()).getByRole('button', { name: 'PsExec64.exe en SCRANTON' })).toHaveFocus()
  })

  it('un incidente de la URL deja solo sus pasos, con su número en todo el ataque', async () => {
    renderizarRutas('/ataque?incidente=ce92a0d6cd9658e6eca16b01c92b2cdb')
    const pasos = within(await secuencia()).getAllByRole('listitem')
    expect(pasos.map((p) => p.textContent)).toEqual([expect.stringMatching(/^5Salta de UTICA a NEWYORK/), expect.stringMatching(/^7Mimikatz copia la clave krbtgt/)])
  })

  it('una selección que no existe se ignora', async () => {
    renderizarRutas('/ataque?sel=<script>')
    expect(await secuencia()).toBeInTheDocument()
  })
})
