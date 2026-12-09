ALTER TABLE inventory_batches
  ADD COLUMN IF NOT EXISTS quantity_damaged INTEGER NOT NULL DEFAULT 0;
ALTER TABLE inventory_batches
  ADD COLUMN IF NOT EXISTS quantity_quarantined INTEGER NOT NULL DEFAULT 0;
ALTER TABLE inventory_batches
  ADD COLUMN IF NOT EXISTS quantity_expired INTEGER NOT NULL DEFAULT 0;
ALTER TABLE inventory_batches
  ADD COLUMN IF NOT EXISTS quantity_other_blocked INTEGER NOT NULL DEFAULT 0;

ALTER TABLE inventory_batches
  DROP CONSTRAINT IF EXISTS inventory_batches_condition_quantities_check;
ALTER TABLE inventory_batches
  ADD CONSTRAINT inventory_batches_condition_quantities_check
  CHECK (
    quantity_damaged >= 0 AND
    quantity_quarantined >= 0 AND
    quantity_expired >= 0 AND
    quantity_other_blocked >= 0 AND
    quantity_damaged + quantity_quarantined + quantity_expired + quantity_other_blocked <= quantity_blocked
  );

ALTER TABLE inventory_audits
  ADD COLUMN IF NOT EXISTS system_condition_quantities JSONB;
ALTER TABLE inventory_audits
  ADD COLUMN IF NOT EXISTS counted_condition_quantities JSONB;
