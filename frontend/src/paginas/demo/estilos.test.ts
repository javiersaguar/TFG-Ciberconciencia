/// <reference types="node" />
/**
 * `base.css` y `portal.css` fuera del navegador: que los neutros más claros de la pantalla sigan cumpliendo AA en los dos temas, y
 * que el movimiento siga siendo barato, de una sola pasada y desactivable.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

const leer = (ruta: string) => readFileSync(resolve(process.cwd(), ruta), 'utf8')
const portal = leer('src/paginas/demo/portal.css').replace(/\/\*[\s\S]*?\*\//g, '')
const base = leer('src/paginas/demo/base.css')

function tokens(css: string, selector: string): Record<string, string> {
  const inicio = css.indexOf(`${selector} {`)
  if (inicio < 0) throw new Error(`No está el bloque ${selector}`)
  const bloque = css.slice(inicio, css.indexOf('\n}', inicio))
  return Object.fromEntries([...bloque.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\b/gi)].map((m) => [m[1], m[2]]))
}
const raiz = tokens(base, 'html:has(.demo)')
const claro: Record<string, string> = { ...raiz, ...tokens(portal, 'html:has(.demo):not(.dark)') }
const oscuro: Record<string, string> = { ...raiz, ...tokens(base, 'html.dark:has(.demo)') }

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
/** Un color translúcido, ya compuesto sobre su fondo. */
const mezcla = (color: string, fondo: string, parte: number) =>
  '#' + rgb(color).map((v, i) => Math.round(v * parte + rgb(fondo)[i] * (1 - parte)).toString(16).padStart(2, '0')).join('')
const luminancia = (hex: string) => {
  const [r, g, b] = rgb(hex).map((c) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function contraste(a: string, b: string): number {
  const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

describe.each([
  ['claro', claro],
  ['oscuro', oscuro],
])('contraste de la pantalla en el tema %s', (_tema, t) => {
  it.each([
    ['texto', 'fondo'],
    ['texto', 'superficie'],
    ['texto-suave', 'fondo'],
    ['texto-suave', 'superficie'],
    ['texto-suave', 'superficie-alterna'],
    ['sev-critica', 'fondo'],
    ['sev-critica', 'superficie'],
    ['sev-media', 'fondo'],
    ['sobre-intenso', 'acento'],
    ['atacante-texto', 'atacante-fondo'],
    ['atacante-suave', 'atacante-fondo'],
  ])('el texto «%s» se lee sobre «%s»', (texto, fondo) => {
    expect(contraste(t[texto], t[fondo])).toBeGreaterThanOrEqual(4.5)
  })

  it('el nombre y el área se leen también sobre un equipo detectado o en riesgo', () => {
    for (const fondo of [mezcla(t['sev-critica'], t.superficie, 0.07), mezcla(t['sev-media'], t.superficie, 0.12)]) {
      expect(contraste(t.texto, fondo)).toBeGreaterThanOrEqual(4.5)
      expect(contraste(t['texto-suave'], fondo)).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('las barras, los saltos, la ruta y los hitos se distinguen del fondo', () => {
    for (const [trazo, fondo] of [['acento', 'superficie'], ['sev-critica', 'fondo'], ['sev-media', 'fondo'], ['linea-red', 'superficie']]) {
      expect(contraste(t[trazo], t[fondo]), `${trazo} sobre ${fondo}`).toBeGreaterThanOrEqual(3)
    }
  })
})

describe('movimiento de la pantalla', () => {
  it('con movimiento reducido no se mueve nada', () => {
    const reducido = /@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/.exec(portal)![1]
    for (const selector of ['.demo,', '.demo *,', '.demo *::before,', '.demo *::after']) expect(reducido).toContain(selector)
    expect(reducido).toMatch(/animation: none !important/)
    expect(reducido).toMatch(/transition: none !important/)
  })

  it('nada se repite en bucle', () => {
    expect(portal).not.toMatch(/infinite|alternate/)
  })

  it('solo se animan propiedades que no obligan a recolocar la página', () => {
    const permitidas = new Set(['opacity', 'transform', 'clip-path', 'stroke-dashoffset', 'offset-distance'])
    const fotogramas = [...portal.matchAll(/@keyframes [\w-]+ \{([\s\S]*?)\n\}/g)].map((m) => m[1])
    expect(fotogramas.length).toBeGreaterThan(4)
    for (const f of fotogramas) for (const [, propiedad] of f.matchAll(/^\s{4}([\w-]+):/gm)) expect(permitidas).toContain(propiedad)
    const colores = new Set([...permitidas, 'background-color', 'border-color', 'color', 'none'])
    for (const [, valor] of portal.matchAll(/transition:\s*([^;]+);/g)) {
      for (const parte of valor.replace(/\([^()]*(\([^()]*\)[^()]*)*\)/g, '').split(',')) expect(colores).toContain(parte.trim().split(' ')[0])
    }
  })
})
