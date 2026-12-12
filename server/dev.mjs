import { spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

const apiPath = fileURLToPath(new URL('./index.mjs', import.meta.url))
const vitePath = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url))
const apiPort = Number(process.env.PORT || process.env.API_PORT || 3001)
const apiBaseUrl = `http://127.0.0.1:${apiPort}`
const api = spawn(process.execPath, [apiPath], { stdio: 'inherit' })
let vite
let stopping = false

function stop(code) {
  if (stopping) return
  stopping = true
  if (code !== undefined) process.exitCode = code
  for (const child of [api, vite]) {
    if (child && child.exitCode === null && child.signalCode === null) child.kill('SIGTERM')
  }
}

async function waitForApiReady() {
  const timeoutMs = 30_000
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (stopping || api.exitCode !== null || api.signalCode !== null) {
      throw new Error(`The API exited before becoming ready (code ${api.exitCode}, signal ${api.signalCode}).`)
    }
    try {
      const response = await fetch(`${apiBaseUrl}/api/health/ready`, {
        signal: AbortSignal.timeout(1000),
      })
      if (response.ok && (await response.json()).status === 'ok') return
    } catch (error) {
      if (api.exitCode !== null || api.signalCode !== null) {
        throw new Error(`The API exited before becoming ready (code ${api.exitCode}, signal ${api.signalCode}).`)
      }
      if (error.name !== 'AbortError' && error.name !== 'TimeoutError') await delay(100)
    }
    await delay(200)
  }
  throw new Error(`The API did not become ready within ${timeoutMs}ms at ${apiBaseUrl}.`)
}

api.on('error', (error) => {
  console.error('Could not start the Pharma Plus API:', error.message)
  stop(1)
})
api.on('exit', (code, signal) => {
  if (!stopping) {
    console.error(`Pharma Plus API stopped unexpectedly (code ${code}, signal ${signal}).`)
    stop(code ?? 1)
  }
})

process.on('SIGINT', () => stop(0))
process.on('SIGTERM', () => stop(0))

try {
  await waitForApiReady()
  if (stopping) process.exitCode ??= 1
  else {
    console.log('API readiness confirmed; starting Vite.')
    vite = spawn(process.execPath, [vitePath], { stdio: 'inherit' })
    vite.on('error', (error) => {
      console.error('Could not start the Vite frontend:', error.message)
      stop(1)
    })
    vite.on('exit', (code, signal) => {
      if (!stopping) stop(code ?? (signal ? 1 : 0))
    })
  }
} catch (error) {
  console.error(`Could not start local development: ${error.message}`)
  stop(1)
}
