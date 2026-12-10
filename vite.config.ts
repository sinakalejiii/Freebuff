import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// The cloud preview proxy reaches the dev server by hostname; pass it as
// PREVIEW_HOST when starting the server so Vite's host check accepts it.
const allowedHosts = (process.env.PREVIEW_HOST ?? '')
  .split(',')
  .map((h) => h.trim())
  .filter(Boolean)

// SINA_TARGET=wordpress produces a build that can be dropped inside a plugin
// folder: relative asset URLs plus a manifest the PHP loader reads.
const wordpress = process.env.SINA_TARGET === 'wordpress'

export default defineConfig({
  base: wordpress ? './' : '/',
  plugins: [react(), tailwindcss()],
  build: wordpress
    ? { outDir: 'dist-wp', assetsDir: 'assets', manifest: true, emptyOutDir: true }
    : { outDir: 'dist', emptyOutDir: true },
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts,
    // Dev: the API runs on its own port; everything under /api is forwarded there.
    proxy: { '/api': { target: process.env.SINA_API_TARGET ?? 'http://127.0.0.1:4173', changeOrigin: true } },
  },
})
