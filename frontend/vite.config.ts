import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import path from 'node:path'

// GitHub Pages serves the app from /<repo>/. Override with BASE_PATH=/ for a custom domain.
const base = process.env.BASE_PATH ?? '/orange-goals/'

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'apple-touch-icon-180x180.png', 'logo.svg'],
      manifest: {
        name: 'Metas 2027',
        short_name: 'Metas',
        description: 'Un espacio tranquilo y privado para tus metas de 2027, guardado solo en tu móvil.',
        lang: 'es',
        theme_color: '#FBF0F3',
        background_color: '#FBF0F3',
        display: 'standalone',
        orientation: 'portrait',
        start_url: base,
        scope: base,
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        navigateFallback: 'index.html',
      },
    }),
  ],
  resolve: {
    alias: [
      { find: '@backend', replacement: path.resolve(import.meta.dirname, '../goals_app/src/index.ts') },
      { find: '@', replacement: path.resolve(import.meta.dirname, 'src') },
    ],
  },
  // zod 4 + dexie + react make one ~650 kB chunk (~200 kB gzipped); fine for an offline PWA.
  build: { chunkSizeWarningLimit: 800 },
  // The backend source lives next to this folder (../goals_app).
  server: { fs: { allow: ['..'] } },
})
