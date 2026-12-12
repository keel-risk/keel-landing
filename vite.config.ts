import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

export default defineConfig(({ mode }) => {
  // KEEL_API_TARGET has no VITE_ prefix, so it stays out of the bundle; read it here.
  const env = loadEnv(mode, process.cwd(), '')
  // Same-origin /v1 in dev and preview, so the browser never needs a CORS entry.
  const proxy = {
    '/v1': { target: env.KEEL_API_TARGET || 'http://localhost:3000', changeOrigin: true },
  }

  return {
    // Absolute, so /assets/<id> and other deep links load the bundle from the root.
    base: '/',
    plugins: [react(), tailwindcss()],
    resolve: { alias: { '@': path.resolve(__dirname, './src') } },
    server: { proxy },
    preview: { proxy },
  }
})
