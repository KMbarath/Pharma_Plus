import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const projectRoot = fileURLToPath(new URL('../', import.meta.url))
const devScript = fileURLToPath(new URL('./dev.mjs', import.meta.url))

test('API startup failure preserves its error and shuts down without starting Vite', async () => {
  const child = spawn(process.execPath, [devScript], {
    cwd: projectRoot,
    env: {
      ...process.env,
      DATABASE_URL: '',
      DATABASE_URL_UNPOOLED: '',
      NODE_ENV: 'development',
      PORT: 'not-a-port',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let output = ''
  child.stdout.setEncoding('utf8').on('data', (chunk) => { output += chunk })
  child.stderr.setEncoding('utf8').on('data', (chunk) => { output += chunk })

  let timeout
  let result
  try {
    result = await Promise.race([
      once(child, 'close'),
      new Promise((_, reject) => {
        timeout = setTimeout(() => {
          child.kill('SIGKILL')
          reject(new Error('Development startup did not shut down after the API failed.'))
        }, 10_000)
        timeout.unref()
      }),
    ])
  } finally {
    clearTimeout(timeout)
  }
  const [code, signal] = result

  assert.notEqual(code, 0)
  assert.equal(signal, null)
  assert.match(output, /PORT must be an integer between 1 and 65535/)
  assert.match(output, /Could not start local development:/)
  assert.doesNotMatch(output, /Cannot read properties of undefined \(reading 'exitCode'\)/)
  assert.doesNotMatch(output, /API readiness confirmed; starting Vite/)
})
