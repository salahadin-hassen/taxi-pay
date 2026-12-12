/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// /api goes to the Open Payments server (server/op-server.mjs) in dev and preview.
const api = { '/api': { target: 'http://localhost:8790', changeOrigin: false } }

export default defineConfig({
  plugins: [react()],
  server: { proxy: api },
  preview: { proxy: api },
  test: { environment: 'node' },
})
