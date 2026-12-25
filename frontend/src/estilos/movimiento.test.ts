/// <reference types="node" />
/** El movimiento del portal: barato, breve y desactivable. */
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

const RAIZ = resolve(process.cwd(), 'src')
const sinComentarios = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '')

/** Las hojas de estilo del portal. La de `/demo` tiene sus propias pruebas. */
const hojas = readdirSync(RAIZ, { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('.css') && !f.includes('demo'))
  .map((f) => ({ f, css: sinComentarios(readFileSync(join(RAIZ, f), 'utf8')) }))

/** Bloques `selector { … }` de primer nivel que declaran una animación, y los que la quitan con movimiento reducido. */
const animadas = (css: string) =>
  [...css.matchAll(/^(\.[^{@]+?)\s*\{([^}]*)\}/gm)].filter(([, , cuerpo]) => /\banimation:\s*(?!none)/.test(cuerpo)).flatMap(([, s]) => s.split(',').map((x) => x.trim()))
const reducido = (css: string) => [...css.matchAll(/@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/g)].map((m) => m[1]).join('\n')

describe.each(hojas)('el movimiento de $f', ({ css }) => {
  it('se quita entero con movimiento reducido', () => {
    const quitadas = reducido(css)
    for (const selector of animadas(css)) expect(quitadas, selector).toContain(selector)
  })

  it('solo anima propiedades que no obligan a recolocar la página', () => {
    const permitidas = ['opacity', 'transform', 'clip-path', 'stroke-dashoffset', 'outline-color']
    for (const [, cuerpo] of css.matchAll(/@keyframes [\w-]+ \{([\s\S]*?)\n\}/g)) for (const [, propiedad] of cuerpo.matchAll(/^\s+([\w-]+):/gm)) expect(permitidas).toContain(propiedad)
    expect(css).not.toMatch(/transition:\s*all/)
  })

  it('no hay entradas lentas al empezar ni nada que aparezca de la nada', () => {
    expect(css).not.toMatch(/\bease-in\b(?!-)/)
    expect(css).not.toMatch(/scale\(0\)/)
  })
})

it('ningún componente anima «todas» las propiedades', () => {
  const culpables = readdirSync(RAIZ, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.tsx') && !/demo|conciencia|grafo|componentes.ui/.test(f))
    .filter((f) => /\btransition-all\b|transition:\s*'all/.test(readFileSync(join(RAIZ, f), 'utf8')))
  expect(culpables).toEqual([])
})
