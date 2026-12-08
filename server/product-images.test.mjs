import assert from 'node:assert/strict'
import { test } from 'node:test'
import sharp from 'sharp'
import {
  PRODUCT_IMAGE_MAX_BYTES,
  PRODUCT_IMAGE_MAX_PIXELS,
  processProductImage,
} from './product-images.mjs'

async function createImage(format, width = 24, height = 12) {
  return sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 30, g: 130, b: 80, alpha: 1 },
    },
  })[format]().toBuffer()
}

for (const [mimeType, format] of [
  ['image/jpeg', 'jpeg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]) {
  test(`decodes, strips metadata, and optimizes ${format} product images`, async () => {
    const input = await createImage(format)
    const image = await processProductImage({ buffer: input, mimetype: mimeType })
    const metadata = await sharp(image.buffer).metadata()

    assert.equal(metadata.format, format)
    assert.equal(metadata.width, 24)
    assert.equal(metadata.height, 12)
    assert.equal(metadata.exif, undefined)
    assert.equal(image.contentType, mimeType)
    assert.equal(image.fileSize, image.buffer.length)
    assert.match(image.sha256, /^[0-9a-f]{64}$/)
    assert.ok(image.buffer.length <= PRODUCT_IMAGE_MAX_BYTES)
  })
}

test('rejects unsupported image formats and mismatched signatures', async () => {
  await assert.rejects(
    processProductImage({ buffer: Buffer.from('<svg/>'), mimetype: 'image/svg+xml' }),
    { status: 415, code: 'UNSUPPORTED_IMAGE' },
  )
  await assert.rejects(
    processProductImage({ buffer: Buffer.from('not a jpeg'), mimetype: 'image/jpeg' }),
    { status: 400, code: 'INVALID_IMAGE' },
  )
})

test('rejects oversized and corrupted images before storage', async () => {
  await assert.rejects(
    processProductImage({
      buffer: Buffer.alloc(PRODUCT_IMAGE_MAX_BYTES + 1),
      mimetype: 'image/jpeg',
    }),
    { status: 413, code: 'IMAGE_TOO_LARGE' },
  )
  await assert.rejects(
    processProductImage({
      buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0]),
      mimetype: 'image/png',
    }),
    { status: 400, code: 'INVALID_IMAGE' },
  )
})

test('rejects images whose decoded dimensions exceed the pixel budget', async () => {
  const largeImage = await createImage('png', 5000, 5000)
  await assert.rejects(
    processProductImage({ buffer: largeImage, mimetype: 'image/png' }),
    { status: 413, code: 'IMAGE_DIMENSIONS_TOO_LARGE' },
  )
  assert.ok(5000 * 5000 > PRODUCT_IMAGE_MAX_PIXELS)
})

test('resizes large supported images without upscaling small images', async () => {
  const largeImage = await createImage('webp', 3000, 1500)
  const processed = await processProductImage({ buffer: largeImage, mimetype: 'image/webp' })
  assert.equal(processed.width, 2048)
  assert.equal(processed.height, 1024)
})
