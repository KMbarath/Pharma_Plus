ALTER TABLE subscription_payment_requests
  ADD COLUMN IF NOT EXISTS payment_proof_mime_type TEXT,
  ADD COLUMN IF NOT EXISTS payment_proof_data BYTEA;

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE connamespace = 'public'::regnamespace
      AND conrelid = 'public.subscription_payment_requests'::regclass
      AND conname = 'subscription_payment_requests_payment_proof_check'
  ) THEN
    ALTER TABLE subscription_payment_requests
      ADD CONSTRAINT subscription_payment_requests_payment_proof_check
        CHECK (
          (payment_proof_mime_type IS NULL AND payment_proof_data IS NULL)
          OR (
            payment_proof_mime_type IN ('image/png', 'image/jpeg', 'image/webp')
            AND payment_proof_data IS NOT NULL
            AND octet_length(payment_proof_data) BETWEEN 1 AND 2097152
          )
        );
  END IF;
END
$migration$;
