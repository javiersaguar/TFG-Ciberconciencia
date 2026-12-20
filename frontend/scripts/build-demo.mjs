// Compilar únicamente la pantalla local. No publicar el portal entero desde el mando.
import { build } from 'vite'
import { resolve } from 'node:path'

await build({
  publicDir: false,
  build: {
    outDir: resolve('../data/demo/portal'),
    emptyOutDir: true,
    rolldownOptions: { input: resolve('demo.html') },
  },
})
