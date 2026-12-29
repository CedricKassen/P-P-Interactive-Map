import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

// The path the site is served under: "/" locally, "/<repo>/" on GitHub Pages (set by the deploy workflow).
const base = `${(process.env.BASE_PATH ?? '').replace(/\/+$/, '')}/`

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      // The app shows a prompt (see PwaStatus) instead of reloading under the user.
      registerType: 'prompt',
      // The workbox glob below already precaches everything in dist, icons included.
      includeManifestIcons: false,
      manifest: {
        name: 'P&P Interactive Map',
        short_name: 'P&P Map',
        description: 'Offline-first interactive map',
        display: 'standalone',
        start_url: base,
        scope: base,
        theme_color: '#14161a',
        background_color: '#14161a',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // Precache everything the build emits so the app starts with no network at all.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webp,woff2,json}'],
        cleanupOutdatedCaches: true,
        navigateFallback: 'index.html',
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    restoreMocks: true,
  },
})
