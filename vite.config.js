import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Vite's dev server (React Fast Refresh) injects inline scripts, so the strict
// production CSP (script-src 'self') is relaxed only while running `vite dev`.
const devCsp = () => ({
  name: 'dev-relaxed-csp',
  apply: 'serve',
  transformIndexHtml: (html) =>
    html.replace("script-src 'self';", "script-src 'self' 'unsafe-inline' 'unsafe-eval';"),
})

export default defineConfig({
  plugins: [react(), devCsp()],
  base: './',
  server: {
    host: true,
    port: 5173,
    open: true,
    headers: {
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'SAMEORIGIN',
      'X-XSS-Protection': '1; mode=block',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom'],
          'hls':          ['hls.js'],
          'dompurify':    ['dompurify'],
          'capacitor':    ['@capacitor/core', '@capacitor/app', '@capacitor/haptics', '@capacitor/status-bar'],
        },
      },
    },
    chunkSizeWarningLimit: 600,
    sourcemap: false,
  },
})
