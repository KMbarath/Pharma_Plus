import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const apiPort = Number(process.env.PORT || process.env.API_PORT || 3001)

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    noDiscovery: true,
    include: ['react', 'react-dom/client', 'react-router-dom', 'framer-motion', 'recharts'],
  },
  server: {
    watch: {
      ignored: ['**/android/**'],
    },
    proxy: {
      '/api': `http://127.0.0.1:${apiPort}`,
    },
  },
})
