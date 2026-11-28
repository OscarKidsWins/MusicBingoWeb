import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base './' permite publicar en GitHub Pages en cualquier subcarpeta
export default defineConfig({
  plugins: [react()],
  base: './',
  // Spotify solo acepta http://127.0.0.1 (no "localhost") como dirección de vuelta en local
  server: { host: '127.0.0.1', port: 5173 },
})
