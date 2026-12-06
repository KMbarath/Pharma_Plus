ALTER TABLE customer_settings
  ADD COLUMN IF NOT EXISTS refill_reminders_enabled BOOLEAN;

ALTER TABLE customer_settings
  ADD COLUMN IF NOT EXISTS stock_alerts_enabled BOOLEAN;

UPDATE customer_settings
SET refill_reminders_enabled = COALESCE(
      refill_reminders_enabled,
      medicine_notifications_enabled,
      true
    ),
    stock_alerts_enabled = COALESCE(
      stock_alerts_enabled,
      medicine_notifications_enabled,
      true
    )
WHERE refill_reminders_enabled IS NULL
   OR stock_alerts_enabled IS NULL;

ALTER TABLE customer_settings
  ALTER COLUMN refill_reminders_enabled SET DEFAULT true,
  ALTER COLUMN refill_reminders_enabled SET NOT NULL,
  ALTER COLUMN stock_alerts_enabled SET DEFAULT true,
  ALTER COLUMN stock_alerts_enabled SET NOT NULL;

ALTER TABLE notifications
  DROP CONSTRAINT IF EXISTS notifications_type_check;

ALTER TABLE notifications
  ADD CONSTRAINT notifications_type_check
  CHECK (type IN ('order_placed', 'order_status', 'refill_reminder', 'stock_available', 'enquiry_reply'));

ALTER TABLE notifications
  DROP CONSTRAINT IF EXISTS notifications_reference_type_check;

ALTER TABLE notifications
  ADD CONSTRAINT notifications_reference_type_check
  CHECK (reference_type IN ('sales_order', 'medicine', 'medicine_enquiry'));

CREATE OR REPLACE FUNCTION notify_pharma_plus_notification_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM pg_notify('pharma_plus_notifications', NEW.id::text);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS notifications_publish_change ON notifications;
CREATE TRIGGER notifications_publish_change
  AFTER INSERT OR UPDATE ON notifications
  FOR EACH ROW
  EXECUTE FUNCTION notify_pharma_plus_notification_change();

ALTER TABLE pharmacy_verifications
  ADD COLUMN IF NOT EXISTS license_expiry_date DATE,
  ADD COLUMN IF NOT EXISTS evidence_storage_key TEXT,
  ADD COLUMN IF NOT EXISTS evidence_mime_type TEXT,
  ADD COLUMN IF NOT EXISTS evidence_file_size INTEGER,
  ADD COLUMN IF NOT EXISTS evidence_sha256 TEXT,
  ADD COLUMN IF NOT EXISTS evidence_scan_status TEXT,
  ADD COLUMN IF NOT EXISTS evidence_scanned_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS pharmacy_verifications_evidence_storage_key_uidx
  ON pharmacy_verifications(evidence_storage_key)
  WHERE evidence_storage_key IS NOT NULL;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pharmacy_verifications_evidence_storage_key_check') THEN
    ALTER TABLE pharmacy_verifications ADD CONSTRAINT pharmacy_verifications_evidence_storage_key_check
      CHECK (evidence_storage_key IS NULL OR evidence_storage_key ~ '^[0-9A-Fa-f-]{36}[.]bin$');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pharmacy_verifications_evidence_mime_type_check') THEN
    ALTER TABLE pharmacy_verifications ADD CONSTRAINT pharmacy_verifications_evidence_mime_type_check
      CHECK (evidence_mime_type IS NULL OR evidence_mime_type IN ('application/pdf', 'image/jpeg', 'image/png'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pharmacy_verifications_evidence_file_size_check') THEN
    ALTER TABLE pharmacy_verifications ADD CONSTRAINT pharmacy_verifications_evidence_file_size_check
      CHECK (evidence_file_size IS NULL OR evidence_file_size BETWEEN 1 AND 5242880);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pharmacy_verifications_evidence_sha256_check') THEN
    ALTER TABLE pharmacy_verifications ADD CONSTRAINT pharmacy_verifications_evidence_sha256_check
      CHECK (evidence_sha256 IS NULL OR evidence_sha256 ~ '^[0-9A-Fa-f]{64}$');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pharmacy_verifications_evidence_scan_status_check') THEN
    ALTER TABLE pharmacy_verifications ADD CONSTRAINT pharmacy_verifications_evidence_scan_status_check
      CHECK (evidence_scan_status IS NULL OR evidence_scan_status IN ('clean', 'infected'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS discount_medicines (
  discount_id BIGINT NOT NULL REFERENCES discounts(id) ON DELETE CASCADE,
  medicine_id BIGINT NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  PRIMARY KEY (discount_id, medicine_id)
);

CREATE INDEX IF NOT EXISTS discount_medicines_medicine_idx
  ON discount_medicines(medicine_id, discount_id);
