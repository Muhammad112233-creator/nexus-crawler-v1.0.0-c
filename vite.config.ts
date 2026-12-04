import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { buildCsp } from './src/lib/csp.ts'

/**
 * Injects a Content-Security-Policy <meta> tag into the PRODUCTION build only.
 * The dev server is left untouched because Vite's React refresh preamble is inline.
 */
function cspPlugin(): Plugin {
  return {
    name: 'nexus-csp',
    apply: 'build',
    transformIndexHtml(html) {
      return {
        html,
        tags: [
          {
            tag: 'meta',
            attrs: { 'http-equiv': 'Content-Security-Policy', content: buildCsp() },
            injectTo: 'head-prepend',
          },
        ],
      }
    },
  }
}

export default defineConfig({
  // Relative base lets the same build work on GitHub Pages (project sites live in a
  // sub-path), Cloudflare Pages and a local static server. Override with VITE_BASE if needed.
  base: process.env.VITE_BASE ?? './',
  plugins: [react(), tailwindcss(), cspPlugin()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 700,
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
    restoreMocks: true,
  },
})
