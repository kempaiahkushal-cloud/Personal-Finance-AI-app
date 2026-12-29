import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Proxy /api to the Express backend so the frontend can use same-origin paths.
export default defineConfig({
  plugins: [react()],
  preview: {
    port: 4173,
    allowedHosts: ['.trycloudflare.com'],
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5001',
        changeOrigin: true,
      },
    },
  },
  server: {
    port: 5173,
    allowedHosts: ['.trycloudflare.com'],
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5001',
        changeOrigin: true,
      },
    },
  },
})
