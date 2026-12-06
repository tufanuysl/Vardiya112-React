import crypto from 'crypto'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

const APP_VERSION_LABEL = 'v3.8'
const APP_RELEASE_TITLE = 'Test Admini Yetki Sistemi, Duyuru İyileştirmeleri ve Mobil Yönetim Güncellemesi'

function createBuildStamp(): { buildId: string; builtAt: string } {
  const now = new Date()
  const builtAt = now.toISOString()
  const pad = (n: number) => String(n).padStart(2, '0')
  const stamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}-${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`
  const rand = crypto.randomBytes(2).toString('hex')
  return { buildId: `${stamp}-${rand}`, builtAt }
}

function appVersionManifestPlugin(meta: {
  version: string
  buildId: string
  builtAt: string
  releaseTitle: string
}): Plugin {
  return {
    name: 'vardiya112-app-version-manifest',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'app-version.json',
        source: JSON.stringify(meta, null, 2),
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ command }) => {
  const isProdBuild = command === 'build'
  const stamp = isProdBuild
    ? createBuildStamp()
    : { buildId: 'dev-live', builtAt: new Date().toISOString() }

  return {
    base: '/',
    define: {
      __APP_VERSION__: JSON.stringify(APP_VERSION_LABEL),
      __APP_BUILD_ID__: JSON.stringify(stamp.buildId),
      __APP_BUILT_AT__: JSON.stringify(stamp.builtAt),
    },
    plugins: [
      react(),
      tailwindcss(),
      appVersionManifestPlugin({
        version: APP_VERSION_LABEL,
        buildId: stamp.buildId,
        builtAt: stamp.builtAt,
        releaseTitle: APP_RELEASE_TITLE,
      }),
      VitePWA({
        registerType: 'autoUpdate',
        devOptions: {
          enabled: false,
        },
        includeAssets: [
          'favicon.ico',
          'favicon.png',
          'vardiya112logo.png',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          scope: '/',
          start_url: '/',
          name: 'Vardiya 112',
          short_name: 'Vardiya 112',
          description:
            '112 Acil Çağrı Merkezi (112 AÇM) personeli için canlı vardiya takip, nöbet çizelgesi ve izin onay sistemi.',
          display: 'standalone',
          orientation: 'portrait-primary',
          background_color: '#000000',
          theme_color: '#000000',
          lang: 'tr',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff2}'],
          globIgnores: ['**/app-version.json'],
          maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
          navigateFallbackDenylist: [/^\/api\//, /^\/app-version\.json$/],
          runtimeCaching: [
            {
              // Cache Google Fonts stylesheets & font files for fast mobile startup
              // Note: Do NOT add firestore/identitytoolkit/securetoken here — leaving them
              // unmatched ensures Workbox never intercepts live Firestore WebChannel streams.
              urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'vardiya112-google-fonts',
                expiration: {
                  maxEntries: 24,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
      }),
    ],
    build: {
      outDir: 'dist',
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined
            if (id.includes('firebase')) return 'vendor-firebase'
            if (id.includes('three')) return 'vendor-three'
            if (id.includes('pdfjs-dist')) return 'vendor-pdfjs'
            if (id.includes('jspdf') || id.includes('html2canvas')) return 'vendor-pdf-export'
            if (id.includes('lucide-react')) return 'vendor-icons'
            return undefined
          },
        },
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      hmr: false,
      ws: false,
    },
  }
})


