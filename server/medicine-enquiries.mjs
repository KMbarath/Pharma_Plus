const imageSignatures = {
  'image/jpeg': (buffer) => buffer.length >= 3 &&
    buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff,
  'image/png': (buffer) => buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
  'image/webp': (buffer) => buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP',
}

export function validateMedicineEnquiryImage(file) {
  if (!file) return null
  if (!Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
    return 'Choose an image to attach to your enquiry.'
  }
  if (file.buffer.length > 5 * 1024 * 1024) {
    return 'Enquiry images must be 5 MB or smaller.'
  }
  const isValidSignature = Object.hasOwn(imageSignatures, file.mimetype)
    ? imageSignatures[file.mimetype](file.buffer)
    : false
  return isValidSignature ? null : 'Use a valid JPEG, PNG, or WebP image.'
}

export function validateMedicineEnquiryMessage(value) {
  if (typeof value !== 'string') return null
  const message = value.trim()
  return message.length >= 1 && message.length <= 2000 ? message : null
}
