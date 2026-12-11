import { createHash } from 'node:crypto'
import { basename } from 'node:path'
import { catalogueProductFingerprint, parseMedicineCatalogueFile, validateMedicineCatalogueFields } from './medicine-catalogue.mjs'

const productFields = [
  'categoryId',
  'dosageFormId',
  'name',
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
  'dataSource',
  'licenseReference',
]

function positiveId(value) {
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null
}

function pagination(query) {
  const page = Number(query.page ?? 1)
  const pageSize = Number(query.pageSize ?? 30)
  if (!Number.isSafeInteger(page) || page < 1 || page > 100_000 ||
      !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 100) return null
  return { page, pageSize, offset: (page - 1) * pageSize }
}

function cleanText(value, maxLength) {
  return typeof value === 'string'
    ? value.normalize('NFKC').trim().replace(/\s+/g, ' ').slice(0, maxLength + 1)
    : ''
}

function approvedCatalogueSource(dataSource, licenseReference) {
  try {
    const sources = JSON.parse(process.env.MEDICINE_CATALOGUE_APPROVED_SOURCES || '[]')
    return Array.isArray(sources) && sources.some((source) =>
      source && typeof source.name === 'string' && typeof source.licenseReference === 'string' &&
      source.name.trim() === dataSource && source.licenseReference.trim() === licenseReference)
  } catch {
    return false
  }
}

function parseProductBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      Object.keys(body).some((key) => !productFields.includes(key))) {
    return { error: 'Provide only supported catalogue product fields.' }
  }
  const dataSource = cleanText(body.dataSource, 200)
  const licenseReference = cleanText(body.licenseReference, 300)
  if (!dataSource || dataSource.length > 200 || !licenseReference || licenseReference.length > 300) {
    return { error: 'A data source and licensing reference are required.' }
  }
  const validated = validateMedicineCatalogueFields({
    ...body,
    category: 'selected',
    dosageForm: 'selected',
  })
  if (validated.errors.length) return { error: validated.errors.join(' ') }
  const categoryId = positiveId(body.categoryId)
  const dosageFormId = positiveId(body.dosageFormId)
  if (!categoryId || !dosageFormId) return { error: 'Choose a supported category and dosage form.' }
  return {
    value: {
      ...validated.value,
      categoryId,
      dosageFormId,
      dataSource,
      licenseReference,
      brandName: validated.value.brandName || null,
    },
  }
}

async function validateCatalogueReferences(executor, value) {
  const [category, dosageForm] = await Promise.all([
    executor.query(
      `SELECT c.id, c.name
       FROM categories c
       WHERE c.id = $1 AND c.is_active
         AND NOT EXISTS (
           SELECT 1 FROM categories child WHERE child.parent_id = c.id AND child.is_active
         )`,
      [value.categoryId],
    ),
    executor.query(
      `SELECT f.id, f.name
       FROM medicine_dosage_forms f
       WHERE f.id = $1 AND f.is_active
         AND NOT EXISTS (
           SELECT 1 FROM medicine_dosage_forms child WHERE child.parent_id = f.id AND child.is_active
         )`,
      [value.dosageFormId],
    ),
  ])
  return category.rows[0] && dosageForm.rows[0]
    ? { category: category.rows[0], dosageForm: dosageForm.rows[0] }
    : null
}

async function writeCatalogueAudit(executor, actorId, action, entityType, entityId, details = {}) {
  await executor.query(
    `INSERT INTO medicine_catalogue_audit (actor_user_id, action, entity_type, entity_id, details)
     VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [actorId, action, entityType, entityId, JSON.stringify(details)],
  )
}

async function findExistingVariants(executor, products) {
  if (!products.length) return new Map()
  const result = await executor.query(
    `WITH incoming AS (
       SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(
         row_number integer, category_id bigint, dosage_form_id bigint, name text,
         brand_name text, generic_name text, composition text, strength text,
         manufacturer text, pack_quantity integer, pack_unit text
       )
     )
     SELECT i.row_number AS "rowNumber", p.id::int AS "productId"
     FROM incoming i
     JOIN medicine_catalogue_products p
       ON p.category_id = i.category_id
      AND p.dosage_form_id = i.dosage_form_id
      AND lower(btrim(p.name)) = lower(btrim(i.name))
      AND lower(btrim(coalesce(p.brand_name, ''))) = lower(btrim(coalesce(i.brand_name, '')))
      AND lower(btrim(p.generic_name)) = lower(btrim(i.generic_name))
      AND lower(btrim(p.composition)) = lower(btrim(i.composition))
      AND lower(btrim(p.strength)) = lower(btrim(i.strength))
      AND lower(btrim(p.manufacturer)) = lower(btrim(i.manufacturer))
      AND p.pack_quantity = i.pack_quantity
      AND lower(btrim(p.pack_unit)) = lower(btrim(i.pack_unit))`,
    [JSON.stringify(products)],
  )
  return new Map(result.rows.map((row) => [row.rowNumber, row.productId]))
}

async function insertCatalogueProduct(executor, value, actorId, references, status = 'pending') {
  const inserted = await executor.query(
    `INSERT INTO medicine_catalogue_products
       (category_id, dosage_form_id, name, brand_name, generic_name, composition,
        strength, manufacturer, barcode, reference_image_url, pack_quantity, pack_unit, prescription_required,
        status, data_source, license_reference, created_by, updated_by,
        reviewed_by, reviewed_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $17,
        NULL, NULL)
     RETURNING id::int AS id`,
    [
      references.category.id,
      references.dosageForm.id,
      value.name,
      value.brandName,
      value.genericName,
      value.composition,
      value.strength,
      value.manufacturer,
      value.barcode || null,
      value.referenceImageUrl || null,
      value.packQuantity,
      value.packUnit,
      value.prescriptionRequired,
      status,
      value.dataSource,
      value.licenseReference,
      actorId,
    ],
  )
  return inserted.rows[0].id
}

function catalogueRequestFields(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: 'Provide a medicine request.' }
  const allowed = ['name', 'brandName', 'genericName', 'composition', 'strength', 'dosageForm', 'manufacturer', 'packDescription', 'note']
  if (Object.keys(body).some((key) => !allowed.includes(key))) return { error: 'Provide only supported medicine request fields.' }
  const value = {
    name: cleanText(body.name, 200),
    brandName: cleanText(body.brandName, 200) || null,
    genericName: cleanText(body.genericName, 200),
    composition: cleanText(body.composition, 500) || null,
    strength: cleanText(body.strength, 100) || null,
    dosageForm: cleanText(body.dosageForm, 100) || null,
    manufacturer: cleanText(body.manufacturer, 200) || null,
    packDescription: cleanText(body.packDescription, 200) || null,
    note: cleanText(body.note, 1000) || null,
  }
  if (!value.name || value.name.length > 200 || !value.genericName || value.genericName.length > 200 ||
      Object.entries(value).some(([field, item]) => item && item.length > (field === 'note' ? 1000 : 500))) {
    return { error: 'Medicine name and generic name are required; text fields must be within their supported lengths.' }
  }
  return { value }
}

function productSelect() {
  return `SELECT p.id::int AS id, p.name, p.brand_name AS "brandName",
    p.generic_name AS "genericName", p.composition, p.strength,
    p.barcode, p.reference_image_url AS "referenceImageUrl",
    p.manufacturer, p.pack_quantity AS "packQuantity", p.pack_unit AS "packUnit",
    p.prescription_required AS "prescriptionRequired", p.status,
    p.data_source AS "dataSource", p.license_reference AS "licenseReference",
    p.category_id::int AS "categoryId", c.name AS category,
    p.dosage_form_id::int AS "dosageFormId", f.name AS "dosageForm",
    p.rejection_reason AS "rejectionReason", p.created_at AS "createdAt",
    p.updated_at AS "updatedAt", p.reviewed_at AS "reviewedAt"
    FROM medicine_catalogue_products p
    JOIN categories c ON c.id = p.category_id
    JOIN medicine_dosage_forms f ON f.id = p.dosage_form_id`
}

function requestSelect() {
  return `SELECT r.id::int AS id, r.name, r.brand_name AS "brandName",
    r.generic_name AS "genericName", r.composition, r.strength,
    r.dosage_form AS "dosageForm", r.manufacturer,
    r.pack_description AS "packDescription", r.note, r.status,
    r.pharmacy_id::int AS "pharmacyId", p.name AS "pharmacyName",
    r.linked_product_id::int AS "linkedProductId", r.review_reason AS "reviewReason",
    r.created_at AS "createdAt", r.reviewed_at AS "reviewedAt"
    FROM medicine_catalogue_requests r
    JOIN pharmacies p ON p.id = r.pharmacy_id`
}

export function createMedicineCatalogueRouter({ express, pool, requireAdmin, requireOwner, upload }) {
  const router = express.Router()

  router.get('/api/admin/medicine-catalogue/source-status', requireAdmin, (_request, response) => {
    let sources = []
    try {
      const configured = JSON.parse(process.env.MEDICINE_CATALOGUE_APPROVED_SOURCES || '[]')
      if (Array.isArray(configured)) {
        sources = configured
          .filter((source) => source && typeof source.name === 'string' && typeof source.licenseReference === 'string')
          .map(({ name, licenseReference }) => ({ name: name.trim(), licenseReference: licenseReference.trim() }))
      }
    } catch {
      sources = []
    }
    response.set('Cache-Control', 'no-store')
    response.json({ configured: sources.length > 0, sources })
  })

  router.get('/api/admin/medicine-catalogue/categories', requireAdmin, async (_request, response, next) => {
    try {
      const [categories, forms] = await Promise.all([
        pool.query('SELECT id::int AS id, name, parent_id::int AS "parentId", is_active AS "isActive", sort_order AS "sortOrder" FROM categories ORDER BY parent_id NULLS FIRST, sort_order, lower(name)'),
        pool.query('SELECT id::int AS id, name, parent_id::int AS "parentId", is_active AS "isActive", sort_order AS "sortOrder" FROM medicine_dosage_forms ORDER BY parent_id NULLS FIRST, sort_order, lower(name)'),
      ])
      response.set('Cache-Control', 'no-store')
      response.json({ categories: categories.rows, dosageForms: forms.rows })
    } catch (error) {
      next(error)
    }
  })

  router.post('/api/admin/medicine-catalogue/categories', requireAdmin, async (request, response, next) => {
    const name = cleanText(request.body?.name, 100)
    const description = cleanText(request.body?.description, 500)
    const parentId = request.body?.parentId === null || request.body?.parentId === undefined || request.body?.parentId === ''
      ? null
      : positiveId(request.body.parentId)
    if (!name || name.length > 100 || description.length > 500 ||
        (request.body?.parentId !== null && request.body?.parentId !== undefined && request.body?.parentId !== '' && !parentId) ||
        Object.keys(request.body ?? {}).some((key) => !['name', 'description', 'parentId'].includes(key))) {
      return response.status(400).json({ error: 'Provide a valid category name, optional description, and parent.' })
    }
    try {
      if (parentId) {
        const parent = await pool.query('SELECT 1 FROM categories WHERE id = $1 AND is_active', [parentId])
        if (!parent.rowCount) return response.status(400).json({ error: 'Choose an active parent category.' })
      }
      const result = await pool.query(
        `INSERT INTO categories (name, description, parent_id)
         VALUES ($1, $2, $3)
         RETURNING id::int AS id, name, parent_id::int AS "parentId"`,
        [name, description || null, parentId],
      )
      await writeCatalogueAudit(pool, request.user.id, 'category_created', 'product', result.rows[0].id, { name, parentId })
      response.status(201).json(result.rows[0])
    } catch (error) {
      if (error.code === '23505') return response.status(409).json({ error: 'A category with this name already exists.' })
      next(error)
    }
  })

  router.patch('/api/admin/medicine-catalogue/categories/:id', requireAdmin, async (request, response, next) => {
    const id = positiveId(request.params.id)
    const body = request.body
    const name = Object.hasOwn(body ?? {}, 'name') ? cleanText(body.name, 100) : null
    const isActive = Object.hasOwn(body ?? {}, 'isActive') ? body.isActive : null
    const parentProvided = Object.hasOwn(body ?? {}, 'parentId')
    const parentId = !parentProvided || body.parentId === null || body.parentId === ''
      ? null
      : positiveId(body.parentId)
    if (!id || !body || typeof body !== 'object' || Array.isArray(body) ||
        Object.keys(body).some((key) => !['name', 'parentId', 'isActive'].includes(key)) ||
        (name !== null && (!name || name.length > 100)) ||
        (isActive !== null && typeof isActive !== 'boolean') ||
        (parentProvided && body.parentId !== null && body.parentId !== '' && !parentId) ||
        (name === null && isActive === null && !parentProvided)) {
      return response.status(400).json({ error: 'Provide a valid category name, parent, or active status.' })
    }
    try {
      if (parentId) {
        const parent = await pool.query(
          'SELECT 1 FROM categories WHERE id = $1 AND is_active AND parent_id IS NULL AND id <> $2',
          [parentId, id],
        )
        if (!parent.rowCount) return response.status(400).json({ error: 'Choose a different active top-level category.' })
      }
      if (isActive === false) {
        const children = await pool.query(
          'SELECT 1 FROM categories WHERE parent_id = $1 AND is_active LIMIT 1',
          [id],
        )
        if (children.rowCount) return response.status(409).json({ error: 'Deactivate or move active child categories first.' })
      }
      const result = await pool.query(
        `UPDATE categories
         SET name = COALESCE($2, name),
             parent_id = CASE WHEN $3 THEN $4 ELSE parent_id END,
             is_active = COALESCE($5, is_active)
         WHERE id = $1
         RETURNING id::int AS id, name, parent_id::int AS "parentId", is_active AS "isActive"`,
        [id, name, parentProvided, parentId, isActive],
      )
      if (!result.rowCount) return response.status(404).json({ error: 'Category was not found.' })
      await writeCatalogueAudit(pool, request.user.id, 'category_updated', 'product', id, {
        name: result.rows[0].name,
        parentId: result.rows[0].parentId,
        isActive: result.rows[0].isActive,
      })
      response.json(result.rows[0])
    } catch (error) {
      if (error.code === '23505') return response.status(409).json({ error: 'A category with this name already exists.' })
      next(error)
    }
  })

  router.post('/api/admin/medicine-catalogue/dosage-forms', requireAdmin, async (request, response, next) => {
    const name = cleanText(request.body?.name, 100)
    const parentId = request.body?.parentId === null || request.body?.parentId === undefined || request.body?.parentId === ''
      ? null
      : positiveId(request.body.parentId)
    if (!name || name.length > 100 ||
        (request.body?.parentId !== null && request.body?.parentId !== undefined && request.body?.parentId !== '' && !parentId) ||
        Object.keys(request.body ?? {}).some((key) => !['name', 'parentId'].includes(key))) {
      return response.status(400).json({ error: 'Provide a valid dosage form name and optional parent.' })
    }
    try {
      if (parentId) {
        const parent = await pool.query('SELECT 1 FROM medicine_dosage_forms WHERE id = $1 AND is_active', [parentId])
        if (!parent.rowCount) return response.status(400).json({ error: 'Choose an active dosage-form parent.' })
      }
      const result = await pool.query(
        `INSERT INTO medicine_dosage_forms (name, parent_id)
         VALUES ($1, $2)
         RETURNING id::int AS id, name, parent_id::int AS "parentId"`,
        [name, parentId],
      )
      await writeCatalogueAudit(pool, request.user.id, 'dosage_form_created', 'product', result.rows[0].id, { name, parentId })
      response.status(201).json(result.rows[0])
    } catch (error) {
      if (error.code === '23505') return response.status(409).json({ error: 'A dosage form with this name already exists.' })
      next(error)
    }
  })

  router.patch('/api/admin/medicine-catalogue/dosage-forms/:id', requireAdmin, async (request, response, next) => {
    const id = positiveId(request.params.id)
    const body = request.body
    const name = Object.hasOwn(body ?? {}, 'name') ? cleanText(body.name, 100) : null
    const isActive = Object.hasOwn(body ?? {}, 'isActive') ? body.isActive : null
    const parentProvided = Object.hasOwn(body ?? {}, 'parentId')
    const parentId = !parentProvided || body.parentId === null || body.parentId === ''
      ? null
      : positiveId(body.parentId)
    if (!id || !body || typeof body !== 'object' || Array.isArray(body) ||
        Object.keys(body).some((key) => !['name', 'parentId', 'isActive'].includes(key)) ||
        (name !== null && (!name || name.length > 100)) ||
        (isActive !== null && typeof isActive !== 'boolean') ||
        (parentProvided && body.parentId !== null && body.parentId !== '' && !parentId) ||
        (name === null && isActive === null && !parentProvided)) {
      return response.status(400).json({ error: 'Provide a valid dosage-form name, parent, or active status.' })
    }
    try {
      if (parentId) {
        const parent = await pool.query(
          'SELECT 1 FROM medicine_dosage_forms WHERE id = $1 AND is_active AND parent_id IS NULL AND id <> $2',
          [parentId, id],
        )
        if (!parent.rowCount) return response.status(400).json({ error: 'Choose a different active top-level dosage form.' })
      }
      if (isActive === false) {
        const children = await pool.query(
          'SELECT 1 FROM medicine_dosage_forms WHERE parent_id = $1 AND is_active LIMIT 1',
          [id],
        )
        if (children.rowCount) return response.status(409).json({ error: 'Deactivate or move active child dosage forms first.' })
      }
      const result = await pool.query(
        `UPDATE medicine_dosage_forms
         SET name = COALESCE($2, name),
             parent_id = CASE WHEN $3 THEN $4 ELSE parent_id END,
             is_active = COALESCE($5, is_active),
             updated_at = now()
         WHERE id = $1
         RETURNING id::int AS id, name, parent_id::int AS "parentId", is_active AS "isActive"`,
        [id, name, parentProvided, parentId, isActive],
      )
      if (!result.rowCount) return response.status(404).json({ error: 'Dosage form was not found.' })
      await writeCatalogueAudit(pool, request.user.id, 'dosage_form_updated', 'product', id, {
        name: result.rows[0].name,
        parentId: result.rows[0].parentId,
        isActive: result.rows[0].isActive,
      })
      response.json(result.rows[0])
    } catch (error) {
      if (error.code === '23505') return response.status(409).json({ error: 'A dosage form with this name already exists.' })
      next(error)
    }
  })

  router.get('/api/admin/medicine-catalogue', requireAdmin, async (request, response, next) => {
    const page = pagination(request.query)
    const status = typeof request.query.status === 'string' ? request.query.status : 'all'
    const search = typeof request.query.q === 'string' ? request.query.q.trim().slice(0, 200) : ''
    if (!page || !['all', 'pending', 'approved', 'rejected', 'inactive'].includes(status)) {
      return response.status(400).json({ error: 'Choose a supported catalogue filter and pagination range.' })
    }
    try {
      const result = await pool.query(
        `${productSelect()}
         WHERE ($1 = 'all' OR p.status = $1)
           AND ($2 = '' OR
             to_tsvector('simple', concat_ws(' ', p.name, p.brand_name, p.generic_name, p.composition, p.strength, p.manufacturer, p.barcode))
               @@ websearch_to_tsquery('simple', $2) OR
             lower(p.name) LIKE lower($3) OR
             lower(coalesce(p.brand_name, '')) LIKE lower($3) OR
             lower(p.generic_name) LIKE lower($3) OR
             lower(p.composition) LIKE lower($3) OR
             lower(p.strength) LIKE lower($3) OR
             lower(p.manufacturer) LIKE lower($3) OR
             lower(coalesce(p.barcode, '')) = lower($2))
         ORDER BY p.created_at DESC, p.id DESC
         LIMIT $4 OFFSET $5`,
        [status, search, `${search}%`, page.pageSize, page.offset],
      )
      const count = await pool.query(
        `SELECT COUNT(*)::int AS total
         FROM medicine_catalogue_products p
         WHERE ($1 = 'all' OR p.status = $1)
           AND ($2 = '' OR
             to_tsvector('simple', concat_ws(' ', p.name, p.brand_name, p.generic_name, p.composition, p.strength, p.manufacturer, p.barcode))
               @@ websearch_to_tsquery('simple', $2) OR
             lower(p.name) LIKE lower($3) OR
             lower(coalesce(p.brand_name, '')) LIKE lower($3) OR
             lower(p.generic_name) LIKE lower($3) OR
             lower(p.composition) LIKE lower($3) OR
             lower(p.strength) LIKE lower($3) OR
             lower(p.manufacturer) LIKE lower($3) OR
             lower(coalesce(p.barcode, '')) = lower($2))`,
        [status, search, `${search}%`],
      )
      response.set('Cache-Control', 'no-store')
      response.json({ items: result.rows, total: count.rows[0].total, ...page, pages: Math.ceil(count.rows[0].total / page.pageSize) })
    } catch (error) {
      next(error)
    }
  })

  router.post('/api/admin/medicine-catalogue', requireAdmin, async (request, response, next) => {
    const parsed = parseProductBody(request.body)
    if (parsed.error) return response.status(400).json({ error: parsed.error })
    const value = parsed.value
    if (!approvedCatalogueSource(value.dataSource, value.licenseReference)) {
      return response.status(503).json({
        error: 'Product entry is disabled until this exact approved and licensed source is configured.',
        code: 'MEDICINE_CATALOGUE_SOURCE_NOT_CONFIGURED',
      })
    }
    let client
    try {
      client = await pool.connect()
      await client.query('BEGIN')
      const references = await validateCatalogueReferences(client, value)
      if (!references) {
        await client.query('ROLLBACK')
        return response.status(400).json({ error: 'Choose an active leaf category and dosage form.' })
      }
      const id = await insertCatalogueProduct(client, value, request.user.id, references)
      const created = await client.query(`${productSelect()} WHERE p.id = $1`, [id])
      await writeCatalogueAudit(client, request.user.id, 'product_created', 'product', id, { status: 'pending' })
      await client.query('COMMIT')
      response.status(201).json(created.rows[0])
    } catch (error) {
      if (client) await client.query('ROLLBACK')
      if (error.code === '23505') return response.status(409).json({ error: 'An exact catalogue variant already exists.' })
      next(error)
    } finally {
      client?.release()
    }
  })

  router.patch('/api/admin/medicine-catalogue/:id', requireAdmin, async (request, response, next) => {
    const id = positiveId(request.params.id)
    const parsed = parseProductBody(request.body)
    if (!id || parsed.error) return response.status(400).json({ error: parsed.error || 'Invalid catalogue product ID.' })
    const value = parsed.value
    if (!approvedCatalogueSource(value.dataSource, value.licenseReference)) {
      return response.status(503).json({
        error: 'Product edits are disabled until this exact approved and licensed source is configured.',
        code: 'MEDICINE_CATALOGUE_SOURCE_NOT_CONFIGURED',
      })
    }
    let client
    try {
      client = await pool.connect()
      await client.query('BEGIN')
      const references = await validateCatalogueReferences(client, value)
      if (!references) {
        await client.query('ROLLBACK')
        return response.status(400).json({ error: 'Choose an active leaf category and dosage form.' })
      }
      const result = await client.query(
        `UPDATE medicine_catalogue_products
         SET category_id = $2, dosage_form_id = $3, name = $4, brand_name = $5,
           generic_name = $6, composition = $7, strength = $8, manufacturer = $9,
           barcode = $10, reference_image_url = $11, pack_quantity = $12, pack_unit = $13,
           prescription_required = $14, data_source = $15, license_reference = $16,
           updated_by = $17, updated_at = now()
         WHERE id = $1 RETURNING id::int AS id, status`,
        [id, value.categoryId, value.dosageFormId, value.name, value.brandName,
          value.genericName, value.composition, value.strength, value.manufacturer,
          value.barcode || null, value.referenceImageUrl || null, value.packQuantity,
          value.packUnit, value.prescriptionRequired,
          value.dataSource, value.licenseReference, request.user.id],
      )
      if (!result.rowCount) {
        await client.query('ROLLBACK')
        return response.status(404).json({ error: 'Catalogue product was not found.' })
      }
      await writeCatalogueAudit(client, request.user.id, 'product_updated', 'product', id, { status: result.rows[0].status })
      await client.query('COMMIT')
      response.json(result.rows[0])
    } catch (error) {
      if (client) await client.query('ROLLBACK')
      if (error.code === '23505') return response.status(409).json({ error: 'An exact catalogue variant already exists.' })
      next(error)
    } finally {
      client?.release()
    }
  })

  router.post('/api/admin/medicine-catalogue/:id/decision', requireAdmin, async (request, response, next) => {
    const id = positiveId(request.params.id)
    const decision = request.body?.decision
    const reason = cleanText(request.body?.reason, 500)
    if (!id || !['approved', 'rejected', 'inactive'].includes(decision) ||
        Object.keys(request.body ?? {}).some((key) => !['decision', 'reason'].includes(key))) {
      return response.status(400).json({ error: 'Choose an approved, rejected, or inactive catalogue decision.' })
    }
    if (decision === 'rejected' && reason.length < 3) {
      return response.status(400).json({ error: 'A rejection reason between 3 and 500 characters is required.' })
    }
    let client
    try {
      client = await pool.connect()
      await client.query('BEGIN')
      const current = await client.query(
        'SELECT data_source AS "dataSource", license_reference AS "licenseReference" FROM medicine_catalogue_products WHERE id = $1 FOR UPDATE',
        [id],
      )
      if (!current.rowCount) {
        await client.query('ROLLBACK')
        return response.status(404).json({ error: 'Catalogue product was not found.' })
      }
      if (decision === 'approved' &&
          !approvedCatalogueSource(current.rows[0].dataSource, current.rows[0].licenseReference)) {
        await client.query('ROLLBACK')
        return response.status(503).json({
          error: 'This product cannot be approved until its exact licensed data source is configured.',
          code: 'MEDICINE_CATALOGUE_SOURCE_NOT_CONFIGURED',
        })
      }
      const result = await client.query(
        `UPDATE medicine_catalogue_products
         SET status = $2, rejection_reason = CASE WHEN $2 = 'rejected' THEN $3 ELSE NULL END,
           reviewed_by = $4, reviewed_at = now(), updated_by = $4, updated_at = now()
         WHERE id = $1
         RETURNING id::int AS id, status, rejection_reason AS "rejectionReason", reviewed_at AS "reviewedAt"`,
        [id, decision, decision === 'rejected' ? reason : null, request.user.id],
      )
      await writeCatalogueAudit(client, request.user.id, `product_${decision}`, 'product', id, {
        reason: decision === 'rejected' ? reason : null,
      })
      await client.query('COMMIT')
      response.json(result.rows[0])
    } catch (error) {
      if (client) await client.query('ROLLBACK')
      next(error)
    } finally {
      client?.release()
    }
  })

  router.get('/api/admin/medicine-catalogue/requests', requireAdmin, async (request, response, next) => {
    const page = pagination(request.query)
    const status = typeof request.query.status === 'string' ? request.query.status : 'pending'
    if (!page || !['all', 'pending', 'approved', 'rejected'].includes(status)) {
      return response.status(400).json({ error: 'Choose a supported request status and pagination range.' })
    }
    try {
      const result = await pool.query(
        `${requestSelect()} WHERE ($1 = 'all' OR r.status = $1)
         ORDER BY r.created_at DESC, r.id DESC LIMIT $2 OFFSET $3`,
        [status, page.pageSize, page.offset],
      )
      const count = await pool.query(
        'SELECT COUNT(*)::int AS total FROM medicine_catalogue_requests WHERE $1 = \'all\' OR status = $1',
        [status],
      )
      response.set('Cache-Control', 'no-store')
      response.json({ items: result.rows, total: count.rows[0].total, ...page })
    } catch (error) {
      next(error)
    }
  })

  router.post('/api/admin/medicine-catalogue/requests/:id/decision', requireAdmin, async (request, response, next) => {
    const id = positiveId(request.params.id)
    const decision = request.body?.decision
    const reason = cleanText(request.body?.reason, 500)
    const productId = request.body?.catalogueProductId === undefined
      ? null
      : positiveId(request.body.catalogueProductId)
    if (!id || !['approved', 'rejected'].includes(decision) ||
        Object.keys(request.body ?? {}).some((key) => !['decision', 'reason', 'catalogueProductId'].includes(key)) ||
        (request.body?.catalogueProductId !== undefined && !productId)) {
      return response.status(400).json({ error: 'Choose an approved or rejected request decision.' })
    }
    if (decision === 'rejected' && reason.length < 3) {
      return response.status(400).json({ error: 'A rejection reason between 3 and 500 characters is required.' })
    }
    let client
    try {
      client = await pool.connect()
      await client.query('BEGIN')
      const requestRow = await client.query(
        'SELECT id, status FROM medicine_catalogue_requests WHERE id = $1 FOR UPDATE',
        [id],
      )
      if (!requestRow.rowCount) {
        await client.query('ROLLBACK')
        return response.status(404).json({ error: 'Medicine catalogue request was not found.' })
      }
      if (requestRow.rows[0].status !== 'pending') {
        await client.query('ROLLBACK')
        return response.status(409).json({ error: 'This medicine request has already been reviewed.' })
      }
      if (decision === 'approved' && !productId) {
        await client.query('ROLLBACK')
        return response.status(400).json({ error: 'Link an approved catalogue product before resolving this request.' })
      }
      if (decision === 'approved') {
        const linked = await client.query(
          "SELECT id FROM medicine_catalogue_products WHERE id = $1 AND status = 'approved'",
          [productId],
        )
        if (!linked.rowCount) {
          await client.query('ROLLBACK')
          return response.status(400).json({ error: 'The linked product must already be approved.' })
        }
      }
      const result = await client.query(
        `UPDATE medicine_catalogue_requests
         SET status = $2, linked_product_id = $3,
           reviewed_by = $4, reviewed_at = now(), review_reason = $5, updated_at = now()
         WHERE id = $1
         RETURNING id::int AS id, status, linked_product_id::int AS "linkedProductId",
           review_reason AS "reviewReason", reviewed_at AS "reviewedAt"`,
        [id, decision, decision === 'approved' ? productId : null, request.user.id,
          decision === 'rejected' ? reason : null],
      )
      await writeCatalogueAudit(client, request.user.id, `request_${decision}`, 'request', id, {
        linkedProductId: decision === 'approved' ? productId : null,
        reason: decision === 'rejected' ? reason : null,
      })
      await client.query('COMMIT')
      response.json(result.rows[0])
    } catch (error) {
      if (client) await client.query('ROLLBACK')
      next(error)
    } finally {
      client?.release()
    }
  })

  router.get('/api/admin/medicine-catalogue/imports/template.csv', requireAdmin, (_request, response) => {
    response.set({
      'Content-Disposition': 'attachment; filename="pharma-plus-medicine-catalogue-template.csv"',
      'Content-Type': 'text/csv; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
    })
    response.send(createMedicineCatalogueCsvTemplate())
  })
  router.get('/api/admin/medicine-catalogue/imports/template.xlsx', requireAdmin, (_request, response) => {
    response.set({
      'Content-Disposition': 'attachment; filename="pharma-plus-medicine-catalogue-template.xlsx"',
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'X-Content-Type-Options': 'nosniff',
    })
    response.send(createMedicineCatalogueXlsxTemplate())
  })

  router.get('/api/admin/medicine-catalogue/imports', requireAdmin, async (request, response, next) => {
    const page = pagination(request.query)
    if (!page) return response.status(400).json({ error: 'Choose a supported import history pagination range.' })
    try {
      const result = await pool.query(
        `SELECT i.id::int AS id, i.file_name AS "fileName", i.file_sha256 AS "fileSha256",
          i.data_source AS "dataSource", i.license_reference AS "licenseReference",
          i.license_confirmed AS "licenseConfirmed", i.status, i.total_rows AS "totalRows",
          i.valid_rows AS "validRows", i.invalid_rows AS "invalidRows",
          i.duplicate_rows AS "duplicateRows", i.created_at AS "createdAt",
          i.committed_at AS "committedAt", u.full_name AS "uploadedBy"
         FROM medicine_catalogue_imports i
         LEFT JOIN user_accounts u ON u.id = i.uploaded_by
         ORDER BY i.created_at DESC, i.id DESC LIMIT $1 OFFSET $2`,
        [page.pageSize, page.offset],
      )
      response.set('Cache-Control', 'no-store')
      response.json({ items: result.rows, ...page })
    } catch (error) {
      next(error)
    }
  })

  router.post(
    '/api/admin/medicine-catalogue/imports',
    requireAdmin,
    upload.single('file'),
    async (request, response, next) => {
      const dataSource = cleanText(request.body?.dataSource, 200)
      const licenseReference = cleanText(request.body?.licenseReference, 300)
      const licenseConfirmed = request.body?.licenseConfirmed === 'true'
      if (!request.file || !dataSource || dataSource.length > 200 ||
          !licenseReference || licenseReference.length > 300) {
        return response.status(400).json({ error: 'Choose a file and provide its source and licensing reference.' })
      }
      let parsed
      try {
        parsed = parseMedicineCatalogueFile({
          buffer: request.file.buffer,
          fileName: request.file.originalname,
        })
      } catch (error) {
        return response.status(400).json({ error: error instanceof Error ? error.message : 'The import file could not be parsed.' })
      }
      let client
      try {
        client = await pool.connect()
        await client.query('BEGIN')
        const [categoryResult, formResult] = await Promise.all([
          client.query('SELECT id, name, parent_id FROM categories WHERE is_active'),
          client.query('SELECT id, name, parent_id FROM medicine_dosage_forms WHERE is_active'),
        ])
        const categoryByName = new Map(categoryResult.rows.map((row) => [row.name.toLocaleLowerCase('en'), row]))
        const formByName = new Map(formResult.rows.map((row) => [row.name.toLocaleLowerCase('en'), row]))
        const categoryParents = new Set(categoryResult.rows.map((row) => row.parent_id).filter(Boolean))
        const formParents = new Set(formResult.rows.map((row) => row.parent_id).filter(Boolean))
        const prepared = []
        const fingerprints = new Map()
        for (let index = 0; index < parsed.rows.length; index += 1) {
          const row = parsed.rows[index]
          const validated = validateMedicineCatalogueFields(row)
          const errors = [...validated.errors]
          const category = categoryByName.get(cleanText(row.category, 100).toLocaleLowerCase('en'))
          const dosageForm = formByName.get(cleanText(row.dosageForm, 100).toLocaleLowerCase('en'))
          if (!category) errors.push('Choose an active category from the template reference list.')
          else if (categoryParents.has(category.id)) errors.push('Choose a leaf category.')
          if (!dosageForm) errors.push('Choose an active dosage form from the template reference list.')
          else if (formParents.has(dosageForm.id)) errors.push('Choose a leaf dosage form.')
          const value = {
            ...validated.value,
            categoryId: category?.id ?? null,
            dosageFormId: dosageForm?.id ?? null,
            dataSource,
            licenseReference,
          }
          if (errors.length === 0) {
            const fingerprint = catalogueProductFingerprint(value)
            if (fingerprints.has(fingerprint)) {
              errors.push(`Duplicate of import row ${fingerprints.get(fingerprint)}.`)
            } else {
              fingerprints.set(fingerprint, index + 2)
            }
          }
          prepared.push({
            rowNumber: index + 2,
            value,
            rowData: { ...row, categoryId: category?.id ?? null, dosageFormId: dosageForm?.id ?? null },
            errors,
            duplicateProductId: null,
            status: errors.length ? 'invalid' : 'ready',
          })
        }
        const candidates = prepared.filter((item) => item.status === 'ready')
        const duplicates = await findExistingVariants(client, candidates.map((item) => ({
          row_number: item.rowNumber,
          category_id: item.value.categoryId,
          dosage_form_id: item.value.dosageFormId,
          name: item.value.name,
          brand_name: item.value.brandName,
          generic_name: item.value.genericName,
          composition: item.value.composition,
          strength: item.value.strength,
          manufacturer: item.value.manufacturer,
          pack_quantity: item.value.packQuantity,
          pack_unit: item.value.packUnit,
        })))
        for (const candidate of candidates) {
          let duplicateId = duplicates.get(candidate.rowNumber)
          if (!duplicateId) {
            const exact = await client.query(
              `SELECT id::int AS id
               FROM medicine_catalogue_products
               WHERE category_id = $1 AND dosage_form_id = $2
                 AND lower(btrim(name)) = lower(btrim($3))
                 AND lower(btrim(coalesce(brand_name, ''))) = lower(btrim(coalesce($4, '')))
                 AND lower(btrim(generic_name)) = lower(btrim($5))
                 AND lower(btrim(composition)) = lower(btrim($6))
                 AND lower(btrim(strength)) = lower(btrim($7))
                 AND lower(btrim(manufacturer)) = lower(btrim($8))
                 AND pack_quantity = $9
                 AND lower(btrim(pack_unit)) = lower(btrim($10))
               LIMIT 1`,
              [candidate.value.categoryId, candidate.value.dosageFormId, candidate.value.name,
                candidate.value.brandName, candidate.value.genericName, candidate.value.composition,
                candidate.value.strength, candidate.value.manufacturer, candidate.value.packQuantity,
                candidate.value.packUnit],
            )
            duplicateId = exact.rows[0]?.id
          }
          if (duplicateId) {
            candidate.duplicateProductId = duplicateId
            candidate.status = 'duplicate'
            candidate.errors.push(`Exact variant already exists as catalogue product ${duplicateId}.`)
          }
        }
        const fileHash = createHash('sha256').update(request.file.buffer).digest('hex')
        const fileName = basename(request.file.originalname).replace(/[^\w.-]/g, '_').slice(0, 255) || 'catalogue-import'
        const counts = {
          total: prepared.length,
          valid: prepared.filter((item) => item.status === 'ready').length,
          invalid: prepared.filter((item) => item.status === 'invalid').length,
          duplicates: prepared.filter((item) => item.status === 'duplicate').length,
        }
        const imported = await client.query(
          `INSERT INTO medicine_catalogue_imports
            (uploaded_by, file_name, file_sha256, data_source, license_reference,
             license_confirmed, total_rows, valid_rows, invalid_rows, duplicate_rows)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           RETURNING id::int AS id`,
          [request.user.id, fileName, fileHash, dataSource, licenseReference, licenseConfirmed,
            counts.total, counts.valid, counts.invalid, counts.duplicates],
        )
        const importId = imported.rows[0].id
        if (prepared.length) {
          await client.query(
            `INSERT INTO medicine_catalogue_import_rows
              (import_id, row_number, row_data, errors, duplicate_product_id, status)
             SELECT $1, item.row_number, item.row_data, item.errors, item.duplicate_product_id, item.status
             FROM jsonb_to_recordset($2::jsonb) AS item(
               row_number integer, row_data jsonb, errors jsonb,
               duplicate_product_id bigint, status text
             )`,
            [importId, JSON.stringify(prepared.map((item) => ({
              row_number: item.rowNumber,
              row_data: item.rowData,
              errors: item.errors,
              duplicate_product_id: item.duplicateProductId,
              status: item.status,
            })))],
          )
        }
        await writeCatalogueAudit(client, request.user.id, 'import_preview_created', 'import', importId, counts)
        await client.query('COMMIT')
        response.status(201).json({ id: importId, ...counts, licenseConfirmed })
      } catch (error) {
        if (client) await client.query('ROLLBACK')
        next(error)
      } finally {
        client?.release()
      }
    },
  )

  router.get('/api/admin/medicine-catalogue/imports/:id', requireAdmin, async (request, response, next) => {
    const id = positiveId(request.params.id)
    if (!id) return response.status(400).json({ error: 'Invalid import ID.' })
    try {
      const [batch, rows] = await Promise.all([
        pool.query(
          `SELECT id::int AS id, file_name AS "fileName", file_sha256 AS "fileSha256",
            data_source AS "dataSource", license_reference AS "licenseReference",
            license_confirmed AS "licenseConfirmed", status, total_rows AS "totalRows",
            valid_rows AS "validRows", invalid_rows AS "invalidRows",
            duplicate_rows AS "duplicateRows", created_at AS "createdAt",
            committed_at AS "committedAt"
           FROM medicine_catalogue_imports WHERE id = $1`,
          [id],
        ),
        pool.query(
          `SELECT row_number AS "rowNumber", row_data AS "rowData", errors, status,
            duplicate_product_id::int AS "duplicateProductId",
            product_id::int AS "productId"
           FROM medicine_catalogue_import_rows
           WHERE import_id = $1 ORDER BY row_number`,
          [id],
        ),
      ])
      if (!batch.rowCount) return response.status(404).json({ error: 'Catalogue import was not found.' })
      response.set('Cache-Control', 'no-store')
      response.json({ ...batch.rows[0], rows: rows.rows })
    } catch (error) {
      next(error)
    }
  })

  router.post('/api/admin/medicine-catalogue/imports/:id/commit', requireAdmin, async (request, response, next) => {
    const id = positiveId(request.params.id)
    if (!id) return response.status(400).json({ error: 'Invalid import ID.' })
    let client
    try {
      client = await pool.connect()
      await client.query('BEGIN')
      const batch = await client.query(
        `SELECT id, data_source AS "dataSource", license_reference AS "licenseReference",
          license_confirmed AS "licenseConfirmed", status
         FROM medicine_catalogue_imports WHERE id = $1 FOR UPDATE`,
        [id],
      )
      if (!batch.rowCount) {
        await client.query('ROLLBACK')
        return response.status(404).json({ error: 'Catalogue import was not found.' })
      }
      const importBatch = batch.rows[0]
      if (importBatch.status !== 'preview') {
        await client.query('ROLLBACK')
        return response.status(409).json({ error: 'Only a pending import preview can be committed.' })
      }
      if (!importBatch.licenseConfirmed ||
          !approvedCatalogueSource(importBatch.dataSource, importBatch.licenseReference)) {
        await client.query('ROLLBACK')
        return response.status(503).json({
          error: 'Import is blocked until an approved, licensed source is configured and confirmed.',
          code: 'MEDICINE_CATALOGUE_SOURCE_NOT_CONFIGURED',
        })
      }
      const readyRows = await client.query(
        `SELECT id, row_data
         FROM medicine_catalogue_import_rows
         WHERE import_id = $1 AND status = 'ready'
         ORDER BY row_number`,
        [id],
      )
      let imported = 0
      let duplicates = 0
      for (const row of readyRows.rows) {
        const data = row.row_data
        const value = {
          name: cleanText(data.name, 200),
          brandName: cleanText(data.brandName, 200) || null,
          genericName: cleanText(data.genericName, 200),
          composition: cleanText(data.composition, 500),
          strength: cleanText(data.strength, 100),
          manufacturer: cleanText(data.manufacturer, 200),
          packQuantity: Number(data.packQuantity),
          packUnit: cleanText(data.packUnit, 50),
          prescriptionRequired: data.prescriptionRequired === true ||
            String(data.prescriptionRequired).toLowerCase() === 'true',
        }
        const references = await validateCatalogueReferences(client, {
          categoryId: Number(data.categoryId),
          dosageFormId: Number(data.dosageFormId),
        })
        if (!references) {
          await client.query(
            `UPDATE medicine_catalogue_import_rows
             SET status = 'invalid', errors = $2::jsonb
             WHERE id = $1`,
            [row.id, JSON.stringify(['The category or dosage form is no longer active.'])],
          )
          continue
        }
        const existing = await client.query(
          `SELECT id::int AS id
           FROM medicine_catalogue_products
           WHERE category_id = $1 AND dosage_form_id = $2
             AND lower(btrim(name)) = lower(btrim($3))
             AND lower(btrim(coalesce(brand_name, ''))) = lower(btrim(coalesce($4, '')))
             AND lower(btrim(generic_name)) = lower(btrim($5))
             AND lower(btrim(composition)) = lower(btrim($6))
             AND lower(btrim(strength)) = lower(btrim($7))
             AND lower(btrim(manufacturer)) = lower(btrim($8))
             AND pack_quantity = $9
             AND lower(btrim(pack_unit)) = lower(btrim($10))
           LIMIT 1`,
          [Number(data.categoryId), Number(data.dosageFormId), value.name, value.brandName,
            value.genericName, value.composition, value.strength, value.manufacturer,
            value.packQuantity, value.packUnit],
        )
        if (existing.rows[0]) {
          duplicates += 1
          await client.query(
            `UPDATE medicine_catalogue_import_rows
             SET status = 'duplicate', duplicate_product_id = $2
             WHERE id = $1`,
            [row.id, existing.rows[0].id],
          )
          continue
        }
        const productId = await insertCatalogueProduct(client, {
          ...value,
          dataSource: importBatch.dataSource,
          licenseReference: importBatch.licenseReference,
        }, request.user.id, references)
        imported += 1
        await client.query(
          `UPDATE medicine_catalogue_import_rows
           SET status = 'imported', product_id = $2
           WHERE id = $1`,
          [row.id, productId],
        )
      }
      const summary = { imported, duplicates }
      await client.query(
        `UPDATE medicine_catalogue_imports
         SET status = 'committed', committed_at = now()
         WHERE id = $1`,
        [id],
      )
      await writeCatalogueAudit(client, request.user.id, 'import_committed', 'import', id, summary)
      await client.query('COMMIT')
      response.json({ id, status: 'committed', ...summary })
    } catch (error) {
      if (client) await client.query('ROLLBACK')
      next(error)
    } finally {
      client?.release()
    }
  })

  router.get('/api/admin/medicine-catalogue/audit', requireAdmin, async (request, response, next) => {
    const page = pagination(request.query)
    if (!page) return response.status(400).json({ error: 'Choose a supported audit pagination range.' })
    try {
      const result = await pool.query(
        `SELECT a.id::int AS id, a.action, a.entity_type AS "entityType",
          a.entity_id::int AS "entityId", a.details,
          u.full_name AS "actorName", a.created_at AS "createdAt"
         FROM medicine_catalogue_audit a
         LEFT JOIN user_accounts u ON u.id = a.actor_user_id
         ORDER BY a.created_at DESC, a.id DESC LIMIT $1 OFFSET $2`,
        [page.pageSize, page.offset],
      )
      response.set('Cache-Control', 'no-store')
      response.json({ items: result.rows, ...page })
    } catch (error) {
      next(error)
    }
  })

  router.get('/api/owner/medicine-catalogue/categories', requireOwner, async (_request, response, next) => {
    try {
      const [categories, forms] = await Promise.all([
        pool.query('SELECT id::int AS id, name, parent_id::int AS "parentId" FROM categories WHERE is_active ORDER BY parent_id NULLS FIRST, sort_order, lower(name)'),
        pool.query('SELECT id::int AS id, name, parent_id::int AS "parentId" FROM medicine_dosage_forms WHERE is_active ORDER BY parent_id NULLS FIRST, sort_order, lower(name)'),
      ])
      response.set('Cache-Control', 'no-store')
      response.json({ categories: categories.rows, dosageForms: forms.rows })
    } catch (error) {
      next(error)
    }
  })

  router.get('/api/owner/medicine-catalogue/search', requireOwner, async (request, response, next) => {
    const page = pagination(request.query)
    const search = typeof request.query.q === 'string' ? request.query.q.trim().slice(0, 200) : ''
    const categoryId = request.query.categoryId ? positiveId(request.query.categoryId) : null
    const dosageFormId = request.query.dosageFormId ? positiveId(request.query.dosageFormId) : null
    if (!page || (request.query.categoryId && !categoryId) || (request.query.dosageFormId && !dosageFormId)) {
      return response.status(400).json({ error: 'Choose valid catalogue filters and pagination values.' })
    }
    try {
      const result = await pool.query(
        `${productSelect()}
         WHERE p.status = 'approved'
           AND ($1::bigint IS NULL OR p.category_id = $1)
           AND ($2::bigint IS NULL OR p.dosage_form_id = $2)
           AND ($3 = '' OR
             to_tsvector('simple', concat_ws(' ', p.name, p.brand_name, p.generic_name, p.composition, p.strength, p.manufacturer, p.barcode))
               @@ websearch_to_tsquery('simple', $3) OR
             lower(p.name) LIKE lower($4) OR
             lower(coalesce(p.brand_name, '')) LIKE lower($4) OR
             lower(p.generic_name) LIKE lower($4) OR
             lower(p.composition) LIKE lower($4) OR
             lower(p.strength) LIKE lower($4) OR
             lower(p.manufacturer) LIKE lower($4) OR
             lower(coalesce(p.barcode, '')) = lower($3))
         ORDER BY p.name, p.strength, p.pack_quantity, p.id
         LIMIT $5 OFFSET $6`,
        [categoryId, dosageFormId, search, `${search}%`, page.pageSize, page.offset],
      )
      const count = await pool.query(
        `SELECT COUNT(*)::int AS total FROM medicine_catalogue_products p
         WHERE p.status = 'approved'
           AND ($1::bigint IS NULL OR p.category_id = $1)
           AND ($2::bigint IS NULL OR p.dosage_form_id = $2)
           AND ($3 = '' OR
             to_tsvector('simple', concat_ws(' ', p.name, p.brand_name, p.generic_name, p.composition, p.strength, p.manufacturer, p.barcode))
               @@ websearch_to_tsquery('simple', $3) OR
             lower(p.name) LIKE lower($4) OR
             lower(coalesce(p.brand_name, '')) LIKE lower($4) OR
             lower(p.generic_name) LIKE lower($4) OR
             lower(p.composition) LIKE lower($4) OR
             lower(p.strength) LIKE lower($4) OR
             lower(p.manufacturer) LIKE lower($4) OR
             lower(coalesce(p.barcode, '')) = lower($3))`,
        [categoryId, dosageFormId, search, `${search}%`],
      )
      response.set('Cache-Control', 'no-store')
      response.json({ items: result.rows, total: count.rows[0].total, ...page, pages: Math.ceil(count.rows[0].total / page.pageSize) })
    } catch (error) {
      next(error)
    }
  })

  router.get('/api/owner/medicine-catalogue-requests', requireOwner, async (request, response, next) => {
    const page = pagination(request.query)
    if (!page) return response.status(400).json({ error: 'Choose a supported request pagination range.' })
    try {
      const result = await pool.query(
        `${requestSelect()} WHERE r.pharmacy_id = $1
         ORDER BY r.created_at DESC, r.id DESC LIMIT $2 OFFSET $3`,
        [request.user.pharmacyId, page.pageSize, page.offset],
      )
      response.set('Cache-Control', 'no-store')
      response.json({ items: result.rows, ...page })
    } catch (error) {
      next(error)
    }
  })

  router.post('/api/owner/medicine-catalogue-requests', requireOwner, async (request, response, next) => {
    const parsed = catalogueRequestFields(request.body)
    if (parsed.error) return response.status(400).json({ error: parsed.error })
    try {
      const result = await pool.query(
        `INSERT INTO medicine_catalogue_requests
          (pharmacy_id, submitted_by, name, brand_name, generic_name, composition,
           strength, dosage_form, manufacturer, pack_description, note)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING id::int AS id, name, generic_name AS "genericName",
           status, created_at AS "createdAt"`,
        [request.user.pharmacyId, request.user.id, parsed.value.name, parsed.value.brandName,
          parsed.value.genericName, parsed.value.composition, parsed.value.strength,
          parsed.value.dosageForm, parsed.value.manufacturer, parsed.value.packDescription,
          parsed.value.note],
      )
      response.status(201).json(result.rows[0])
    } catch (error) {
      next(error)
    }
  })

  router.get('/api/owner/medicine-catalogue-requests/:id', requireOwner, async (request, response, next) => {
    const id = positiveId(request.params.id)
    if (!id) return response.status(400).json({ error: 'Invalid medicine request ID.' })
    try {
      const result = await pool.query(
        `${requestSelect()} WHERE r.id = $1 AND r.pharmacy_id = $2`,
        [id, request.user.pharmacyId],
      )
      if (!result.rowCount) return response.status(404).json({ error: 'Medicine catalogue request was not found.' })
      response.set('Cache-Control', 'no-store')
      response.json(result.rows[0])
    } catch (error) {
      next(error)
    }
  })

  router.get('/api/admin/medicine-catalogue/:id', requireAdmin, async (request, response, next) => {
    const id = positiveId(request.params.id)
    if (!id) return response.status(400).json({ error: 'Invalid catalogue product ID.' })
    try {
      const result = await pool.query(`${productSelect()} WHERE p.id = $1`, [id])
      if (!result.rowCount) return response.status(404).json({ error: 'Catalogue product was not found.' })
      response.set('Cache-Control', 'no-store')
      response.json(result.rows[0])
    } catch (error) {
      next(error)
    }
  })

  return router
}
