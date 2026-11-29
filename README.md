# Pharma Plus

Pharma Plus is a React pharmacy storefront and owner dashboard backed by local PostgreSQL.

## Requirements

- Node.js 20.19 or newer
- PostgreSQL 17 running locally

pgAdmin 4 is the database management client; PostgreSQL Server must also be installed and running.

## Set up the database

Create a database named `pharma_plus` in pgAdmin, then run `database/schema.sql` in its Query Tool. This creates the pharmacy, medicine, supplier, inventory, customer, staff, sales, payment, discount, settings, and account tables, along with starter categories. It also creates order-status history, persisted order notifications, and verified-purchase product-review tables. Customer accounts are platform-wide. Each pharmacy-owner account creates its own pharmacy, and its products and inventory are isolated from other pharmacies.

Alternatively, create a `.env` file from `.env.example`, then set your PostgreSQL password in it. The `.env` file is ignored by Git.

```sh
copy .env.example .env
```

On macOS or Linux, you can instead use the current OS user when it is allowed to connect:

```sh
createdb pharma_plus
npm run db:setup
```

The API uses `127.0.0.1` on Windows and the local PostgreSQL socket at `/tmp` on macOS/Linux. It defaults to port `5432`, database `pharma_plus`, and the current OS username. Override these with `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, and `PGPASSWORD` in `.env` when needed.

To connect in pgAdmin, register a server with host `127.0.0.1`, port `5432`, maintenance database `postgres`, and your macOS username. The local Homebrew setup accepts local connections without a password by default. Select the `pharma_plus` database to browse its tables.

## Run the app locally

```sh
npm install
npm run db:setup
npm run dev
```

The development command starts the API and Vite frontend. Open the Vite URL printed in the terminal. The redesigned welcome screen leads into separate account-type selection and sign-in/sign-up screens:

- Choose **Sign in** or **Create new account**. New users select **Customer** or **Pharmacy owner** before continuing. Pharmacy owners register with their name, pharmacy name, email, and a password of at least 12 characters; each owner can manage only that pharmacy's inventory.
- Customers can browse category-filtered medicines, search pharmacies, review a separate cart and checkout, track delivery status, and save profile details using either the device's current GPS coordinates or a manually entered delivery address. Customer accounts work across pharmacies.

Both account types use the same local PostgreSQL database. Owner inventory changes persist in PostgreSQL and can be inspected in pgAdmin under `public.medicines`. Customer profile details are saved under `public.user_accounts` and `public.customer_addresses`; GPS coordinates are stored as latitude and longitude without reverse-geocoding or sending them to a lookup service.

Customers can filter medicines by category, search pharmacies, place orders, follow status timestamps, and share a six-digit delivery code with the pharmacy at handoff. The server derives the code from a versioned secret and order ID, stores only a keyed verifier, and reveals the code only to the owning customer while the order is out for delivery. It is not returned at checkout or included in owner order feeds, and can be retrieved again after a restart or re-login. Owner verification is serialized per order, allows five incorrect attempts, and then locks verification for ten minutes; successful verification, the delivered event, and its audit record commit atomically. Pharmacy fulfillment follows `pending → accepted → preparing / packed → ready → out for delivery → delivered`; each transition is authorized, version-checked, and recorded with its actor, timestamp, optional customer note, and audit event. Delivery can only be completed through the dedicated code-verification endpoint. A pending order can be declined only with a reason; the decline transaction restores the exact original allocated batches, records a reversal movement, and safely replays repeated requests without replenishing stock twice. Declines after acceptance are rejected. Persisted notifications appear in separate customer and owner inboxes after the corresponding transaction commits; customer order timelines continue to show the full status history. Prescription-required medicines are blocked until a verified-prescription workflow is available. A customer can review a medicine after a delivered order; reviews and ratings are saved in `public.product_reviews`. Owner workspaces show inventory alerts, expiry attention, stock movements, and order fulfillment. Re-run `npm run db:setup` after updating the project to apply the idempotent schema changes. Run `npm run test:orders` and `node --test server/delivery-code.test.mjs` to exercise oversell protection, idempotent retries, order-status gates, delivery-code secrecy, restart/re-login recovery, failed-attempt lockout, key rotation, audit history, expiry and prescription gates, FEFO allocation, and batch restoration on declined orders.

The local development API creates a persistent delivery-code key at `.devcerts/delivery-code-keys.json` (ignored by Git) so active codes remain usable across restarts. Production must provide `DELIVERY_CODE_SECRET` with at least 32 bytes and may set `DELIVERY_CODE_KEY_VERSION` (default `v1`). During key rotation, add previous version-to-secret entries through `DELIVERY_CODE_PREVIOUS_KEYS` as a JSON object; retain each old key until no non-terminal orders refer to that version. The API refuses to start if a key needed by an active order is missing. Store these values in the deployment's secret manager, never in source control. Legacy active orders are assigned a derived verifier at startup; old random-code hashes are cleared.

Pharmacy owners can record supplier receipts from **Medicines**. Each receipt stores its supplier, unique lot, received quantity, purchase cost, and expiry; batch quantity, medicine stock, stock movement, and audit event are committed together. Use `GET /api/owner/medicines/:id/batches` to inspect lot history and `POST /api/owner/stock/receipts` to record a receipt. Checkout allocates only unexpired lots in FEFO order, including split allocations across batches. Re-run `npm run db:setup` after updating to apply the pharmacy-scoped supplier schema.

The owner inventory page reports low/out-of-stock medicines from sellable batch quantities and expiry risk for the next 7, 30, and 90 UTC calendar days, including estimated purchase cost at risk. These are available through `GET /api/owner/low-stock` and `GET /api/owner/expiry`; dashboard alerts use the same calculations. From **Medicines → Batches → Start count session**, an owner can record physical and verified-sellable counts for each batch with a required reason. The API derives the authorizer from the authenticated owner, records before/after values in `inventory_audits`, writes stock movements for adjustments, and reconciles medicine stock atomically. Counted units not verified as sellable remain blocked; expired batches cannot be marked sellable. Re-run `npm run db:setup` to create the inventory-audit table and blocked-quantity field.

### Order notifications

Order placement creates a pharmacy-owner notification, and each committed fulfillment transition creates a customer notification in the same PostgreSQL transaction as its order-status event. The notification table deduplicates by event and recipient. Customers and owners have separate authenticated inboxes, unread badges, read receipts, event timestamps, and current order status. The inboxes poll while open; failed refreshes use exponential retry backoff and keep the last successfully loaded updates visible with a connection warning. Native push is not configured or sent.

### Order cancellation, returns, and refunds

Customers can cancel only while an order is pending. A delivered order can be returned within 24 hours, including partial item quantities; the pharmacy records what was physically received and a disposition for every requested line. Use `POST /api/me/orders/:id/cancel`, `POST /api/me/returns`, and `POST /api/owner/returns/:id/decision`. The customer and owner order screens show request status and decision history. The pharmacy owner is derived from the authenticated session and can review only returns for that pharmacy.

Received goods remain blocked from sale by default. Sellable restock requires an inspected non-prescription item, explicit lawful-policy confirmation, and a valid original batch; each adjustment is recorded against its original batch with stock movements and inventory audit history. Repeated decisions do not restore stock twice. Cancellation and approved returns for paid orders record a refund amount as `pending_reconciliation`; the app has no payment-provider reconciliation integration and does not mark a payment refunded based only on the owner decision. Full-order cancellation refunds use the order total; partial return refunds are proportional to received item line totals and exclude delivery fees. These records are stored in `customer_returns`, `customer_return_items`, and `customer_return_item_batches`. Run `npm run db:setup` after updating to create these tables.

### Verified product reviews

Only a customer with a delivered order containing the medicine can submit a review. Reviews are linked to the qualifying order, with one review per customer and medicine; submitting again updates that review instead of creating a duplicate. Ratings are limited to 1–5 stars, comments to 500 characters, and the public product page shows the database-backed rating average, count, distribution, and verified-purchase reviews. Delivered orders link customers directly to the review form.

## Cart quotes, inventory, and payment

The client cart stores a pharmacy ID on each item and refuses to mix pharmacies. The server independently checks medicine ownership and current batch-backed sellable stock. Cart quantities are commercial packs; when pack dimensions are known, checkout shows the corresponding base-unit count. Inventory and batch quantities remain counted in sellable packs, matching the existing medicine stock model.

Checkout uses `POST /api/checkout/quote` to return current line prices, pack quantities, GST-based tax, an optional active discount code, and the selected pharmacy's delivery fee (or zero for pickup). The quote is valid for ten minutes. `POST /api/orders` accepts the same cart and checkout choices plus the returned `quoteId`; it rechecks prices, stock, pharmacy settings, discount validity, and the selected address while locking inventory. If anything changed, the API returns a correction or a refreshed quote and requires customer confirmation again. Orders and payments remain pending; selecting UPI never marks payment as paid without verified gateway confirmation. Cart state is currently held in the client and is not persisted, so there is no `/api/me/cart` endpoint.

Pharmacy owners can upload a PNG, JPEG, or WebP UPI QR image (maximum 1 MB) from **Delivery → Marketplace listing details**. When the customer selects UPI at checkout, the app displays the QR belonging to the pharmacy in their cart and the confirmed order total. A QR scan does not verify payment: UPI orders remain pending until a payment gateway confirms them.

### Walk-in POS and invoices

The pharmacy-owner and authorized staff **POS** screen supports keyboard barcode scanners (SKU) and manual medicine search. Counter sale quantities use the same sellable-pack units as online inventory; invoices also preserve the converted base-unit quantity when pack dimensions are known. `POST /api/owner/pos/sales` locks the same medicine and FEFO batch rows used by customer checkout, writes order items, stock movements, payment status, a delivered POS event, and an invoice snapshot in one transaction. Retry with the same UUID `Idempotency-Key` to replay the same sale. `GET /api/owner/pos/sales` lists counter sales; `GET /api/owner/pos/sales/:id/invoice` retrieves an invoice owned by that pharmacy. Prescription-only sales require a current approved prescription and remaining approved quantity. Owners retain the pharmacist named on the pharmacy's approved verification; pharmacy staff must have the pharmacist role and an owner-verified registration. Cashiers cannot access prescription lookup or dispense prescription-only items. Cash is recorded as paid when the cashier confirms receipt. UPI and other manual payments remain pending even when a reference is saved; a reference is evidence entered by staff, not payment confirmation. No gateway verification is implied.

### Pharmacy staff and pharmacist permissions

Owners manage team accounts in **Staff**. Creating a staff account requires a unique email, one of the `cashier`, `inventory`, or `pharmacist` roles, and a temporary password of at least 12 characters. Public signup cannot create staff accounts. The staff member must replace the temporary password at first sign-in; there is no email invitation provider configured, so owners must share temporary passwords through a secure channel. Each staff account is linked to exactly one pharmacy. Cashiers can use POS and read the pharmacy catalog; inventory staff can manage medicines, stock, suppliers, and purchase receipts; pharmacist accounts can use POS and pharmacist review only after credential verification. Pharmacy settings, financial reporting, discount controls, and staff administration remain owner-only. Purchase-order approval, rejection, and cancellation remain owner-only.

When adding a pharmacist, the owner records the registration number and must independently check it against the applicable professional register before marking it verified, with an evidence note. This is a recorded owner attestation, not an automated regulator lookup or legal validation by Pharma Plus. Changing the pharmacist's name, role, or registration number returns the credential to pending. A cashier or an unverified pharmacist cannot access prescription review or dispense prescription-only POS items. Deactivating an account or changing its role/credentials increments its session version; old sessions are rejected immediately and do not become valid again after reactivation. Staff changes and pharmacist verification decisions are audited. New inventory movements retain the acting account, and medicine price changes record old and new values. The staff APIs are `GET/POST /api/owner/staff`, `PATCH /api/owner/staff/:id`, and `POST /api/auth/password` for replacing a temporary password. Re-run `npm run db:setup` to apply the additive staff/account schema changes.

### Sales analytics, gross margin, invoices, and discounts

The owner **Finance** workspace groups pharmacy sales by day, week, or month and can filter to online or POS channels. `GET /api/owner/analytics?period=day|week|month&from=YYYY-MM-DD&to=YYYY-MM-DD&channel=all|ONLINE|POS` is scoped to the signed-in owner's pharmacy and limits date ranges to 367 days. Paid merchandise revenue is subtotal less discounts, excluding tax and delivery. Pending, failed, and refunded totals are reported separately and are not counted as paid revenue. Gross profit and margin are estimates only: they are withheld unless every item quantity in every paid sale for that report group was allocated from batches with known purchase costs. Opening/manual stock with no recorded cost is intentionally treated as unknown; a known cost is snapshotted on each allocation at sale time. This estimate does not include operating expenses and is not net profit.

Online orders and POS sales each create a pharmacy invoice snapshot in the order transaction. `GET /api/owner/invoices` lists invoices and `GET /api/owner/invoices/:id` returns item, pharmacy, customer, discount, tax, and delivery snapshots. The Finance page can display invoices and use the browser's **Print / Save PDF** action. Existing POS invoice endpoints remain compatible.

Owners can create and activate/deactivate pharmacy-specific discount campaigns through the Finance page (`GET/POST /api/owner/discounts`, `PATCH /api/owner/discounts/:id`). Checkout enforces the owning pharmacy, activation window, minimum cart value, and server-calculated discount. Existing platform discount rows with no pharmacy assignment remain global campaigns; owners cannot edit those platform campaigns. Discount codes are unique across the platform.

### Suppliers and purchase orders

The owner **Suppliers** page manages pharmacy-owned supplier contacts. The schema migration scopes legacy supplier rows to their linked pharmacy and clones shared supplier records where necessary, preserving medicine and batch references while isolating each pharmacy's data. Suppliers with no pharmacy-linked products remain unassigned legacy records and are not exposed through owner APIs. Inactive suppliers remain in history but cannot be selected for new orders.

The owner **Purchases** page creates and edits draft purchase orders with quoted unit costs, submits them for approval, records approval or rejection, and receives partial or complete quantities. Each receipt requires invoice details and a distinct batch number and unexpired date; it creates an inventory batch, increments the medicine aggregate and appends a `purchase` stock movement in one transaction. Partial receipts show outstanding quantities. Invoice item subtotal, other charges, variance, and reconciliation note are retained. Receipt quantity corrections are audited and adjust the original batch and stock ledger; a correction that would reverse already-consumed stock is rejected.

The pharmacy-scoped API includes `GET/POST /api/owner/suppliers`, `PATCH /api/owner/suppliers/:id`, `GET/POST /api/owner/purchase-orders`, `GET/PATCH /api/owner/purchase-orders/:id`, `POST /api/owner/purchase-orders/:id/submit`, `/approve`, `/reject`, `/cancel`, and `/receive`, plus `PATCH /api/owner/purchase-orders/:id/receipts/:receiptId` for auditable receipt corrections. Purchase orders, lines, receipts, supplier links, audit history, medicine ownership, and inventory changes are scoped and verified server-side. Re-run `npm run db:setup` to apply the additive, idempotent schema changes.

## Customer profiles, saved addresses, and pickup

Customers can edit their account name and phone and save multiple labeled delivery addresses, each with a contact number and optional coordinates. Manual street details are optional only when a valid latitude/longitude pair is saved. The **Use GPS** action requests device permission only after a click; permission denial is shown without blocking manual entry. Coordinates are stored directly, with no reverse geocoding. Profile photos are stored in that browser/device's local storage and are not uploaded.

At checkout, customers choose delivery or pharmacy pickup and select a saved address for delivery. Pickup is available only when the pharmacy has enabled it and does not require an address or delivery fee. Delivery requires a selected saved address and the pharmacy's disclosed delivery fee. Address APIs are customer-scoped: `GET/PATCH /api/me/profile`, `GET/POST /api/me/addresses`, and `PATCH /api/me/addresses/:id`. Order creation accepts `fulfillmentMethod` (`delivery` or `pickup`) and, for delivery, an owned `addressId`; GPS-only destinations are stored as coordinates with a null address string.

### Family profiles and customer preferences

Family profiles are optional and scoped to the signed-in customer account. They contain only a display name, relationship, adult/minor category, authorization timestamps, and authorization state; prescriptions and medical records are not attached or shared. Adding an adult requires an explicit consent attestation, while adding a minor requires a guardian-authorization attestation. These attestations are recorded with policy version `v1` and audit events, but are not independently verified. Customers can edit active profiles, revoke authorization, or remove a profile; removal clears its personal name and relationship while retaining a minimal audit record. Cross-account reads and updates are rejected. The API is `GET/POST /api/me/family`, `PATCH /api/me/family/:id`, `POST /api/me/family/:id/revoke`, and `DELETE /api/me/family/:id`.

`GET/PATCH /api/me/settings` stores the customer's language, theme, text scale, and in-app order/medicine notification preferences. Notification preferences control future notifications; they do not erase existing inbox entries or change order status history. English is the only selectable language until complete customer-facing translations are verified. The i18n catalog is structured to add a locale only when its required customer text catalog is complete. Profile photos remain device-local.

## Product details, recommendations, and favorites

`GET /api/medicines/:id` returns the approved pharmacy's medicine details, persisted review summary, sellable quantity, warnings, and up to six in-stock recommendations from the same category and pharmacy. Pass `?pharmacyId=<id>` to scope recommendations to another explicitly selected approved pharmacy; medicine details remain scoped to the pharmacy listing identified by the medicine ID. Expired medicine and batch quantities are excluded from sellable stock. The detail page reports pack quantity conversion when pack dimensions are recorded and disables ordering when no sellable stock remains.

Customer favorites persist per signed-in customer in `public.customer_favorites`: use `GET /api/me/favorites`, `POST /api/me/favorites` with `{ "medicineId": 1 }`, and `DELETE /api/me/favorites/:medicineId`. All three routes require a customer session.

## Exact-product pharmacy comparison

Customers open a medicine and choose **Compare prices & choose pharmacy** before entering the cart. The catalog matches listings only when brand, generic ingredient, strength, dosage form, pack quantity, and pack unit all match. Listings from pharmacies that are not admin-approved are excluded. Results show price, stock availability, pickup, the pharmacy's disclosed delivery fee, and (when customer and pharmacy coordinates exist) approximate straight-line distance. No reverse geocoding or route distance is used. Other listings with the same brand or generic ingredient are separated, marked **NOT AN EXACT MATCH**, and cannot be selected into the cart; the UI warns customers to consult a pharmacist rather than treating them as substitutions.

Pharmacy owners enter complete product identity details in **Medicines**. Existing records are not auto-classified from their name or pack label; edit them and enter identity from the product packaging before they can appear in exact-match comparisons. From **Delivery**, owners can set pickup availability, an optional disclosed delivery fee, and optional pharmacy latitude/longitude. Leave the delivery fee blank when it is unknown; customers will see that it was not disclosed. The API endpoints are `GET /api/catalog/compare?productKey=<medicine-id>`, `GET /api/pharmacies/:id`, and the authenticated owner marketplace-settings endpoints. Re-run `npm run db:setup` after updating to add the product identity, location, and inventory-batch indexes.

## Prescription documents and restricted medicines

Mark restricted products as **Prescription required** in the owner medicine editor. Customers attach a prescription PDF, JPEG, or PNG (maximum 5 MB) to the restricted cart items. The API validates the file signature, scans it with ClamAV, then encrypts it with AES-256-GCM in a private directory outside the web root. Uploads fail closed if malware screening or the encryption key is unavailable. In production, `CLAMAV_ENABLED` defaults to `false`; prescription uploads remain blocked until a compatible scanner is explicitly enabled. Existing prescription-only dispensing checks remain enforced. Do not put prescription files under `public/`, `dist/`, or another static asset directory.

Configure `.env` before accepting uploads:

- Set `PRESCRIPTION_STORAGE_KEY` to a persistent random 32-byte hex key using the command in `.env.example`. Back it up securely; losing or changing the key makes stored documents unreadable.
- Install ClamAV and make `clamscan` available on `PATH`, or set `CLAMSCAN_PATH` to its executable.
- Optionally set `PRESCRIPTION_STORAGE_DIR` to a private, access-controlled directory outside the project root. The default is `~/.pharma-plus/private-prescriptions`; the API rejects storage paths inside the project, including `public/` and `dist/`.
- Production deployments must configure a private S3-compatible bucket (`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, and optionally `OBJECT_STORAGE_BUCKET`, default `assets`). Product images are streamed through the API; prescription documents remain AES-256-GCM encrypted before upload and are streamed only through authenticated, pharmacy/customer-scoped routes. The bucket must stay private; do not expose object credentials or direct prescription URLs to clients.
- Neon buckets are branch-scoped. Create `assets` as a private bucket on the intended branch only after reconciling `neon.ts` with that branch's live settings; do not apply the current config blindly.

The customer endpoints are `POST /api/me/prescriptions` (multipart fields `file` and JSON `items` containing `{ medicineId, quantity }`), `GET /api/me/prescriptions`, and `GET /api/me/prescriptions/:id/file`. The owner endpoints are `GET /api/owner/prescriptions`, `GET /api/owner/prescriptions/:id/file`, and `POST /api/owner/prescriptions/:id/review`. Document downloads require authentication, are served as attachments with no-store headers, and are scoped to the uploading customer or the pharmacy handling the restricted item.

Prescription review is available only to a signed-in pharmacy owner whose account name matches the authorized pharmacist on the pharmacy's latest admin-approved verification. The reviewer must confirm patient, prescriber, each medicine, authorized pack quantity, prescription dates, and applicable legal requirements. The reviewer, decision, reason, date range, and medicine approvals are recorded in verification history and audit events. Orders requiring restricted medicines cannot be quoted or placed without an approved, unexpired prescription with remaining quantity; the approval is checked again before pharmacy fulfillment. Declined orders release their prescription quantity reservation.

Prescription files are deleted automatically after the prescription expiry date plus 30 days. Pending files are removed 30 days after submission; rejected or correction-requested files are removed 30 days after the decision. Cleanup runs hourly while the API is running. Minimal verification and audit metadata remains after document deletion. The selected retention period is a development policy and must be checked against applicable local law before production use. Use synthetic prescription documents in development; this local application is not a production health-record system.

## Customer-to-pharmacy medicine enquiries

Customers can select an approved pharmacy, ask a question, optionally attach a JPEG, PNG, or WebP medicine image (maximum 5 MB), and view the pharmacy's replies in their enquiry history. Pharmacy owners and active pharmacist-role staff can read and reply to enquiries addressed to their pharmacy; other staff roles cannot. Customer and pharmacy access is scoped by the authenticated account and pharmacy. Enquiries are not prescription reviews and do not authorize dispensing of prescription-only medicines.

The API exposes customer routes under `/api/me/medicine-enquiries` and pharmacy routes under `/api/owner/medicine-enquiries`. The additive schema adds `medicine_enquiries`, `medicine_enquiry_messages`, and `medicine_enquiry_attachments`; run `npm run db:setup` against the intended database before using the feature. When malware scanning is enabled, uploaded images are signature-validated, scanned, encrypted with AES-256-GCM, and stored in the private S3-compatible bucket. With `CLAMAV_ENABLED=false`, text-only enquiries and replies continue to work, while image attachments fail closed with HTTP 503. Configure and back up the persistent encryption key using the prescription-storage instructions above; never use an ephemeral key for stored images.

## Build and use a local-network Android APK

Keep the Mac and phone on the same trusted Wi-Fi. Build the debug APK:

```sh
npm run mobile:build
```

The command detects the Mac's LAN address, generates a local development TLS certificate, builds and syncs the Android app, and writes `release/Pharma-Plus-mobile-debug.apk`. The certificate authority is bundled into this debug APK; its private key remains in the ignored `.devcerts/` directory.

Configure the backend in `.env` before starting it. Local PostgreSQL can use `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, and `PGPASSWORD`; a hosted PostgreSQL service can use `DATABASE_URL`. The API uses `DATABASE_URL` when it is explicitly loaded, and `npm run db:setup` prefers `DATABASE_URL_UNPOOLED` for schema setup. Verify the database target before applying the schema.

For production, configure `DATABASE_EXPECTED_NAME` and `DATABASE_EXPECTED_ROLE`. Exact HTTPS origins are required: set `CORS_ALLOWED_ORIGINS` when the frontend is hosted separately or when adding app origins. PostgreSQL URL connections always use TLS with certificate verification; `DATABASE_SSL=false` cannot disable verification. Production schema setup requires `DATABASE_URL_UNPOOLED` and checks the connected database and role before applying schema changes. Use `/api/health/ready` as the dependency readiness check and `/api/health/live` as the liveness check.

For Render, the API uses Render's injected `PORT` (default `10000`) and binds to `0.0.0.0` in production; the Docker image exposes port `10000`. Render provides `RENDER=true` and `RENDER_EXTERNAL_URL`; when no explicit `CORS_ALLOWED_ORIGINS` is supplied, the API allows only that exact Render HTTPS origin. Add `capacitor://localhost` or any separately hosted HTTPS origin explicitly when those clients are used. Render's public web-service ingress terminates TLS and is not directly reachable by clients; on Render the API trusts exactly the single ingress proxy hop for forwarded HTTPS, without inventing proxy CIDRs. Other production hosts must provide explicit `TRUSTED_PROXY_CIDRS`. See [Render port binding](https://render.com/docs/web-services#port-binding) and [Render environment variables](https://render.com/docs/environment-variables).

The Docker image retains the ClamAV scanner and FreshClam integration. Set `CLAMAV_ENABLED=true` only on a host with enough resources; the entrypoint downloads current official signatures before API startup and runs FreshClam updates while enabled. Production defaults to `CLAMAV_ENABLED=false`, which skips FreshClam and does not launch `clamscan`; all image/document upload endpoints that require scanning reject writes, while text-only enquiries and unrelated API features remain available. On Render Free, explicitly keep `CLAMAV_ENABLED=false`; the plan's 512 MB RAM and ephemeral filesystem are not suitable for ClamAV's standard signatures (recommended 3 GiB RAM and 5 GiB free disk). To re-enable uploads later, set the flag to `true` only after moving to a compatible host.

Production delivery keys must be supplied through the host's secret manager using `DELIVERY_CODE_SECRET` and an explicit `DELIVERY_CODE_KEY_VERSION`. Retain old versions in `DELIVERY_CODE_PREVIOUS_KEYS` until no active orders reference them; startup fails if an active order's key version is unavailable. Never reuse a test key or change a key version to bypass this check.

Start the HTTPS API on the Mac before opening the APK:

```sh
npm run api:mobile
```

For a development server restricted to one testing network interface, set `MOBILE_API_BIND_HOST` to that interface's LAN address. The default remains `0.0.0.0` for compatibility.

For isolated demo runs, set `PRESCRIPTION_STORAGE_DIR` and `PRODUCT_IMAGE_STORAGE_DIR` to separate private directories outside the project workspace.

Install `release/Pharma-Plus-mobile-debug.apk` on the phone, keep both devices on that Wi-Fi, then create an account or sign in and choose **Customer** or **Pharmacy owner**. Customers can choose a device GPS location or enter a delivery address manually from their profile. Pharmacy owners can add or edit medicines from the single-screen inventory editor and choose product photos directly from the device (JPEG, PNG, or WebP, up to 5 MB); the API stores the image file and saves its path in `public.medicines`. The floating mobile navigation keeps the owner and customer destinations one tap away. Customer orders and order-status timestamps are stored in `public.sales_orders` and `public.order_status_events`; the owner's delivery screen verifies the customer's code before marking an order delivered. The Mac firewall must allow incoming connections to port `3002`.

This is a local development setup, not a production deployment. The APK is tied to the Mac's current LAN IP and debug certificate; rebuild it if that IP changes. Do not use real patient data or expose this development API to the public internet.

For a production frontend build without Android packaging, run `npm run build`.
