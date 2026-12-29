import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'
import island from './island.json' with { type: 'json' }
import { en } from './src/i18n/en.ts'

const base = process.env.BASE_PATH ?? new URL(island.address).pathname
// index.html and src/config.ts read it from here
process.env.VITE_PHOTO_URL ??= island.photos

export default defineConfig(({ mode }) => {
  const photos = loadEnv(mode, import.meta.dirname, 'VITE_').VITE_PHOTO_URL ?? ''
  return {
  base,
  plugins: [
    react(),
    {
      name: 'island',
      transformIndexHtml: { order: 'pre', handler: (html) => html.replaceAll('%APP_NAME%', en.app).replaceAll('%APP_TAGLINE%', en.tagline) },
    },
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: null,
      manifest: {
        id: base,
        name: en.app,
        short_name: 'Last Trees',
        description: en.tagline,
        lang: 'en',
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color: '#06576a',
        theme_color: '#06576a',
        categories: ['education', 'utilities'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icons/icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
        shortcuts: [{ name: 'Add a tree', url: `${base}add` }],
      },
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,woff2,svg,wasm}', 'icons/icon-192.png', 'map/*.json', 'data/islands.json'],
        maximumFileSizeToCacheInBytes: 3_000_000,
        navigateFallback: `${base}index.html`,
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.endsWith('/data/trees.json'),
            handler: 'NetworkFirst',
            options: { cacheName: 'register', networkTimeoutSeconds: 4 },
          },
          {
            urlPattern: new RegExp(`^${photos.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/photos/`),
            handler: 'CacheFirst',
            options: {
              cacheName: 'photos',
              // they come from another address, and only an open answer can be kept
              fetchOptions: { mode: 'cors', credentials: 'omit' },
              expiration: { maxEntries: 300, purgeOnQuotaError: true },
            },
          },
        ],
      },
    }),
  ],
  worker: { format: 'es' },
  build: {
    outDir: process.env.OUT_DIR ?? 'dist',
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
  },
  test: { include: ['tests/unit/**/*.test.ts'], env: { VITE_DHIVEHI: 'on' } },
  }
})
