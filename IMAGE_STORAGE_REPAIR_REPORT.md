# Product Image Storage Repair Report

## Confirmed Root Cause

The previous local upload reproduction passed. The production container had a
defect that disabled ClamAV by default, and the entrypoint/default configuration
did not guarantee a secure scanner-capable upload environment.

The original upload implementation also stored raw request bytes, had no server
decoding or metadata/optimization step, and did not track pending versus attached
uploads. The public retrieval route was not backed by a pharmacy-scoped upload
record.

## Implemented Repair

- Added Sharp-based JPEG, PNG, and WebP decoding and optimization.
- Added signature, MIME, size, decoded dimension, pixel-budget, and animated-image
  rejection.
- Added metadata removal and server-controlled 2048-pixel resizing.
- Preserved local and S3-compatible object storage through the existing abstraction.
- Added multipart product-image upload with an Idempotency-Key header.
- Added upload progress, processing, success, retry, cancel, removal, and drag/drop
  states to Add/Edit Medicine.
- Added database tracking for pending and medicine-attached uploads.
- Rejected cross-pharmacy upload references and expired or already-attached uploads.
- Added pending-preview retrieval and pharmacy-scoped retrieval.
- Added storage checksum verification and orphan cleanup.
- Changed production ClamAV configuration to fail closed: production cannot disable
  scanning.
- Updated the container entrypoint for safe process initialization and shutdown.

## Modified Files

- `server/product-images.mjs`
- `server/product-images.test.mjs`
- `server/malware-scanner.mjs`
- `server/index.mjs`
- `server/object-storage.mjs`
- `server/database-migrations.mjs`
- `server/runtime-config.mjs`
- `server/runtime-config.test.mjs`
- `server/orders.test.mjs`
- `server/container-entrypoint.sh`
- `Dockerfile`
- `src/App.tsx`
- `src/ReferenceDesign.css`
- `package.json`
- `package-lock.json`
- `database/migrations/2026-12-08-product-image-uploads.sql`

## Verification

- Production build passed.
- Lint passed with existing React set-state warnings.
- 17 focused image, runtime configuration, and migration tests passed.
- Migration compatibility test passed.
- Real ClamAV isolated lifecycle test passed, including:
  - valid PNG upload and optimization,
  - scanner-enabled API startup,
  - isolated object storage,
  - upload persistence,
  - medicine attachment,
  - customer retrieval,
  - private prescription handling,
  - image removal and deletion,
  - cross-customer access protection.
- Real ClamAV rejected the canonical Eicar-Test-Signature through the same
  scanner function used by the API. The earlier PDF-wrapped fixture was not an
  exact canonical Eicar sample and was replaced with a direct scanner assertion.
- Hosted upload, storage, and Render behavior remain unverified.

## Remaining Infrastructure

The deployed environment must provide:

- `CLAMAV_ENABLED=true`
- reachable ClamAV signatures/process
- a persistent S3-compatible object-storage configuration, or an approved
  persistent local volume for development
- `AWS_ACCESS_KEY_ID`
- `AWS_SECRET_ACCESS_KEY`
- `AWS_ENDPOINT_URL_S3`
- `AWS_REGION`
- `OBJECT_STORAGE_BUCKET`

No hosted database, credential, bucket, or Render service was modified or tested.
