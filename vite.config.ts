import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'

const apiPort = Number(process.env.PORT || process.env.API_PORT || 3001)
const apiContract = JSON.parse(readFileSync(new URL('./server/api-contract.json', import.meta.url), 'utf8')) as {
  version: string
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  define: {
    __PHARMA_API_CONTRACT_VERSION__: JSON.stringify(apiContract.version),
  },
  optimizeDeps: {
    noDiscovery: true,
    include: ['react', 'react-dom/client', 'react-router-dom', 'framer-motion', 'recharts'],
  },
  server: {
    host: '127.0.0.1',
    watch: {
      ignored: ['**/android/**'],
    },
    proxy: {
      '/api': `http://127.0.0.1:${apiPort}`,
    },
  },
})
