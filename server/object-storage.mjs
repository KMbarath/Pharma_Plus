import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'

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

export function createObjectStorage({ env = process.env, client } = {}) {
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

  const s3 = client || new S3Client({
    endpoint: endpoint.origin,
    region: env.AWS_REGION,
    forcePathStyle: true,
    credentials: {
      accessKeyId: env.AWS_ACCESS_KEY_ID,
      secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
    },
    maxAttempts: 2,
  })
  const bucket = env.OBJECT_STORAGE_BUCKET || 'assets'
  if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket)) {
    throw new Error('OBJECT_STORAGE_BUCKET must be a valid bucket name.')
  }

  return {
    async checkReady() {
      await s3.send(new HeadBucketCommand({ Bucket: bucket }))
    },
    async put(key, body, { contentType, cacheControl } = {}) {
      validateObjectKey(key)
      if (!Buffer.isBuffer(body) || body.length === 0) {
        throw new Error('Object storage uploads require a non-empty Buffer.')
      }
      await s3.send(new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: body,
        ...(contentType ? { ContentType: contentType } : {}),
        ...(cacheControl ? { CacheControl: cacheControl } : {}),
      }))
    },
    async get(key) {
      validateObjectKey(key)
      const result = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }))
      if (!result.Body) throw new Error('The stored object has no readable body.')
      return Buffer.from(await result.Body.transformToByteArray())
    },
    async delete(key) {
      validateObjectKey(key)
      await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }))
    },
  }
}
