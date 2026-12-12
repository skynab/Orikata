/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { thirdPartyLicences } from './scripts/third-party-licences.ts';
import { TestSequencer } from './scripts/test-sequencer.ts';
import pkg from './package.json' with { type: 'json' };

export default defineConfig(({ mode }) => {
  // The Android and iOS apps' build (`npm run build:app`, see capacitor.config.js and docs/mobile-apps-plan.md). The
  // apps carry every file, so they're served from the root and need no service worker: one would only risk showing an
  // old version after a store update, and iOS doesn't run them in an app anyway.
  const app = mode === 'app';
  // Where the site is served from. `/` for most hosts and the apps; GitHub Pages sets BASE_PATH=/Gami/.
  const base = app ? '/' : (process.env.BASE_PATH ?? '/').replace(/\/?$/, '/');

  return {
    base,
    // The app's version, from package.json, shown in the footer. See .claude/skills/update-version.
    define: { __APP_VERSION__: JSON.stringify(pkg.version) },
    plugins: [
      react(),
      // The open-source notices: every bundled library's licence, for the Licences page.
      thirdPartyLicences(),
      // Installable and usable offline: the app, the 3D viewer and every built-in model are cached on first visit.
      // Not in the apps (see above).
      VitePWA({
        disable: app,
        registerType: 'autoUpdate',
        includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
        manifest: {
          name: 'Orikata: learn origami in 3D',
          short_name: 'Orikata',
          description: 'Learn origami step by step in 3D. Rotate, zoom and watch every fold.',
          theme_color: '#4f46e5',
          background_color: '#ffffff',
          display: 'standalone',
          start_url: base,
          scope: base,
          icons: [
            { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,fold,json}'],
          // The 3D viewer chunk is about 1 MB.
          maximumFileSizeToCacheInBytes: 2 * 1024 * 1024,
          // Deep links (/learn/crane) load the app shell when offline.
          navigateFallback: `${base}index.html`,
        },
      }),
    ],
    // The 3D viewer chunk (three.js + drei) is ~1 MB before gzip. It's lazy-loaded, so the gallery never pays for it.
    build: { chunkSizeWarningLimit: 1200 },
    // The apps' native projects hold a copy of the built site, and Android Studio's and Xcode's builds write thousands
    // of files there. The dev server has no use for any of it.
    server: { watch: { ignored: ['**/android/**', '**/ios/**'] } },
    test: {
      environment: 'node',
      // Worktrees of other sessions live under .claude/worktrees, with their own copies of everything. android/ and
      // ios/ are the apps' native projects, with a copy of the built site.
      exclude: ['e2e/**', 'node_modules/**', '.claude/**', 'android/**', 'ios/**'],
      // CI's machines are slower than a desktop, and some tests take a few seconds even here.
      testTimeout: process.env.CI ? 30_000 : 5_000,
      // The slowest files first, and on CI split between machines by how long they take (scripts/test-sequencer.ts).
      sequence: { sequencer: TestSequencer },
    },
  };
});
