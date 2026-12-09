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
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'framework', test: /node_modules\/(?:react|react-dom|react-router-dom)\// },
            { name: 'motion', test: /node_modules\/framer-motion\// },
            { name: 'charts', test: /node_modules\/(?:recharts|recharts-scale|react-smooth|d3-[^/]+)\// },
          ],
        },
      },
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    watch: {
      ignored: ['**/android/**'],
    },
    proxy: {
      '/api': `http://127.0.0.1:${apiPort}`,
    },
  },
})
