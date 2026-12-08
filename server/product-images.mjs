import { createHash } from 'node:crypto'
import sharp from 'sharp'

export const PRODUCT_IMAGE_MAX_BYTES = 5 * 1024 * 1024
export const PRODUCT_IMAGE_MAX_PIXELS = 20_000_000
export const PRODUCT_IMAGE_MAX_DIMENSION = 2048
export const PRODUCT_IMAGE_UPLOAD_RETENTION_HOURS = 24

const imageTypes = {
  'image/jpeg': {
    format: 'jpeg',
    extension: 'jpg',
    signature: (buffer) => buffer.length >= 3 &&
      buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff,
  },
  'image/png': {
    format: 'png',
    extension: 'png',
    signature: (buffer) => buffer.length >= 8 &&
      buffer.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')),
  },
  'image/webp': {
    format: 'webp',
    extension: 'webp',
    signature: (buffer) => buffer.length >= 12 &&
      buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WEBP',
  },
}

export class ProductImageError extends Error {
  constructor(status, code, message) {
    super(message)
    this.name = 'ProductImageError'
    this.status = status
    this.code = code
  }
}

function invalidImageError() {
  return new ProductImageError(400, 'INVALID_IMAGE', 'The selected file is not a valid supported image.')
}

export async function processProductImage(file) {
  if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
    throw new ProductImageError(400, 'EMPTY_IMAGE', 'Choose a non-empty product image.')
  }
  if (!Object.hasOwn(imageTypes, file.mimetype)) {
    throw new ProductImageError(415, 'UNSUPPORTED_IMAGE', 'Choose a JPEG, PNG, or WebP image.')
  }
  if (file.buffer.length > PRODUCT_IMAGE_MAX_BYTES) {
    throw new ProductImageError(413, 'IMAGE_TOO_LARGE', 'Product images must be 5 MB or smaller.')
  }

  const imageType = imageTypes[file.mimetype]
  if (!imageType.signature(file.buffer)) throw invalidImageError()

  let metadata
  try {
    metadata = await sharp(file.buffer, {
      failOn: 'error',
      sequentialRead: true,
    }).metadata()
  } catch (error) {
    if (/pixel limit/i.test(error?.message ?? '')) {
      throw new ProductImageError(413, 'IMAGE_DIMENSIONS_TOO_LARGE', 'Image dimensions exceed the supported limit.')
    }
    throw invalidImageError()
  }

  const width = metadata.width ?? 0
  const height = metadata.height ?? 0
  if (metadata.format !== imageType.format || !width || !height) throw invalidImageError()
  if ((metadata.pages ?? 1) > 1) {
    throw new ProductImageError(415, 'ANIMATED_IMAGE', 'Animated images are not supported.')
  }
  if (width > PRODUCT_IMAGE_MAX_PIXELS / height || width > 10000 || height > 10000) {
    throw new ProductImageError(413, 'IMAGE_DIMENSIONS_TOO_LARGE', 'Image dimensions exceed the supported limit.')
  }

  try {
    let pipeline = sharp(file.buffer, {
      failOn: 'error',
      limitInputPixels: PRODUCT_IMAGE_MAX_PIXELS,
      sequentialRead: true,
    })
      .rotate()
      .resize({
        width: PRODUCT_IMAGE_MAX_DIMENSION,
        height: PRODUCT_IMAGE_MAX_DIMENSION,
        fit: 'inside',
        withoutEnlargement: true,
      })

    if (imageType.format === 'jpeg') {
      pipeline = pipeline.jpeg({ quality: 82, mozjpeg: true })
    } else if (imageType.format === 'png') {
      pipeline = pipeline.png({ compressionLevel: 9, adaptiveFiltering: true })
    } else {
      pipeline = pipeline.webp({ quality: 82, effort: 5 })
    }

    const { data, info } = await pipeline.toBuffer({ resolveWithObject: true })
    if (data.length > PRODUCT_IMAGE_MAX_BYTES) {
      throw new ProductImageError(413, 'PROCESSED_IMAGE_TOO_LARGE', 'The optimized image exceeds the 5 MB limit.')
    }
    return {
      buffer: data,
      contentType: file.mimetype,
      extension: imageType.extension,
      fileSize: data.length,
      width: info.width,
      height: info.height,
      sha256: createHash('sha256').update(data).digest('hex'),
      sourceSha256: createHash('sha256').update(file.buffer).digest('hex'),
    }
  } catch (error) {
    if (error instanceof ProductImageError) throw error
    throw invalidImageError()
  }
}

export async function cleanupExpiredProductImageUploads(pool, objectStorage) {
  if (!objectStorage) return 0
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const expired = await client.query(
      `SELECT upload.id, upload.object_key
       FROM product_image_uploads upload
       WHERE (
         (
           (upload.status = 'pending' AND upload.expires_at <= now())
           OR (
             upload.status = 'attached'
             AND upload.created_at <= now() - interval '30 days'
           )
         )
         AND NOT EXISTS (
           SELECT 1 FROM medicines medicine
           WHERE medicine.pharmacy_id = upload.pharmacy_id
             AND medicine.image_url = upload.image_url
         )
        )
       ORDER BY upload.created_at, upload.id
       LIMIT 50
       FOR UPDATE OF upload SKIP LOCKED`,
    )
    for (const upload of expired.rows) {
      await objectStorage.delete(upload.object_key)
      await client.query(
        'DELETE FROM product_image_uploads WHERE id = $1',
        [upload.id],
      )
    }
    await client.query('COMMIT')
    return expired.rowCount
  } catch (error) {
    try {
      await client.query('ROLLBACK')
    } catch (rollbackError) {
      console.error('Could not roll back product image cleanup:', {
        name: rollbackError?.name ?? 'Error',
        code: rollbackError?.code,
      })
    }
    throw error
  } finally {
    client.release()
  }
}
