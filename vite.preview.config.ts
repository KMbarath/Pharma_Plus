import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    noDiscovery: true,
    include: ['react', 'react-dom/client', 'react-router-dom', 'framer-motion', 'recharts'],
  },
  server: {
    host: '127.0.0.1',
    port: 4174,
    strictPort: true,
    watch: {
      ignored: ['**/android/**'],
    },
  },
})
