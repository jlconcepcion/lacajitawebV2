import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Vite's dev server (React Fast Refresh) injects inline scripts, so the strict
// production CSP (script-src 'self') is relaxed only while running `vite dev`.
// Also redirects `/s/<kind>-<id>.html` share links in dev mode straight to `/?<kind>=<id>`.
const devCsp = () => ({
  name: 'dev-relaxed-csp',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      if (!req.url) return next()
      const [pathname, rawQuery = ''] = req.url.split('?')
      const m = pathname.match(/^\/s\/(series|ch|content)-([a-zA-Z0-9_-]+)\.html$/i)
      if (m) {
        const params = new URLSearchParams(rawQuery)
        params.set(m[1].toLowerCase(), m[2])
        res.statusCode = 302
        res.setHeader('Location', `/?${params.toString()}`)
        res.end()
        return
      }
      next()
    })
  },
  transformIndexHtml: (html) =>
    html.replace("script-src 'self' https://www.googletagmanager.com;", "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com;"),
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
