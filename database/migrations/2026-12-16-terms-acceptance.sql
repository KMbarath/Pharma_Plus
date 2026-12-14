ALTER TABLE user_accounts
  ADD COLUMN IF NOT EXISTS terms_accepted_at timestamptz,
  ADD COLUMN IF NOT EXISTS terms_accepted_version text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.user_accounts'::regclass
      AND conname = 'user_accounts_terms_accepted_version_check'
  ) THEN
    ALTER TABLE user_accounts
      ADD CONSTRAINT user_accounts_terms_accepted_version_check
        CHECK (
          terms_accepted_version IS NULL OR
          terms_accepted_version ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}-v[0-9]+$'
        );
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.user_accounts'::regclass
      AND conname = 'user_accounts_terms_acceptance_pair_check'
  ) THEN
    ALTER TABLE user_accounts
      ADD CONSTRAINT user_accounts_terms_acceptance_pair_check
        CHECK ((terms_accepted_at IS NULL) = (terms_accepted_version IS NULL));
  END IF;
END
$$;
