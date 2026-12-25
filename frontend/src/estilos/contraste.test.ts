/// <reference types="node" />
/**
 * Contraste WCAG 2.x de los dos temas, COMPROBADO y no a ojo: lee los tokens de `globales.css` (`:root` para el claro,
 * `:root` + `.dark` para el oscuro) y mide cada par que el portal usa de verdad: 4,5:1 en los textos y 3:1 en los
 * trazos y en los bordes que hay que ver para saber dónde pulsar.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

const css = readFileSync(resolve(process.cwd(), 'src/estilos/globales.css'), 'utf8')

function tokens(selector: string): Record<string, string> {
  const inicio = css.indexOf(`\n${selector} {`)
  if (inicio < 0) throw new Error(`No está el bloque ${selector}`)
  const bloque = css.slice(inicio, css.indexOf('\n}', inicio))
  return Object.fromEntries([...bloque.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\b/gi)].map((m) => [m[1], m[2].toLowerCase()]))
}
const claro = tokens(':root')
const oscuro = { ...claro, ...tokens('.dark') }

const luminancia = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function contraste(a: string, b: string): number {
  const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

type Par = [delante: string, detras: string]
const cruza = (delante: string[], detras: string[]): Par[] => delante.flatMap((a) => detras.map((b): Par => [a, b]))
const SEVERIDAD = ['sev-info', 'sev-baja', 'sev-media', 'sev-alta', 'sev-critica']
const ESTADOS = ['ok', 'aviso', 'peligro']

const TEXTOS: Par[] = [
  ...cruza(['texto', 'texto-suave', 'acento'], ['fondo', 'superficie', 'superficie-alterna', 'lateral']),
  ...cruza(['texto', 'texto-suave'], ['lienzo', 'superficie-hundida']),
  ['primario', 'superficie'],
  ...cruza(['texto', 'acento', 'acento-fuerte'], ['acento-suave']),
  ...cruza(['sobre-acento'], ['acento', 'acento-fuerte']),
  ...cruza([...ESTADOS, ...SEVERIDAD], ['fondo', 'superficie']),
  ...ESTADOS.flatMap((e): Par[] => [[e, `${e}-suave`], ['texto', `${e}-suave`]]),
  ...cruza(['sobre-intenso'], ['sev-critica', 'sev-alta', 'sev-media', 'ok']),
  // La cuadrícula de cantidades: el texto normal hasta el cuarto escalón y el inverso en el último.
  ...cruza(['texto'], ['calor-1', 'calor-2', 'calor-3', 'calor-4']),
  ['sobre-acento', 'calor-5'],
  ...cruza(['texto'], ['estado-riesgo', 'estado-comprometido', 'estado-aislado', 'estado-protegido']),
  ...cruza(['atacante-texto', 'atacante-suave'], ['atacante-fondo']),
  ['fam-ambar-texto', 'fam-ambar-fondo'],
]
const TRAZOS: Par[] = [
  ...cruza(['linea-red', 'linea-bloqueada', 'acento', ...SEVERIDAD], ['lienzo']),
  ...cruza(['fund-observado', 'fund-inferido', 'fund-hipotesis'], ['lienzo', 'superficie']),
  ...cruza([1, 2, 3, 4, 5, 6].map((n) => `chart-${n}`), ['superficie']),
  ...cruza(['acento', 'borde-fuerte'], ['fondo', 'superficie']),
]

describe.each([
  ['claro', claro],
  ['oscuro', oscuro],
])('contraste del tema %s', (_tema, t) => {
  it.each(TEXTOS)('el texto «%s» se lee sobre «%s»', (texto, fondo) => {
    expect(contraste(t[texto], t[fondo])).toBeGreaterThanOrEqual(4.5)
  })
  it.each(TRAZOS)('«%s» se distingue sobre «%s»', (trazo, fondo) => {
    expect(contraste(t[trazo], t[fondo])).toBeGreaterThanOrEqual(3)
  })
  it('los escalones de la cuadrícula van de menos a más', () => {
    const contra = [1, 2, 3, 4, 5].map((n) => contraste(t[`calor-${n}`], t.superficie))
    expect(contra).toEqual(contra.toSorted((a, b) => a - b))
  })
})

it('el tema oscuro redefine todos los colores, y ninguno es blanco o negro puro', () => {
  // La tarjeta del atacante es oscura en los dos temas: lo que va escrito en ella no cambia.
  const propios = Object.keys(claro).filter((k) => !k.startsWith('atacante-'))
  expect(Object.keys(tokens('.dark'))).toEqual(expect.arrayContaining(propios))
  for (const color of [...Object.values(claro), ...Object.values(oscuro)]) expect(['#ffffff', '#000000']).not.toContain(color)
})
