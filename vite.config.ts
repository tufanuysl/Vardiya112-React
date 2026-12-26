import crypto from 'crypto'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { renderBootIntoHtml } from './src/boot/bootScreen'

const DEFAULT_APP_VERSION_LABEL = 'v3.9.7'
const DEFAULT_APP_RELEASE_TITLE = 'Firebase ile uygulama içi güncelleme'

function resolveBuildVersionConfig(): {
  versionLabel: string
  versionName: string
  versionCode: number
  releaseTitle: string
} {
  const rawVer = String(process.env.VARDIYA_BUILD_VERSION || '').trim()
  const verMatch = rawVer.match(/^v?([1-9]\d?\.\d{1,2}\.\d{1,2})$/)
  const versionName = verMatch ? verMatch[1] : DEFAULT_APP_VERSION_LABEL.replace(/^v/i, '')
  const versionLabel = `v${versionName}`

  const [maj, min, pat] = versionName.split('.').map((n) => Number.parseInt(n, 10) || 0)
  const derivedCode = maj * 10000 + min * 100 + pat
  const rawCode = Number.parseInt(String(process.env.VARDIYA_BUILD_VERSION_CODE || ''), 10)
  const versionCode =
    Number.isInteger(rawCode) && rawCode >= 30905 && rawCode <= 9999999 ? rawCode : derivedCode

  const rawTitle = String(process.env.VARDIYA_BUILD_RELEASE_TITLE || '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, 140)

  return {
    versionLabel,
    versionName,
    versionCode,
    releaseTitle: rawTitle || DEFAULT_APP_RELEASE_TITLE,
  }
}

const BUILD_VER = resolveBuildVersionConfig()
const APP_VERSION_LABEL = BUILD_VER.versionLabel
const APP_VERSION_NAME = BUILD_VER.versionName
const APP_VERSION_CODE = BUILD_VER.versionCode
const ANDROID_APP_ID = 'com.tufanuysal.vardiya112'
const APP_RELEASE_TITLE = BUILD_VER.releaseTitle

function createBuildStamp(): { buildId: string; builtAt: string } {
  const now = new Date()
  const builtAt = now.toISOString()
  const pad = (n: number) => String(n).padStart(2, '0')
  const stamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}-${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`
  const rand = crypto.randomBytes(2).toString('hex')
  return { buildId: `${stamp}-${rand}`, builtAt }
}

function appVersionManifestPlugin(meta: {
  schemaVersion: number
  appId: string
  version: string
  versionName: string
  versionCode: number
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

function otaSingleBundleVirtualShimsPlugin(): Plugin {
  const VIRTUAL_PWA_ID = 'virtual:pwa-register'
  const RESOLVED_PWA_ID = '\0virtual:pwa-register-ota-stub'
  const RESOLVED_PDF_WORKER_ID = '\0vardiya-pdf-worker-url'

  return {
    name: 'vardiya112-ota-virtual-shims',
    enforce: 'pre',
    resolveId(source) {
      if (source === VIRTUAL_PWA_ID) {
        return RESOLVED_PWA_ID
      }
      if (source.includes('pdfjs-dist/build/pdf.worker.min.mjs?url')) {
        return RESOLVED_PDF_WORKER_ID
      }
      return null
    },
    load(id) {
      if (id === RESOLVED_PWA_ID) {
        return 'export function registerSW() { return async () => {}; }\n'
      }
      if (id === RESOLVED_PDF_WORKER_ID) {
        return 'export default "/pdf.worker.min.mjs";\n'
      }
      return null
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ command }) => {
  const isProdBuild = command === 'build'
  if (isProdBuild) {
    // AI Studio NODE_ENV=development ile çalışır (ortamda ya da .env dosyasında). O kipte derlenen APK
    // her açılışta yüklü güncellemeyi siler; derleme bu yüzden her yerde yayın kipinde yapılır.
    process.env.NODE_ENV = 'production'
    process.env.VITE_USER_NODE_ENV = ''
  }
  const isOtaSingleBundle = process.env.VARDIYA_OTA_SINGLE_BUNDLE === '1'
  const explicitBuildId = String(process.env.VARDIYA_BUILD_ID || '').trim().slice(0, 64)
  const explicitBuiltAt = String(process.env.VARDIYA_BUILT_AT || '').trim().slice(0, 40)
  const stamp = isProdBuild
    ? explicitBuildId
      ? { buildId: explicitBuildId, builtAt: explicitBuiltAt || new Date().toISOString() }
      : createBuildStamp()
    : { buildId: 'dev-live', builtAt: new Date().toISOString() }

  if (isOtaSingleBundle) {
    return {
      base: '/',
      publicDir: false,
      define: {
        __APP_VERSION__: JSON.stringify(APP_VERSION_LABEL),
        __APP_VERSION_CODE__: JSON.stringify(APP_VERSION_CODE),
        __APP_BUILD_ID__: JSON.stringify(stamp.buildId),
        __APP_BUILT_AT__: JSON.stringify(stamp.builtAt),
        'process.env.NODE_ENV': JSON.stringify('production'),
      },
      plugins: [otaSingleBundleVirtualShimsPlugin(), react(), tailwindcss()],
      build: {
        outDir: 'dist-ota',
        emptyOutDir: true,
        sourcemap: false,
        cssCodeSplit: false,
        assetsInlineLimit: 100 * 1024 * 1024,
        rollupOptions: {
          input: 'src/otaEntry.tsx',
          output: {
            format: 'es',
            inlineDynamicImports: true,
            entryFileNames: 'ota-app.js',
            chunkFileNames: 'ota-app.js',
            assetFileNames: 'ota-app[extname]',
          },
        },
      },
    }
  }

  return {
    base: '/',
    define: {
      __APP_VERSION__: JSON.stringify(APP_VERSION_LABEL),
      __APP_VERSION_CODE__: JSON.stringify(APP_VERSION_CODE),
      __APP_BUILD_ID__: JSON.stringify(stamp.buildId),
      __APP_BUILT_AT__: JSON.stringify(stamp.builtAt),
    },
    plugins: [
      {
        name: 'vardiya112-boot-screen',
        transformIndexHtml: { order: 'pre', handler: renderBootIntoHtml },
      },
      react(),
      tailwindcss(),
      appVersionManifestPlugin({
        schemaVersion: 2,
        appId: ANDROID_APP_ID,
        version: APP_VERSION_LABEL,
        versionName: APP_VERSION_NAME,
        versionCode: APP_VERSION_CODE,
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
          background_color: '#090D16',
          theme_color: '#0B112A',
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
          globIgnores: ['**/app-version.json', '**/pdf.worker.min.mjs'],
          maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
          // /__/ Google giriş penceresinin adresidir (Firebase Hosting); önbellekten uygulama açılırsa giriş bozulur.
          navigateFallbackDenylist: [/^\/aile\.html/, /^\/hesap-sil\.html/, /^\/Vardiya112\.apk$/, /^\/api\//, /^\/__\//, /^\/app-version\.json$/],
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
        // aile.html: sunucusuz aile sayfası (src/family/main.ts), uygulamadan bağımsız küçük bir sayfa.
        input: { main: 'index.html', aile: 'aile.html' },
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


