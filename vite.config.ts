import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { VitePWA } from 'vite-plugin-pwa';
import packageJson from './package.json' with { type: 'json' };

export default defineConfig(({ mode }) => ({
  base: mode === 'file' ? './' : '/',
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:3001',
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      filename: 'dmrc-sw.js',
      injectRegister: false,
      // Apply newly deployed app builds automatically instead of leaving users on a stale PWA version.
      registerType: 'prompt',
      manifest: {
        name: 'DMRC Station Earnings',
        short_name: 'DMRC Earnings',
        description: 'Station earnings and cash register',
        theme_color: '#ded410',
        background_color: '#cc102c',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        icons: [
          {
            src: '/pwa-icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
           
          },
          {
            src: '/pwa-icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        cacheId: 'dmrc-earning',
        navigateFallbackDenylist: [/^\/(?:dmrc-sw\.js|workbox-.*\.js)$/],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/cdn-uicons\.flaticon\.com\/.*$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'flaticon-uicons',
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
    ...(mode === 'file' ? [viteSingleFile()] : []),
  ],
  define: {
    __APP_VERSION__: JSON.stringify(packageJson.version),
  },
}));
