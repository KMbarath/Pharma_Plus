import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import { access, chmod, lstat, mkdir, open, realpath, unlink } from 'node:fs/promises'
import { isAbsolute, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const requiredEnvironment = [
  'AWS_ACCESS_KEY_ID',
  'AWS_SECRET_ACCESS_KEY',
  'AWS_ENDPOINT_URL_S3',
  'AWS_REGION',
]

function validateObjectKey(key) {
  if (typeof key !== 'string' || key.length === 0 || key.length > 1024 ||
      key.startsWith('/') || key.includes('\\') ||
      [...key].some((character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127) ||
      key.split('/').some((part) => part === '' || part === '.' || part === '..')) {
    throw new Error('The object storage key is invalid.')
  }
}

function isWithinDirectory(directory, path) {
  const relativePath = relative(directory, path)
  return relativePath === '' ||
    (relativePath !== '..' && !relativePath.startsWith(`..${sep}`) && !isAbsolute(relativePath))
}

function createLocalObjectStorage(directory) {
  if (!isAbsolute(directory)) {
    throw new Error('PHARMA_LOCAL_OBJECT_STORAGE_DIR must be an absolute path.')
  }

  const root = resolve(directory)
  const projectRoot = resolve(fileURLToPath(new URL('../', import.meta.url)))
  if (isWithinDirectory(projectRoot, root)) {
    throw new Error('Local object storage must be outside the application repository.')
  }

  async function ensureRoot() {
    await mkdir(root, { recursive: true, mode: 0o700 })
    const rootInfo = await lstat(root)
    if (!rootInfo.isDirectory() || rootInfo.isSymbolicLink()) {
      throw new Error('Local object storage must be a real directory.')
    }
    await chmod(root, 0o700)
    const [actualRoot, actualProjectRoot] = await Promise.all([realpath(root), realpath(projectRoot)])
    if (isWithinDirectory(actualProjectRoot, actualRoot)) {
      throw new Error('Local object storage must be outside the application repository.')
    }
    await access(root, constants.R_OK | constants.W_OK)
  }

  function objectPath(key) {
    return resolve(root, `${createHash('sha256').update(key).digest('hex')}.blob`)
  }

  return {
    provider: 'local',
    async checkReady() {
      await ensureRoot()
    },
    async put(key, body) {
      validateObjectKey(key)
      if (!Buffer.isBuffer(body) || body.length === 0) {
        throw new Error('Object storage uploads require a non-empty Buffer.')
      }
      await ensureRoot()
      const path = objectPath(key)
      const file = await open(path, 'wx', 0o600)
      try {
        await file.writeFile(body)
        await file.sync()
      } catch (error) {
        await file.close()
        await unlink(path).catch((cleanupError) => {
          if (cleanupError.code !== 'ENOENT') throw cleanupError
        })
        throw error
      }
      await file.close()
    },
    async get(key) {
      validateObjectKey(key)
      await ensureRoot()
      const file = await open(objectPath(key), constants.O_RDONLY | constants.O_NOFOLLOW)
      try {
        const info = await file.stat()
        if (!info.isFile()) throw new Error('The stored object is not a regular file.')
        return await file.readFile()
      } finally {
        await file.close()
      }
    },
    async delete(key) {
      validateObjectKey(key)
      await ensureRoot()
      try {
        await unlink(objectPath(key))
      } catch (error) {
        if (error.code !== 'ENOENT') throw error
      }
    },
  }
}

export function createObjectStorage({ env = process.env, client } = {}) {
  if (env.PHARMA_LOCAL_OBJECT_STORAGE_DIR) {
    if (env.NODE_ENV === 'production') {
      throw new Error('PHARMA_LOCAL_OBJECT_STORAGE_DIR is available only outside production.')
    }
    if (requiredEnvironment.some((name) => env[name])) {
      throw new Error('Configure local or S3 object storage, not both.')
    }
    return createLocalObjectStorage(env.PHARMA_LOCAL_OBJECT_STORAGE_DIR)
  }

  const configuredNames = requiredEnvironment.filter((name) => env[name])
  if (configuredNames.length === 0) return null
  if (configuredNames.length !== requiredEnvironment.length) {
    const missing = requiredEnvironment.filter((name) => !env[name])
    throw new Error(`Object storage configuration is incomplete. Missing: ${missing.join(', ')}.`)
  }

  let endpoint
  try {
    endpoint = new URL(env.AWS_ENDPOINT_URL_S3)
  } catch {
    throw new Error('AWS_ENDPOINT_URL_S3 must be a valid HTTPS endpoint.')
  }
  if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password ||
      endpoint.search || endpoint.hash || endpoint.pathname !== '/') {
    throw new Error('AWS_ENDPOINT_URL_S3 must be an HTTPS origin without credentials or a path.')
  }

  const bucket = env.OBJECT_STORAGE_BUCKET || 'assets'
  if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket)) {
    throw new Error('OBJECT_STORAGE_BUCKET must be a valid bucket name.')
  }

  let s3 = client
  let sdkPromise
  const loadSdk = () => {
    sdkPromise ??= import('@aws-sdk/client-s3')
    return sdkPromise
  }
  async function send(commandName, input) {
    const sdk = await loadSdk()
    if (!s3) {
      s3 = new sdk.S3Client({
        endpoint: endpoint.origin,
        region: env.AWS_REGION,
        forcePathStyle: true,
        credentials: {
          accessKeyId: env.AWS_ACCESS_KEY_ID,
          secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
        },
        maxAttempts: 2,
      })
    }
    return s3.send(new sdk[commandName](input))
  }

  return {
    provider: 's3',
    async checkReady() {
      await send('HeadBucketCommand', { Bucket: bucket })
    },
    async put(key, body, { contentType, cacheControl } = {}) {
      validateObjectKey(key)
      if (!Buffer.isBuffer(body) || body.length === 0) {
        throw new Error('Object storage uploads require a non-empty Buffer.')
      }
      await send('PutObjectCommand', {
        Bucket: bucket,
        Key: key,
        Body: body,
        ...(contentType ? { ContentType: contentType } : {}),
        ...(cacheControl ? { CacheControl: cacheControl } : {}),
      })
    },
    async get(key) {
      validateObjectKey(key)
      const result = await send('GetObjectCommand', { Bucket: bucket, Key: key })
      if (!result.Body) throw new Error('The stored object has no readable body.')
      return Buffer.from(await result.Body.transformToByteArray())
    },
    async delete(key) {
      validateObjectKey(key)
      await send('DeleteObjectCommand', { Bucket: bucket, Key: key })
    },
  }
}
