import { type Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

/** Unter file:// sind ES-Module gesperrt. Deshalb: ein klassisches Skript statt type="module". */
const klassischesSkript = (): Plugin => ({
  name: 'klassisches-skript', enforce: 'post',
  transformIndexHtml: (html) => html.replace(/<script type="module" crossorigin/g, '<script defer').replace(/<link rel="stylesheet" crossorigin/g, '<link rel="stylesheet"'),
})

export default defineConfig(({ mode }) => {
  const lokal = mode === 'lokal'
  return {
    base: './',
    define: { __LOKAL__: JSON.stringify(lokal) },
    publicDir: 'public',
    plugins: [
      react(),
      ...(lokal ? [klassischesSkript()] : []),
      ...(mode === 'pages' ? [VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['symbol.svg', 'audio/*.bin'],
        manifest: {
          name: 'ASÜ-Trainer', short_name: 'ASÜ-Trainer', lang: 'de', display: 'standalone', start_url: './', scope: './',
          description: 'Atemschutzüberwachung üben. Nur für die Ausbildung, nicht für echte Einsätze.',
          background_color: '#0a0a18', theme_color: '#0a0a18',
          icons: [{ src: 'symbol.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
        },
        workbox: { globPatterns: ['**/*.{js,css,html,svg,woff2,bin}'], maximumFileSizeToCacheInBytes: 8_000_000 },
      })] : []),
    ],
    build: {
      outDir: lokal ? 'dist/lokal' : 'dist/pages',
      emptyOutDir: true,
      assetsInlineLimit: lokal ? 10_000_000 : 0,
      modulePreload: false,
      chunkSizeWarningLimit: 900,
      rollupOptions: lokal ? { output: { format: 'iife' as const } } : {},
    },
    test: { include: ['tests/**/*.test.ts'] },
  }
})
