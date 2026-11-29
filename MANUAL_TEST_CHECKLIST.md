# Pharma Plus Phase 5 Manual Test Checklist

## Test environment

- Browser app: `http://127.0.0.1:5174/`
- Browser API: `http://127.0.0.1:3101/`
- Mobile API (HTTPS): `https://10.14.254.132:3002/`
- Demo database: `pharma_demo_20261127_1ac8e1abf0`
- Synthetic login details: private file `phase5-demo-logins.json` in the Copilot session files directory. Do not copy credentials into this checklist or source control.
- Android package: `com.pharmaplus.app`; fresh demo debug build: `release/Pharma-Plus-demo-debug.apk`
- This checklist is for synthetic records only. Do not make real payments or send real customer messages. UPI selections and entered references do not establish settlement.

The demo DB identity and run-marker guard were checked before and after setup mutations. The host-side HTTPS health check passed; phone reachability and certificate trust on the phone are still unverified. Prescription upload is currently blocked because no local malware scanner (`clamscan`) is available and uploads fail closed.

## How to record each scenario

Run each flow with the named role and data. Record observed results, not expected results, in **Actual result**. Update **Status** to PASS only after every listed action and expected effect is verified. Use FAIL for an observed mismatch, BLOCKED for a confirmed prerequisite blocker, and NOT TESTED when the scenario has not been run. Browser setup smoke checks do not count as complete feature acceptance.

## F01 — Accounts, authentication, logout, and session restoration

- **Role:** Customer, pharmacy owner, staff, and super-admin, one at a time.
- **Demo data:** The prepared customer, owner, staff, and admin accounts; use the two separate pharmacy tenants for isolation checks.
- **Actions:** Sign in from the welcome screen; verify the correct role workspace; refresh the page and verify the session is restored; sign out; use browser Back and a protected URL to confirm the signed-out user is not still authorized; sign in as a different role and verify the prior role's workspace is not shown.
- **Expected:** Valid accounts reach only their authorized workspace; refresh restores the valid session; logout invalidates it and protected routes return to sign-in; role switching does not leak another user's session.
- **API/database effects:** Auth/session endpoints accept valid credentials, reject invalid or expired sessions, and update the session/token state as designed; no cross-role data is returned.
- **Actual result:** Customer, owner, and admin login/page-load smoke checks passed in the browser. Logout, refresh restoration, staff login, invalid credentials, and role-switch boundaries have not been manually verified.
- **Status:** NOT TESTED — full scenario not completed.

## F02 — Pharmacy registration and approval lifecycle

- **Role:** New pharmacy owner, then super-admin.
- **Demo data:** Start with a new fictional owner email and pharmacy name so an existing approved pharmacy is not altered.
- **Actions:** Create a pharmacy-owner account; complete registration; sign in as admin; locate the pending application; approve it; sign in again as the owner; verify the owner workspace is enabled. If rejection is supported in the admin UI, reject a separate new synthetic application and verify its owner cannot access pharmacy management.
- **Expected:** A new application remains pending until an admin decision; approval changes its state and grants access to only that pharmacy; rejection does not grant owner access.
- **API/database effects:** Owner registration/application and admin decision are persisted; pharmacy status and audit history reflect the decision; tenant ownership remains isolated.
- **Actual result:** Two demo pharmacies were provisioned and approved during setup via API. The registration/approval workflow has not been exercised end-to-end in the UI.
- **Status:** NOT TESTED.

## F03 — Medicine catalog and search

- **Role:** Customer.
- **Demo data:** Catalog medicines across the two approved demo pharmacies, including available and low/out-of-stock items.
- **Actions:** Sign in; open Home/Search; search by medicine name and category; change the selected pharmacy; open a result; clear the search and compare the resulting list.
- **Expected:** Results match the query/category and selected pharmacy; unavailable stock is not offered as sellable; clearing filters restores the appropriate catalog.
- **API/database effects:** Catalog/search reads are scoped and reflect the current medicines and sellable batch quantities; no mutation is expected.
- **Actual result:** The catalog rendered during the customer browser smoke check; search, category, pharmacy filtering, and stock edge cases were not tested.
- **Status:** NOT TESTED.

## F04 — Medicine price comparison

- **Role:** Customer.
- **Demo data:** A medicine listed by both demo pharmacies with different prices and availability.
- **Actions:** Search for that medicine; open its details; select Compare prices; compare pharmacy price, stock/availability, and delivery or pickup information; choose one pharmacy and add its listing to cart.
- **Expected:** Only valid offers for that medicine are shown; price and pharmacy are accurate; selecting an offer retains the selected pharmacy and does not mix pharmacies in the cart.
- **API/database effects:** Comparison reads return pharmacy-scoped offers; cart remains client-side and no order is written until checkout.
- **Actual result:** Not tested.
- **Status:** NOT TESTED.

## F05 — Product details and persistent favorites

- **Role:** Customer.
- **Demo data:** At least one available medicine and a second customer account for persistence/isolation comparison.
- **Actions:** Open a product; inspect its detail and verified-review area; tap the favorite control; open Favorites; refresh; sign out and back in; verify the favorite remains for that customer; sign in as the other customer and verify it is not inherited.
- **Expected:** Details identify the correct product; favorite state persists for the same account across refresh/re-login and is not shared with another account.
- **API/database effects:** Favorite read/write requests are authenticated and customer-scoped; favorite state is persisted by the API/database.
- **Actual result:** Not tested.
- **Status:** NOT TESTED.

## F06 — Customer profile, addresses, GPS, and profile photo

- **Role:** Customer; Android device is required for phone GPS behavior.
- **Demo data:** Customer account and synthetic delivery contact/address.
- **Actions:** Open Profile; edit name/phone; add and edit a labeled address; request Use GPS and accept/deny the device permission in separate attempts; save a profile photo; close/reopen the app; verify profile and address persistence and whether the photo remains on that device.
- **Expected:** Profile and addresses persist to the customer account; GPS denial is explained and manual address entry still works; coordinates are stored without a reverse-geocoded address; profile photo remains device-local and is not uploaded.
- **API/database effects:** Profile/address changes are customer-scoped; coordinates are stored as coordinates; photo data is not sent to the backend.
- **Actual result:** Not tested. No authorized Android phone is connected; browser GPS/photo behavior is also unverified.
- **Status:** NOT TESTED.

## F07 — Cart, checkout, COD, and UPI selection

- **Role:** Customer.
- **Demo data:** Available medicine from one pharmacy, saved address, and synthetic discount if desired.
- **Actions:** Add an item; update quantity; attempt to add an item from the other pharmacy; proceed to checkout; select delivery and COD; verify quote/address/total; submit a synthetic order. Separately inspect UPI selection with a demo QR; do not transfer money or treat a reference as settlement.
- **Expected:** Cart prevents mixing pharmacies; quote and stock are revalidated; delivery requires an owned address; COD order is pending fulfillment; UPI remains pending until a real verified gateway integration (not part of this test).
- **API/database effects:** Quote and order creation write only synthetic order/payment records; stock is allocated transactionally; no real payment or external notification is triggered.
- **Actual result:** Not tested.
- **Status:** NOT TESTED.

## F08 — Prescription upload and pharmacist verification

- **Role:** Customer, then verified pharmacist.
- **Demo data:** Synthetic prescription document and a prescription-required medicine; verified test pharmacist account.
- **Actions:** Attempt to upload the synthetic prescription; if accepted, sign in as pharmacist, review it, approve/reject with a reason, then verify the customer sees the resulting state and prescription restrictions are enforced at checkout/POS.
- **Expected:** Upload is safely scanned; only an authorized pharmacist can decide; the customer sees the decision; prescription-only fulfillment is blocked without a valid approval and remaining quantity.
- **API/database effects:** Upload metadata/file is stored only in demo storage; verification decision and audit record are persisted; no prescription contents are exposed to unrelated users.
- **Actual result:** BLOCKED — `clamscan` is unavailable; upload handling is fail-closed. No successful upload or verification lifecycle was run.
- **Status:** BLOCKED.

## F09 — Transactional order creation, inventory allocation, and idempotency

- **Role:** Customer and pharmacy owner.
- **Demo data:** Two sellable batches for one medicine, including different expiry dates; synthetic customer cart.
- **Actions:** Place one order; inspect order details and batch allocations; retry the same request using its idempotency key (or retry after a simulated response interruption); attempt an order above remaining stock; compare order and stock records.
- **Expected:** One logical order is created; retry does not duplicate it or double-deduct stock; allocation uses eligible batches and refuses oversell; order and allocation are atomic.
- **API/database effects:** Order, payment, batch allocations, stock movement, and audit/event records commit consistently; failed checkout leaves no partial deduction.
- **Actual result:** Not tested manually. Prior Phase 4 automation reported transactional-order and idempotency coverage; this checklist verifies the live demo flow.
- **Status:** NOT TESTED.

## F10 — Order status transitions and customer timeline

- **Role:** Customer and pharmacy owner.
- **Demo data:** A newly created synthetic order.
- **Actions:** Open the order in owner Orders; advance it through each permitted fulfillment state; refresh customer tracking after each change; attempt an out-of-order or forbidden transition.
- **Expected:** Only valid transitions succeed; customer timeline shows ordered status events and timestamps; forbidden transitions are rejected.
- **API/database effects:** Each accepted transition is recorded with actor and timestamp; order history and notification events are consistent.
- **Actual result:** Not tested.
- **Status:** NOT TESTED.

## F11 — Order decline and stock restoration

- **Role:** Pharmacy owner and customer.
- **Demo data:** A new pending order allocated from a known batch.
- **Actions:** Record batch quantity; decline the pending order with a reason; refresh stock and the customer order; repeat the same decline request if safely available.
- **Expected:** Decline requires a reason; order is declined; the exact allocated quantity is restored once, not twice; later declines after acceptance are refused.
- **API/database effects:** Decline event, reversal movement, and audit history are persisted atomically against the original batch.
- **Actual result:** Not tested manually. Prior Phase 4 automation covered decline restoration; verify the live demo behavior without touching any original-database order.
- **Status:** NOT TESTED.

## F12 — Secure delivery OTP lifecycle

- **Role:** Customer and pharmacy owner/delivery staff.
- **Demo data:** A new synthetic order advanced to out-for-delivery.
- **Actions:** Retrieve the delivery code from the customer account; confirm it is not shown at checkout or in owner order feeds; submit a wrong code and verify no delivery; submit the customer code; inspect the delivered state; optionally restart the demo API and verify the same code remains usable for a fresh eligible order.
- **Expected:** Only the owning customer can retrieve the code; verification is rate-limited/locked as designed; successful verification atomically marks delivery and records an audit event.
- **API/database effects:** Only a keyed verifier is stored; plaintext code is not exposed to owner feeds or logs; the correct order state/audit event is committed.
- **Actual result:** Not tested in Phase 5. Use the demo-only keyring; do not modify original order ID 1 or either original keyring.
- **Status:** NOT TESTED.

## F13 — Verified customer reviews

- **Role:** Customer with a delivered order.
- **Demo data:** Delivered synthetic order containing a medicine.
- **Actions:** Open the delivered order's review link; submit a valid rating/comment; revisit the product page; edit the same review; attempt a review from a customer without a qualifying delivered order.
- **Expected:** Only verified purchasers can review; rating/comment limits are enforced; resubmission updates one review; product rating/count refresh accurately.
- **API/database effects:** Review is tied to the qualifying order/customer/medicine; duplicate reviews are not created; unauthorized attempts are rejected.
- **Actual result:** Not tested.
- **Status:** NOT TESTED.

## F14 — Notifications, offline behavior, and retry handling

- **Role:** Customer and pharmacy owner.
- **Demo data:** A fresh order that creates customer and owner notification events.
- **Actions:** Open each notification inbox; cause a permitted order event; verify the recipient sees it and can mark it read; briefly disconnect the test device/network, restore connectivity, and confirm retry recovers without losing the last displayed notifications.
- **Expected:** Notifications are role/tenant scoped and deduplicated; unread/read state persists; failed refresh displays a connection warning, keeps the last successful data, and retries with backoff.
- **API/database effects:** Notification rows are written after committed events; read receipts are recipient-scoped; retries do not duplicate events.
- **Actual result:** Not tested.
- **Status:** NOT TESTED.

## F15 — Refill reminders and stock-availability notifications

- **Role:** Customer and pharmacy owner.
- **Demo data:** Customer purchase history/refill-eligible medicine plus a medicine that can be made out-of-stock and later restocked in the demo tenant.
- **Actions:** Configure or trigger a refill reminder using the available customer flow; inspect customer notifications; separately subscribe/request stock availability if the UI offers it, set stock unavailable, then receive a new batch and inspect the customer alert.
- **Expected:** Reminders/availability alerts are delivered only to the intended customer and correspond to the correct medicine and event; no message is sent to a real external channel.
- **API/database effects:** Reminder/subscription/event state is scoped to the customer; stock changes and notification records reflect the restock. Record if no subscription UI exists rather than assuming it.
- **Actual result:** Not tested.
- **Status:** NOT TESTED.

## F16 — Family profiles and authorization

- **Role:** Customer.
- **Demo data:** Customer account; use fictional family profile names only.
- **Actions:** Add an adult profile with consent attestation and a minor profile with guardian attestation; edit one; revoke authorization; verify revoked data is not active; attempt to access another customer's profile.
- **Expected:** Required attestations are recorded; profile data is scoped to the customer; revoked/removed profiles are no longer active; cross-account access is rejected.
- **API/database effects:** Profile and audit state is persisted; no prescriptions or medical records are attached/shared by this flow.
- **Actual result:** Not tested.
- **Status:** NOT TESTED.

## F17 — Pharmacy owner dashboard

- **Role:** Pharmacy owner.
- **Demo data:** Owner's approved pharmacy with synthetic orders, medicines, batches, and alerts.
- **Actions:** Sign in; open Home; verify dashboard totals and low-stock/expiry/order summaries; open each linked section and compare a sample value to the underlying demo records.
- **Expected:** Dashboard reflects only the signed-in pharmacy's records and links to the matching management pages.
- **API/database effects:** Dashboard reads are tenant-scoped; no mutation is expected.
- **Actual result:** Owner workspace/dashboard page-load smoke check passed; metrics, tenant boundaries, and linked alerts were not validated.
- **Status:** NOT TESTED.

## F18 — Medicine add, edit, and deactivate

- **Role:** Pharmacy owner or authorized inventory staff.
- **Demo data:** One demo pharmacy and a unique fictional medicine/SKU.
- **Actions:** Open Medicines; add a medicine with required fields; verify it appears in the catalog; edit price/details; confirm the audit/snapshot; deactivate it; verify it is no longer offered for new customer orders while history remains.
- **Expected:** Valid changes persist; invalid fields are rejected; ownership is enforced; deactivation preserves history and prevents new sales.
- **API/database effects:** Medicine CRUD is scoped to the owner pharmacy; price changes/audit snapshots are recorded; catalog visibility updates.
- **Actual result:** Not tested in the UI. Prior automated audit found partial API CRUD/validation/audit coverage; complete UI/field coverage remains unverified.
- **Status:** NOT TESTED.

## F19 — Inventory batch receipts and FEFO allocation

- **Role:** Pharmacy owner or authorized inventory staff; customer for the checkout allocation check.
- **Demo data:** Supplier, medicine, and distinct valid/near-expiry batches with known costs; never use the expired batch as sellable stock.
- **Actions:** Open Medicines → Batches/receipts; record a receipt with supplier, lot, quantity, cost, and expiry; confirm batch and stock totals; place a synthetic order that spans eligible batches; inspect allocations to confirm earliest expiry is consumed first.
- **Expected:** Receipt updates batch and medicine stock once; expired stock is excluded; FEFO consumes the earliest unexpired stock first and supports split allocation.
- **API/database effects:** Receipt, stock movement, batch, aggregate stock, and audit data commit together; checkout allocations reference the actual batches.
- **Actual result:** Not tested in the UI. Prior automated audit covered receipt/FEFO/partial-receipt API cases; the UI workflow remains unverified.
- **Status:** NOT TESTED.

## F20 — Expiry, low stock, and inventory count/reconciliation lifecycle

- **Role:** Pharmacy owner or authorized inventory staff.
- **Demo data:** Valid, near-expiry, expired, and low-stock batches; do not change another tenant's stock.
- **Actions:** Review expiry and low-stock views; open Medicines → Batches → Start count session; enter physical and verified-sellable counts with a reason; submit; review the resulting count/audit/movement; verify expired or unverified units remain blocked and aggregate stock reconciles.
- **Expected:** Expiry/low-stock calculations are correct; count changes require a reason and are atomic; unsellable units remain blocked; expired stock cannot be marked sellable.
- **API/database effects:** Count session/adjustment, inventory audit, stock movement, batch quantities, and medicine aggregate remain consistent and attributed to the acting user.
- **Actual result:** Not tested in the UI. Prior automation covered expiry calculations and atomic count adjustments; a distinct count-session lifecycle was not evidenced.
- **Status:** NOT TESTED.

## F21 — POS billing and shared inventory

- **Role:** Cashier or pharmacy owner; inventory staff for stock comparison.
- **Demo data:** Sellable medicine with known batch quantities and a synthetic walk-in customer.
- **Actions:** Open POS; search by medicine/SKU; add and adjust quantity; complete a cash sale; inspect invoice; compare batch stock before/after; attempt an over-stock sale; if testing UPI, do not transfer funds and verify it remains pending.
- **Expected:** POS shares the same sellable inventory as online checkout; cash sale is recorded paid only on cashier confirmation; retries do not duplicate sale; UPI/manual reference does not imply settlement.
- **API/database effects:** Sale/order, invoice snapshot, payment state, FEFO batch movements, and audit events are consistent.
- **Actual result:** Not tested.
- **Status:** NOT TESTED.

## F22 — Suppliers and purchase orders

- **Role:** Inventory staff for supplier/receipt work; owner for approval/rejection/cancellation.
- **Demo data:** Two synthetic suppliers and a draft purchase order with multiple lines.
- **Actions:** Open Suppliers; create/edit/deactivate a supplier; create a draft purchase order; submit it; sign in as owner to approve or reject; receive a partial quantity with invoice details and a distinct lot; verify outstanding quantity; receive the remainder.
- **Expected:** Supplier and purchase order data is tenant-scoped; staff can perform only permitted actions; owner-only decisions are enforced; partial receipts remain outstanding until fully received.
- **API/database effects:** Supplier, order, receipt, batch, cost, stock movement, and audit records reconcile; invalid/duplicate lot data is rejected.
- **Actual result:** Not tested.
- **Status:** NOT TESTED.

## F23 — Sales analytics, invoices, and discounts

- **Role:** Pharmacy owner.
- **Demo data:** Synthetic online and POS sales with paid/pending states, known-cost batches, invoice snapshots, and one pharmacy-specific discount.
- **Actions:** Open Finance; select day/week/month and channel filters; open an invoice and use Print/Save PDF preview; create/activate/deactivate a discount; verify customer checkout enforces its time window and minimum cart value.
- **Expected:** Analytics are tenant-scoped; payment categories are separated; gross margin is withheld where cost is unknown; invoice snapshots are stable; discounts are server-validated.
- **API/database effects:** Analytics/invoice/discount reads and writes are scoped to the pharmacy; invoice and sale snapshots are persisted; no external payment occurs.
- **Actual result:** Not tested.
- **Status:** NOT TESTED.

## F24 — Staff and pharmacist permissions

- **Role:** Owner, cashier, inventory staff, verified pharmacist, and unverified pharmacist.
- **Demo data:** Prepared cashier, inventory staff, and verified pharmacist; temporary credentials are in the private demo login file.
- **Actions:** As owner, create or update a staff role and verify pharmacist registration evidence; sign in as each staff role; change temporary password when prompted; attempt permitted and forbidden sections/actions; change or deactivate a staff account and retry with its old session.
- **Expected:** Cashier is restricted to POS/catalog; inventory staff can manage stock/suppliers/receipts but not owner-only finance/staff decisions; pharmacist-only review/dispensing requires verified credentials; revoked/changed sessions stop working.
- **API/database effects:** Staff role, pharmacist verification, session-version, audit, and stock actor data are persisted and pharmacy-scoped; forbidden actions return authorization errors.
- **Actual result:** Not tested.
- **Status:** NOT TESTED.

## F25 — Cancellation, returns, refunds, and quarantine

- **Role:** Customer, then pharmacy owner.
- **Demo data:** One pending COD order for cancellation and one delivered synthetic order for a partial return; use no paid/real transaction.
- **Actions:** Cancel the pending order; request a partial return on the delivered order with a reason and quantity; as owner record received quantities and disposition; choose quarantine for returned goods; inspect stock, order, and refund status; attempt duplicate decision.
- **Expected:** Cancellation is limited to eligible pending orders; returns are limited by the allowed window/quantity; returned stock remains blocked/quarantined unless a permitted inspected restock is explicitly recorded; repeated decisions do not restore stock twice; refund is shown pending reconciliation and is not marked paid without provider confirmation.
- **API/database effects:** Return decision, received quantities, disposition, refund reconciliation state, stock movement, and inventory audit are persisted atomically and scoped to the pharmacy.
- **Actual result:** Not tested.
- **Status:** NOT TESTED.

## Readiness gaps before physical-device testing

- Connect and authorize an Android phone with USB debugging; confirm ADB reports `device`, not `unauthorized`.
- Verify phone storage and reachability to `https://10.14.254.132:3002/` while on the intended test network; verify the embedded development CA is trusted by the built debug app.
- Install only the fresh demo APK with `adb install -r` after confirming the connected device and its existing app data. Do not install the older APK with unresolved embedded endpoint provenance.
- Keep all API and browser use on synthetic demo records. Do not use the original development database, original keyrings, or original active order.
