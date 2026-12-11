import assert from 'node:assert/strict'
import { mkdtemp, readdir, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { createObjectStorage } from './object-storage.mjs'

const storageEnvironment = {
  AWS_ACCESS_KEY_ID: 'test-access-key',
  AWS_SECRET_ACCESS_KEY: 'test-secret-key',
  AWS_ENDPOINT_URL_S3: 'https://storage.example',
  AWS_REGION: 'ap-southeast-1',
}

test('object storage remains optional outside production and rejects partial setup', () => {
  assert.equal(createObjectStorage({ env: {} }), null)
  assert.throws(
    () => createObjectStorage({ env: { AWS_ACCESS_KEY_ID: 'test-access-key' } }),
    /AWS_SECRET_ACCESS_KEY/,
  )
  assert.throws(
    () => createObjectStorage({ env: { ...storageEnvironment, AWS_ENDPOINT_URL_S3: 'http://storage.example' } }),
    /HTTPS origin/,
  )
})

test('S3 object operations stay on the configured private bucket and preserve metadata', async () => {
  const sent = []
  const client = {
    async send(command) {
      sent.push(command)
      if (command.constructor.name === 'GetObjectCommand') {
        return { Body: { transformToByteArray: async () => Uint8Array.from([1, 2, 3]) } }
      }
      return {}
    },
  }
  const storage = createObjectStorage({ env: storageEnvironment, client })
  await storage.checkReady()
  await storage.put('product-images/4/image.jpg', Buffer.from([1, 2]), {
    contentType: 'image/jpeg',
    cacheControl: 'public, max-age=86400',
  })
  assert.deepEqual(await storage.get('product-images/4/image.jpg'), Buffer.from([1, 2, 3]))
  await storage.delete('product-images/4/image.jpg')
  assert.deepEqual(sent.map((command) => command.constructor.name), [
    'HeadBucketCommand',
    'PutObjectCommand',
    'GetObjectCommand',
    'DeleteObjectCommand',
  ])
  assert.equal(sent[1].input.Bucket, 'assets')
  assert.equal(sent[1].input.ContentType, 'image/jpeg')
  assert.equal(sent[1].input.CacheControl, 'public, max-age=86400')
})

test('object storage rejects unsafe keys before issuing S3 requests', async () => {
  let requests = 0
  const storage = createObjectStorage({
    env: storageEnvironment,
    client: { async send() { requests += 1 } },
  })
  await assert.rejects(storage.get('../private/file'), /key is invalid/)
  await assert.rejects(storage.get('private//file'), /key is invalid/)
  await assert.rejects(storage.put('private/file', Buffer.alloc(0)), /non-empty Buffer/)
  assert.equal(requests, 0)
})

test('explicit local object storage is isolated, private, and supports CRUD', async (t) => {
  const temporaryDirectory = await mkdtemp(join(tmpdir(), 'pharma-local-storage-'))
  t.after(() => rm(temporaryDirectory, { recursive: true, force: true }))
  const directory = join(temporaryDirectory, 'objects')
  const storage = createObjectStorage({
    env: { PHARMA_LOCAL_OBJECT_STORAGE_DIR: directory },
  })

  await storage.checkReady()
  await storage.put('verification/00000000-0000-4000-8000-000000000000.bin', Buffer.from('encrypted'))

  assert.equal((await storage.get('verification/00000000-0000-4000-8000-000000000000.bin')).toString(), 'encrypted')
  const [storedFile] = await readdir(directory)
  if (process.platform !== 'win32') {
    assert.equal((await stat(directory)).mode & 0o777, 0o700)
    assert.equal((await stat(join(directory, storedFile))).mode & 0o777, 0o600)
  }
  await assert.rejects(
    storage.put('verification/00000000-0000-4000-8000-000000000000.bin', Buffer.from('duplicate')),
    { code: 'EEXIST' },
  )
  await storage.delete('verification/00000000-0000-4000-8000-000000000000.bin')
  await storage.delete('verification/00000000-0000-4000-8000-000000000000.bin')
  await assert.rejects(storage.get('verification/00000000-0000-4000-8000-000000000000.bin'), { code: 'ENOENT' })
})

test('local object storage rejects ambiguous, production, relative, and in-repository configuration', () => {
  assert.throws(
    () => createObjectStorage({
      env: {
        NODE_ENV: 'production',
        PHARMA_LOCAL_OBJECT_STORAGE_DIR: '/tmp/pharma-storage',
      },
    }),
    /only outside production/,
  )
  assert.throws(
    () => createObjectStorage({
      env: {
        PHARMA_LOCAL_OBJECT_STORAGE_DIR: '/tmp/pharma-storage',
        AWS_ACCESS_KEY_ID: 'test-access-key',
      },
    }),
    /Configure local or S3/,
  )
  assert.throws(
    () => createObjectStorage({ env: { PHARMA_LOCAL_OBJECT_STORAGE_DIR: 'relative-storage' } }),
    /absolute path/,
  )
  assert.throws(
    () => createObjectStorage({
      env: { PHARMA_LOCAL_OBJECT_STORAGE_DIR: fileURLToPath(new URL('../.test-storage', import.meta.url)) },
    }),
    /outside the application repository/,
  )
})
