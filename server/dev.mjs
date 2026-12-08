import { spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

const apiPath = fileURLToPath(new URL('./index.mjs', import.meta.url))
const vitePath = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url))
const apiPort = Number(process.env.PORT || process.env.API_PORT || 3001)
const apiBaseUrl = `http://127.0.0.1:${apiPort}`
let api
let vite
let stopping = false
let stopPromise
let apiFailure

function stop(code) {
  if (code !== undefined && (code !== 0 || process.exitCode === undefined)) {
    process.exitCode = code
  }
  if (stopPromise) return stopPromise
  stopping = true
  stopPromise = Promise.all([api, vite].filter(Boolean).map((child) => new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) {
      resolve()
      return
    }

    const finish = () => {
      clearTimeout(forceKillTimer)
      resolve()
    }
    child.once('exit', finish)
    child.once('error', finish)
    const forceKillTimer = setTimeout(() => {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL')
    }, 5000)
    forceKillTimer.unref()
    child.kill('SIGTERM')
  })))
  return stopPromise
}

async function waitForApiReady() {
  const timeoutMs = 30_000
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (apiFailure) throw apiFailure
    if (stopping) throw new Error('Development startup was interrupted.')
    if (api.exitCode !== null || api.signalCode !== null) {
      throw new Error(`The API exited before becoming ready (code ${api.exitCode}, signal ${api.signalCode}).`)
    }
    try {
      const response = await fetch(`${apiBaseUrl}/api/health/ready`, {
        signal: AbortSignal.timeout(1000),
      })
      if (response.ok && (await response.json()).status === 'ok') return
    } catch (error) {
      if (apiFailure) throw apiFailure
      if (stopping) throw new Error('Development startup was interrupted.')
      if (api.exitCode !== null || api.signalCode !== null) {
        throw new Error(`The API exited before becoming ready (code ${api.exitCode}, signal ${api.signalCode}).`)
      }
      if (error.name !== 'AbortError' && error.name !== 'TimeoutError') await delay(100)
    }
    await delay(200)
  }
  throw new Error(`The API did not become ready within ${timeoutMs}ms at ${apiBaseUrl}.`)
}

process.on('SIGINT', () => { void stop(0) })
process.on('SIGTERM', () => { void stop(0) })

try {
  api = spawn(process.execPath, [apiPath], { stdio: 'inherit' })
  api.on('error', (error) => {
    apiFailure = error
    console.error('Could not start the Pharma Plus API:', error.message)
    void stop(1)
  })
  api.on('exit', (code, signal) => {
    if (!stopping) {
      apiFailure = new Error(`The API exited before becoming ready (code ${code}, signal ${signal}).`)
      console.error(`Pharma Plus API stopped unexpectedly (code ${code}, signal ${signal}).`)
      void stop(code ?? 1)
    }
  })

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
      if (!stopping) void stop(code ?? (signal ? 1 : 0))
    })
  }
} catch (error) {
  console.error(`Could not start local development: ${error.message}`)
  await stop(1)
}
