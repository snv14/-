import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

// `vite build --mode android` produces the web bundle packaged inside the APK.
export default defineConfig(({mode}) => {
  const isAndroid = mode === 'android';
  const outDir = isAndroid ? 'dist-android' : 'dist';
  return {
    build: {outDir},
    // The speech worker loads its WASM runtime with dynamic imports.
    worker: {format: 'es'},
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        // The APK already ships every file; a service worker would serve stale
        // screens after an app update.
        disable: isAndroid,
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png', 'pwa-maskable-512x512.png'],
        manifest: {
          id: '/',
          name: 'ميزانيتي — إدارة الراتب والمصاريف والديون',
          short_name: 'ميزانيتي',
          description: 'تطبيق مالي شخصي متكامل لإدارة الراتب الشهري والمصاريف والديون اليومية والسداد وترحيل الأرصدة بين الأشهر.',
          theme_color: '#063940',
          background_color: '#063940',
          display: 'standalone',
          dir: 'rtl',
          lang: 'ar',
          start_url: '/',
          scope: '/',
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
          maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          // Heavy offline assets (Whisper model, ORT runtime, OCR data) are
          // cached on first use at runtime, not precached at install time.
          globIgnores: ['**/models/**', '**/ort/**', '**/tesseract/**'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//],
          runtimeCaching: [
            {
              // Same-origin offline assets: Whisper model, onnxruntime WASM, OCR data.
              // Match on pathname: Workbox tests RegExp patterns against the full URL.
              urlPattern: ({url, sameOrigin}) =>
                sameOrigin && /^\/(models|ort|tesseract)\//i.test(url.pathname),
              handler: 'CacheFirst',
              options: {
                cacheName: 'offline-assets-cache',
                expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, outDir);
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          if (isAndroid) {
            // Receipt OCR is not wired to any screen yet.
            fs.rmSync(path.join(distDir, 'tesseract'), {recursive: true, force: true});
            // Whisper loads /ort/*.asyncify.*; drop the other runtimes and the
            // unused copy the bundler emits next to the worker.
            for (const dir of ['ort', 'assets']) {
              const full = path.join(distDir, dir);
              if (!fs.existsSync(full)) continue;
              for (const file of fs.readdirSync(full)) {
                const keep = dir === 'ort' && file.includes('.asyncify.');
                if (file.startsWith('ort-wasm') && !keep) fs.rmSync(path.join(full, file));
              }
            }
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // Allow Arena and AI Studio preview hosts so the proxy is never 403'd.
      allowedHosts: ['.e2b.app', '.run.app'],
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
