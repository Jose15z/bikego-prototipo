import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// En desarrollo, /api se redirige al backend Spring Boot (puerto 8080).
// BIKEGO_API permite apuntar a otra instancia, por ejemplo una base temporal de pruebas en 8082.
const api = process.env.BIKEGO_API ?? 'http://127.0.0.1:8080'
export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': api,
    },
  },
})
