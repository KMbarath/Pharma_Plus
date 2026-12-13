ALTER TABLE medicines
  ADD COLUMN IF NOT EXISTS customer_listing_status text NOT NULL DEFAULT 'approved',
  ADD COLUMN IF NOT EXISTS customer_listing_review_reason text,
  ADD COLUMN IF NOT EXISTS customer_listing_submitted_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS customer_listing_reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS customer_listing_reviewed_by_user_account_id bigint
    REFERENCES user_accounts(id) ON DELETE SET NULL;

UPDATE medicines SET customer_listing_status = 'approved'
WHERE customer_listing_status IS NULL;

ALTER TABLE medicines
  ALTER COLUMN customer_listing_status SET NOT NULL,
  ALTER COLUMN customer_listing_status SET DEFAULT 'pending';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.medicines'::regclass
      AND conname = 'medicines_customer_listing_status_check'
  ) THEN
    ALTER TABLE medicines
      ADD CONSTRAINT medicines_customer_listing_status_check
        CHECK (customer_listing_status IN ('pending', 'approved', 'rejected'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.medicines'::regclass
      AND conname = 'medicines_customer_listing_review_reason_check'
  ) THEN
    ALTER TABLE medicines
      ADD CONSTRAINT medicines_customer_listing_review_reason_check
        CHECK (
          customer_listing_review_reason IS NULL OR
          length(btrim(customer_listing_review_reason)) BETWEEN 3 AND 500
        );
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS medicines_customer_listing_review_idx
  ON medicines (customer_listing_status, customer_listing_submitted_at DESC, id);
