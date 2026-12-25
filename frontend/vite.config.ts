import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/ · https://vitest.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    // La API de lectura (FastAPI): `uvicorn api.main:app --port 8000`. Si no está levantada, el portal usa su copia de
    // los datos. Para apuntar a otra: `TFG_API=http://127.0.0.1:8001 npm run dev`.
    proxy: {
      '/api': process.env.TFG_API ?? 'http://127.0.0.1:8000',
    },
  },
  build: {
    sourcemap: false,
    chunkSizeWarningLimit: 700,
    rolldownOptions: {
      output: {
        // Proveedores estables (cacheables entre despliegues) separados del código de la aplicación, y cada biblioteca
        // grande en su grupo: una página solo descarga las que usa.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules\/(react|react-dom|scheduler|react-router|use-sync-external-store)\//, priority: 40 },
            { name: 'consultas', test: /node_modules\/@tanstack\//, priority: 40 },
            // Las utilidades de clases las usan todos los componentes: sin este grupo acaban dentro del de una biblioteca
            // grande (los grupos arrastran las dependencias de sus módulos) y cualquier botón obligaba a descargarla.
            { name: 'utilidades', test: /node_modules\/(clsx|tailwind-merge|class-variance-authority)\//, priority: 35 },
            // Solo la base de Lucide, sin iconos: si no, los de muchas páginas se juntan en un fichero que la portada
            // descarga entero.
            { name: 'iconos-base', test: /node_modules\/lucide-react\/dist\/esm\/(createLucideIcon|Icon|context|defaultAttributes|shared\/)/, priority: 35 },
            { name: 'geografia', test: /node_modules\/(d3-geo|d3-array|internmap|topojson-client)\//, priority: 30 },
            // three.js y React Three Fiber, para las vistas en 3D. Va antes que `flujo` porque R3F trae su propia copia de
            // zustand dentro de @react-three/fiber.
            { name: 'tresd', test: /node_modules\/(three|@react-three|its-fine|suspend-react|react-use-measure)\//, priority: 25 },
            { name: 'flujo', test: /node_modules\/(@xyflow|d3-[a-z]+|classcat|zustand)\//, priority: 20 },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/pruebas/configuracion.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
    // El primer test de una página espera a que se descargue: con toda la batería en paralelo son varios segundos.
    testTimeout: 30_000,
    // Con un proceso por núcleo, los tests que montan una página entera se quedan sin CPU y agotan la espera.
    maxWorkers: 8,
    restoreMocks: true,
    unstubGlobals: true,
  },
})
