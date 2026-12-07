import test from 'node:test'
import assert from 'node:assert/strict'
import {
  catalogueProductFingerprint,
  createMedicineCatalogueCsvTemplate,
  createMedicineCatalogueXlsxTemplate,
  parseMedicineCatalogueFile,
  validateMedicineCatalogueFields,
} from './medicine-catalogue.mjs'

test('CSV and XLSX templates round-trip through the catalogue importer', () => {
  for (const [fileName, buffer] of [
    ['catalogue.csv', createMedicineCatalogueCsvTemplate()],
    ['catalogue.xlsx', createMedicineCatalogueXlsxTemplate()],
  ]) {
    const parsed = parseMedicineCatalogueFile({ buffer, fileName })
    assert.equal(parsed.rows.length, 0)
    assert.deepEqual(parsed.headers, [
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
    ])
  }
})

test('CSV parser preserves quoted commas and rejects duplicate column headers', () => {
  const headers = createMedicineCatalogueCsvTemplate().toString('utf8').trim()
  const row = 'Example medicine,Tablets,Tablet,Brand,"Generic, extended",Example ingredient,10 mg,Manufacturer,123456789,,10,tablets,false'
  const parsed = parseMedicineCatalogueFile({
    buffer: Buffer.from(`${headers}\r\n${row}\r\n`),
    fileName: 'products.csv',
  })
  assert.equal(parsed.rows[0].genericName, 'Generic, extended')

  assert.throws(
    () => parseMedicineCatalogueFile({
      buffer: Buffer.from(`${headers},name\r\n`),
      fileName: 'duplicate.csv',
    }),
    /duplicate column names/i,
  )
})

test('catalogue field validation rejects unsupported values and fingerprints exact variants', () => {
  const valid = {
    name: 'Example medicine',
    category: 'Tablets',
    dosageForm: 'Tablet',
    brandName: '',
    genericName: 'Generic name',
    composition: 'Example ingredient',
    strength: '10 mg',
    manufacturer: 'Manufacturer',
    packQuantity: '10',
    packUnit: 'tablets',
    prescriptionRequired: 'false',
  }
  const result = validateMedicineCatalogueFields(valid)
  assert.deepEqual(result.errors, [])
  assert.equal(result.value.prescriptionRequired, false)
  assert.equal(result.value.barcode, '')
  assert.equal(result.value.referenceImageUrl, '')
  assert.ok(catalogueProductFingerprint({ ...result.value, categoryId: 1, dosageFormId: 2 }))
  assert.ok(validateMedicineCatalogueFields({ ...valid, packQuantity: '1.5' }).errors.length > 0)
  assert.ok(validateMedicineCatalogueFields({ ...valid, referenceImageUrl: 'http://example.test/image.png' }).errors.length > 0)
})

test('catalogue importer rejects oversized files and unsupported extensions', () => {
  assert.throws(
    () => parseMedicineCatalogueFile({ buffer: Buffer.alloc(5 * 1024 * 1024 + 1), fileName: 'large.csv' }),
    /between 1 byte and 5 MB/i,
  )
  assert.throws(
    () => parseMedicineCatalogueFile({ buffer: Buffer.from('data'), fileName: 'products.xls' }),
    /only csv and xlsx/i,
  )
})
