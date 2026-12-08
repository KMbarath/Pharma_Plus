CREATE TABLE IF NOT EXISTS product_image_uploads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pharmacy_id BIGINT NOT NULL REFERENCES pharmacies(id) ON DELETE CASCADE,
  medicine_id BIGINT REFERENCES medicines(id) ON DELETE SET NULL,
  object_key TEXT NOT NULL UNIQUE,
  image_url TEXT NOT NULL UNIQUE,
  idempotency_key UUID NOT NULL,
  source_sha256 TEXT NOT NULL CHECK (source_sha256 ~ '^[0-9a-f]{64}$'),
  content_type TEXT NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
  file_size_bytes INTEGER NOT NULL CHECK (file_size_bytes BETWEEN 1 AND 5242880),
  width INTEGER NOT NULL CHECK (width > 0),
  height INTEGER NOT NULL CHECK (height > 0),
  checksum_sha256 TEXT NOT NULL CHECK (checksum_sha256 ~ '^[0-9a-f]{64}$'),
  scan_status TEXT NOT NULL CHECK (scan_status = 'clean'),
  status TEXT NOT NULL CHECK (status IN ('pending', 'attached')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT now() + interval '24 hours',
  UNIQUE (pharmacy_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS product_image_uploads_pending_expiry_idx
  ON product_image_uploads (expires_at, created_at)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS product_image_uploads_medicine_idx
  ON product_image_uploads (pharmacy_id, medicine_id)
  WHERE status = 'attached';
