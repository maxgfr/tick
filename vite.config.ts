/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// The site has its own domain, https://tick.maxgfr.fr/, and sits at its root.
// Routing is hash-based, which keeps deep links working without a 404 fallback.
const BASE = '/'

// The privacy promise, enforced by the browser rather than asserted in a README.
// `connect-src 'self'` is what makes it real: even a dependency that decided to
// phone home would be blocked. Injected at build time only — the dev server
// needs a websocket for HMR, and production is the artifact that has to hold.
const CSP = [
  "default-src 'self'",
  "connect-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

const contentSecurityPolicy = (): Plugin => ({
  name: 'tick:csp',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler: (html) =>
      html.replace(
        '<head>',
        `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`,
      ),
  },
})

export default defineConfig({
  base: BASE,
  plugins: [
    react(),
    tailwindcss(),
    contentSecurityPolicy(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: null,
      includeAssets: ['favicon.svg', 'apple-touch-icon-180x180.png'],
      manifest: {
        name: 'tick — local-first timers',
        short_name: 'tick',
        description:
          'Countdowns, stopwatch, intervals, metronome, world clock, meeting planner, duration calculator, alarms and a fullscreen display. Everything stays on your device.',
        lang: 'en',
        dir: 'ltr',
        theme_color: '#120b0c',
        background_color: '#120b0c',
        display: 'standalone',
        orientation: 'any',
        start_url: `${BASE}`,
        scope: `${BASE}`,
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,txt,woff2,webmanifest}'],
        // The page that copies the data of the old address, the pages that explain
        // the app and what search engines read are not the app: always from the
        // network, never answered with the app's.
        globIgnores: ['move.html', 'about/**', 'robots.txt', 'og.png'],
        navigateFallback: `${BASE}index.html`,
        navigateFallbackDenylist: [
          /^\/move\.html/,
          /^\/about(\/|$)/,
          /^\/(robots\.txt|sitemap\.xml|og\.png)$/,
        ],
      },
    }),
  ],
  build: {
    target: 'es2022',
    cssMinify: 'lightningcss',
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['src/test/setup.ts'],
  },
})
