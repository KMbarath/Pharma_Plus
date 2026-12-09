ALTER TABLE pharmacy_verifications
  DROP CONSTRAINT IF EXISTS pharmacy_verifications_evidence_storage_key_check;

ALTER TABLE pharmacy_verifications
  ADD CONSTRAINT pharmacy_verifications_evidence_storage_key_check
  CHECK (
    evidence_storage_key IS NULL OR
    evidence_storage_key ~ '^pharmacy-verification/[1-9][0-9]*/[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-4[0-9A-Fa-f]{3}-[89ABab][0-9A-Fa-f]{3}-[0-9A-Fa-f]{12}[.]bin$'
  );
