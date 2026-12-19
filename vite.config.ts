import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react-swc';
import path from 'path';
import { VitePWA } from 'vite-plugin-pwa';
import { mcpPlugin } from '@lovable.dev/mcp-js/stacks/supabase/vite';

export default defineConfig({
  plugins: [react(), mcpPlugin(), VitePWA({
    strategies: 'generateSW', filename: 'sw.js', registerType: 'autoUpdate',
    injectRegister: null, devOptions: { enabled: false }, manifest: false,
    workbox: {
      globPatterns: ['**/*.{js,css,png,jpg,jpeg,svg,woff,woff2}'],
      maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      navigateFallback: null,
      runtimeCaching: [{
        urlPattern: ({ request, url }) => request.mode === 'navigate' && url.origin === self.location.origin && !url.pathname.startsWith('/~oauth') && !url.pathname.includes('/oauth/consent') && !url.pathname.startsWith('/reset-password'),
        handler: 'NetworkFirst', options: { cacheName: 'kipita-pages', networkTimeoutSeconds: 4, matchOptions: { ignoreSearch: true } },
      }],
    },
  })],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 8080,
  },
  build: {
    // Terser preserves the prebuilt MapLibre worker; esbuild double-minification breaks its expressions.
    minify: 'terser',
    // Raise the warning limit — gzipped bundle is well under 500 KB
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        // Vendor splitting: isolate large stable deps into cacheable chunks
        manualChunks(id) {
          if (id.includes('node_modules')) {
            // React runtime — tiny, hot, always needed
            if (id.includes('react') || id.includes('react-dom') || id.includes('react-router')) {
              return 'vendor-react';
            }
            // Leaflet map library — large, only used on Maps screen
            if (id.includes('leaflet')) {
              return 'vendor-leaflet';
            }
            // Supabase client — moderately sized, used across many screens
            if (id.includes('@supabase')) {
              return 'vendor-supabase';
            }
            // Everything else in node_modules
            return 'vendor';
          }
          // Safety engine — pure logic, no UI deps, can be its own chunk
          if (id.includes('lib/travelSafetyEngine') || id.includes('lib/safetyEngine')) {
            return 'safety-engine';
          }
          // Secondary screens — loaded on navigation, not on initial paint
          if (
            id.includes('screens/MapsScreen') ||
            id.includes('screens/WalletScreen') ||
            id.includes('screens/PerksScreen') ||
            id.includes('screens/ATMScreen') ||
            id.includes('screens/FuelScreen') ||
            id.includes('screens/BusinessScreen') ||
            id.includes('screens/GroupsScreen')
          ) {
            return 'screens-secondary';
          }
        },
      },
    },
  },
});
