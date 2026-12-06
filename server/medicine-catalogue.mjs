import { createHash } from 'node:crypto'
import { posix as posixPath } from 'node:path'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { XMLParser } from 'fast-xml-parser'

export const medicineCatalogueColumns = [
  'name',
  'category',
  'dosageForm',
  'brandName',
  'genericName',
  'composition',
  'strength',
  'manufacturer',
  'barcode',
  'referenceImageUrl',
  'packQuantity',
  'packUnit',
  'prescriptionRequired',
]

const fieldLimits = {
  name: 200,
  brandName: 200,
  genericName: 200,
  composition: 500,
  strength: 100,
  manufacturer: 200,
  packUnit: 50,
  category: 100,
  dosageForm: 100,
  barcode: 100,
  referenceImageUrl: 2048,
}

function plainText(value, maxLength) {
  if (typeof value !== 'string' && typeof value !== 'number') return ''
  return String(value).normalize('NFKC').trim().replace(/\s+/g, ' ').slice(0, maxLength + 1)
}

export function validateMedicineCatalogueFields(input) {
  const errors = []
  const value = {}
  for (const [field, maxLength] of Object.entries(fieldLimits)) {
    const text = plainText(input[field], maxLength)
    if (!text) {
      if (['brandName', 'category', 'barcode', 'referenceImageUrl'].includes(field)) {
        value[field] = text
        continue
      }
      errors.push(`${field} is required.`)
    } else if (text.length > maxLength) {
      errors.push(`${field} must be ${maxLength} characters or fewer.`)
    }
    value[field] = text
  }
  if (value.barcode && !/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(value.barcode)) {
    errors.push('barcode must contain only letters, numbers, dots, underscores, slashes, or hyphens.')
  }
  if (value.referenceImageUrl) {
    try {
      const url = new URL(value.referenceImageUrl)
      if (url.protocol !== 'https:' || url.username || url.password) throw new Error('invalid image URL')
    } catch {
      errors.push('referenceImageUrl must be a secure HTTPS URL.')
    }
  }

  const packQuantity = Number(input.packQuantity)
  if (!Number.isSafeInteger(packQuantity) || packQuantity < 1 || packQuantity > 1_000_000) {
    errors.push('packQuantity must be a positive whole number.')
  }
  value.packQuantity = packQuantity

  const prescriptionValue = input.prescriptionRequired
  if (typeof prescriptionValue === 'boolean') {
    value.prescriptionRequired = prescriptionValue
  } else if (prescriptionValue === 'true' || prescriptionValue === '1') {
    value.prescriptionRequired = true
  } else if (prescriptionValue === 'false' || prescriptionValue === '0' || prescriptionValue === '') {
    value.prescriptionRequired = false
  } else {
    errors.push('prescriptionRequired must be true or false.')
  }
  return { value, errors }
}

export function catalogueProductFingerprint(product) {
  const identity = [
    product.categoryId,
    product.dosageFormId,
    product.name,
    product.brandName,
    product.genericName,
    product.composition,
    product.strength,
    product.manufacturer,
    product.packQuantity,
    product.packUnit,
  ].map((item) => String(item ?? '').normalize('NFKC').trim().toLocaleLowerCase('en'))
  return createHash('sha256').update(JSON.stringify(identity)).digest('hex')
}

function parseCsv(text) {
  const rows = []
  let row = []
  let cell = ''
  let quoted = false
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        cell += '"'
        index += 1
      } else if (char === '"') {
        quoted = false
      } else {
        cell += char
      }
    } else if (char === '"' && cell.length === 0) {
      quoted = true
    } else if (char === ',') {
      row.push(cell)
      cell = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index += 1
      row.push(cell)
      if (row.some((value) => value.trim() !== '')) rows.push(row)
      row = []
      cell = ''
    } else {
      cell += char
    }
    if (cell.length > 10_000 || row.length > 50 || rows.length > 5_001) {
      throw new Error('The import file exceeds the supported cell or row limits.')
    }
  }
  if (quoted) throw new Error('The CSV file contains an unterminated quoted field.')
  row.push(cell)
  if (row.some((value) => value.trim() !== '')) rows.push(row)
  return rows
}

function checkZipBounds(buffer) {
  const minimum = Math.max(0, buffer.length - 65_557)
  let endOffset = -1
  for (let offset = buffer.length - 22; offset >= minimum; offset -= 1) {
    if (buffer.readUInt32LE(offset) === 0x06054b50) {
      endOffset = offset
      break
    }
  }
  if (endOffset < 0) throw new Error('The XLSX archive directory is missing or malformed.')
  const entryCount = buffer.readUInt16LE(endOffset + 10)
  const directorySize = buffer.readUInt32LE(endOffset + 12)
  let cursor = buffer.readUInt32LE(endOffset + 16)
  if (entryCount < 1 || entryCount > 100 || cursor + directorySize > endOffset) {
    throw new Error('The XLSX archive exceeds supported structure limits.')
  }
  let totalUncompressed = 0
  for (let index = 0; index < entryCount; index += 1) {
    if (cursor + 46 > buffer.length || buffer.readUInt32LE(cursor) !== 0x02014b50) {
      throw new Error('The XLSX archive directory is malformed.')
    }
    const compressedSize = buffer.readUInt32LE(cursor + 20)
    const uncompressedSize = buffer.readUInt32LE(cursor + 24)
    const nameLength = buffer.readUInt16LE(cursor + 28)
    const extraLength = buffer.readUInt16LE(cursor + 30)
    const commentLength = buffer.readUInt16LE(cursor + 32)
    if (cursor + 46 + nameLength + extraLength + commentLength > buffer.length) {
      throw new Error('The XLSX archive directory is malformed.')
    }
    const fileName = buffer.subarray(cursor + 46, cursor + 46 + nameLength).toString('utf8')
    if (fileName.startsWith('/') || fileName.includes('\\') || fileName.split('/').includes('..')) {
      throw new Error('The XLSX archive contains an invalid entry path.')
    }
    if (uncompressedSize > 8 * 1024 * 1024) {
      throw new Error('An XLSX archive entry exceeds the supported size limit.')
    }
    if (uncompressedSize > 1024 * 1024 && uncompressedSize > Math.max(1, compressedSize) * 100) {
      throw new Error('The XLSX archive compression ratio exceeds the supported limit.')
    }
    totalUncompressed += uncompressedSize
    if (totalUncompressed > 20 * 1024 * 1024) {
      throw new Error('The XLSX archive exceeds the supported expanded size limit.')
    }
    cursor += 46 + nameLength + extraLength + commentLength
  }
}

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  removeNSPrefix: true,
  parseTagValue: false,
  trimValues: true,
})

function asArray(value) {
  if (value === undefined || value === null) return []
  return Array.isArray(value) ? value : [value]
}

function textFromRichString(value) {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.map(textFromRichString).join('')
  if (value && typeof value === 'object') {
    if (value.t !== undefined) return textFromRichString(value.t)
    if (value.r !== undefined) return textFromRichString(value.r)
  }
  return ''
}

function columnIndex(reference) {
  const letters = String(reference ?? '').match(/^[A-Z]+/i)?.[0]
  if (!letters) throw new Error('The XLSX worksheet contains a cell without a column reference.')
  let index = 0
  for (const letter of letters.toUpperCase()) index = index * 26 + letter.charCodeAt(0) - 64
  return index - 1
}

function parseXlsx(buffer) {
  checkZipBounds(buffer)
  const files = unzipSync(new Uint8Array(buffer))
  const getText = (path) => {
    const file = files[path]
    return file ? strFromU8(file) : null
  }
  const workbookXml = getText('xl/workbook.xml')
  const relationshipsXml = getText('xl/_rels/workbook.xml.rels')
  if (!workbookXml || !relationshipsXml) throw new Error('The XLSX workbook structure is incomplete.')
  const workbook = xmlParser.parse(workbookXml)?.workbook
  const relationships = xmlParser.parse(relationshipsXml)?.Relationships
  const firstSheet = asArray(workbook?.sheets?.sheet)[0]
  if (!firstSheet) throw new Error('The XLSX workbook does not contain a worksheet.')
  const relationId = firstSheet['@_id']
  const relation = asArray(relationships?.Relationship)
    .find((item) => item['@_Id'] === relationId)
  if (!relation || typeof relation['@_Target'] !== 'string') {
    throw new Error('The XLSX worksheet relationship is invalid.')
  }
  const sheetPath = posixPath.normalize(posixPath.join('xl', relation['@_Target']))
  if (!sheetPath.startsWith('xl/worksheets/') || sheetPath.includes('../')) {
    throw new Error('The XLSX worksheet path is not supported.')
  }
  const sheetXml = getText(sheetPath)
  if (!sheetXml) throw new Error('The first XLSX worksheet is missing.')
  const sharedStringsXml = getText('xl/sharedStrings.xml')
  const sharedStrings = sharedStringsXml
    ? asArray(xmlParser.parse(sharedStringsXml)?.sst?.si).map(textFromRichString)
    : []
  const sheet = xmlParser.parse(sheetXml)?.worksheet
  const xmlRows = asArray(sheet?.sheetData?.row)
  const rows = []
  for (const xmlRow of xmlRows) {
    const values = []
    for (const cell of asArray(xmlRow.c)) {
      if (cell.f !== undefined) {
        throw new Error('Formula cells are not allowed in medicine catalogue imports.')
      }
      const index = columnIndex(cell['@_r'])
      let value = cell.v ?? ''
      if (cell['@_t'] === 's') {
        const sharedIndex = Number(value)
        if (!Number.isSafeInteger(sharedIndex) || sharedIndex < 0 || sharedIndex >= sharedStrings.length) {
          throw new Error('The XLSX workbook contains an invalid shared string reference.')
        }
        value = sharedStrings[sharedIndex]
      } else if (cell['@_t'] === 'inlineStr') {
        value = textFromRichString(cell.is)
      }
      values[index] = String(value)
    }
    const normalized = values.map((value) => value ?? '')
    if (normalized.some((value) => value.trim() !== '')) rows.push(normalized)
    if (rows.length > 5_001) throw new Error('The XLSX file exceeds the 5,000-row import limit.')
  }
  return rows
}

export function parseMedicineCatalogueFile({ buffer, fileName }) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
    throw new Error('The import file must be between 1 byte and 5 MB.')
  }
  const extension = posixPath.extname(String(fileName ?? '').toLowerCase())
  let rows
  if (extension === '.csv') {
    const text = buffer.toString('utf8').replace(/^\uFEFF/, '')
    if (text.includes('\u0000')) throw new Error('The CSV file must contain valid UTF-8 text.')
    rows = parseCsv(text)
  } else if (extension === '.xlsx') {
    rows = parseXlsx(buffer)
  } else {
    throw new Error('Only CSV and XLSX import files are supported.')
  }
  if (rows.length < 1) throw new Error('The import file does not contain a header row.')
  const headers = rows[0].map((header) => String(header).trim())
  const normalizedHeaders = headers.map((header) => header.replace(/[\s_-]/g, '').toLowerCase())
  const duplicates = normalizedHeaders.filter((header, index) => normalizedHeaders.indexOf(header) !== index)
  if (duplicates.length) throw new Error('The import file contains duplicate column names.')
  const requiredHeaders = ['name', 'category', 'dosageform', 'genericname', 'composition', 'strength', 'manufacturer', 'packquantity', 'packunit']
  const missing = requiredHeaders.filter((header) => !normalizedHeaders.includes(header))
  if (missing.length) {
    throw new Error(`The import file is missing required columns: ${missing.join(', ')}.`)
  }
  const indexByHeader = new Map(normalizedHeaders.map((header, index) => [header, index]))
  const dataRows = rows.slice(1).map((cells) => Object.fromEntries(
    medicineCatalogueColumns.map((column, index) => {
      const headerIndex = indexByHeader.get(column.replace(/[\s_-]/g, '').toLowerCase())
      return [column, headerIndex === undefined ? (index === 0 ? '' : '') : String(cells[headerIndex] ?? '').trim()]
    }),
  ))
  if (dataRows.length > 5_000) throw new Error('The import file exceeds the 5,000-row limit.')
  return { headers, rows: dataRows }
}

function xmlEscape(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&apos;',
  })[char])
}

function spreadsheetColumn(index) {
  let result = ''
  for (let current = index + 1; current > 0; current = Math.floor((current - 1) / 26)) {
    result = String.fromCharCode(65 + ((current - 1) % 26)) + result
  }
  return result
}

export function createMedicineCatalogueXlsxTemplate() {
  const headers = medicineCatalogueColumns
  const cells = headers.map((header, index) => (
    `<c r="${spreadsheetColumn(index)}1" t="inlineStr"><is><t>${xmlEscape(header)}</t></is></c>`
  )).join('')
  const files = {
    '[Content_Types].xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
      '</Types>',
    ),
    '_rels/.rels': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>',
    ),
    'xl/workbook.xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheets><sheet name="Medicine Catalogue" sheetId="1" r:id="rId1"/></sheets></workbook>',
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
      '</Relationships>',
    ),
    'xl/worksheets/sheet1.xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      `<sheetData><row r="1">${cells}</row></sheetData></worksheet>`,
    ),
  }
  return Buffer.from(zipSync(files))
}

export function createMedicineCatalogueCsvTemplate() {
  return Buffer.from(`${medicineCatalogueColumns.join(',')}\r\n`, 'utf8')
}
