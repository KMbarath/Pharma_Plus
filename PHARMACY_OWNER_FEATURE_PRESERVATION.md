# Pharmacy Owner Feature-Preservation Matrix

## Scope and baseline

This matrix records the existing owner experience before the rebuild changes any screens. Baseline source is commit `77ff2124a7d72c84dc3f27485c26258a92a7586c`, with the current working tree inspected on `main`. The existing DOCX change and `PHARMACY_SYSTEM_AUDIT.md` are outside the rebuild scope and must remain untouched.

The owner workspace is mounted under `/dashboard/:section?` in `src/App.tsx`. Owner and pharmacy-staff authorization share that route shell; backend permissions remain authoritative. The existing screen implementation and styling are concentrated in `src/App.tsx` and `src/ReferenceDesign.css`. Existing API and PostgreSQL behavior are preserved unless a later phase establishes a concrete defect and a safe, tested correction.

## Existing owner destinations and workflows

| Existing destination / workflow | Existing behavior and contract to preserve | Rebuild phase | Preservation evidence required |
|---|---|---:|---|
| Overview / Dashboard | Pharmacy-scoped KPI, sales-series, recent activity, approval status and stock-alert data; current calls include `/api/owner/dashboard` and `/api/owner/alerts`. | 1 | Same authenticated pharmacy scope, real API-derived values, explicit loading/empty/error states, and working shortcuts. |
| Orders | Pharmacy-scoped order queue, search/filter, detail, decline, status transitions, delivery verification, return review and order history. | 3 | Preserve API status transitions, validation, audit history, prescription context, and order snapshots. |
| Delivery and pickup | Existing fulfillment settings and order handoff/verification surfaces. | 3 | Keep delivery/pickup methods, status gates, fees and one-time verification behavior. |
| Inventory / Medicines | Medicine list, search/status views, batch detail, and audited receipt/count/adjustment workflows. | 2 | Preserve pharmacy scoping, batch-backed sellable stock, movement history, and stock invariants. |
| Add Medicine | Catalogue selection and editable manual-entry paths; listing identity/pricing and optional initial batch. | 2 | Keep catalogue-controlled identity read-only, manual identity editable, validated fields and existing create payload semantics. |
| Edit Medicine | Existing listing edit flow, with stock and batch edits handled by separate audited workflows. | 2 | Keep identity visible once, preserve catalogue restrictions, and do not route batch-only fields through the medicine PATCH contract. |
| Product image | Existing asset/upload pathways require source-level confirmation during inventory work; do not introduce a public or unscanned upload path. | 2 | Confirm storage ownership, MIME/size validation, malware scan, persistence, and cleanup before claiming image-upload parity. |
| Batch management / receive stock | Batch detail, purchase-linked receiving, manufacturing/expiry dates, cost and stock movements. | 2 | Preserve transaction boundaries, received-quantity limits, batch traceability and movement/audit records. |
| Stock adjustments / physical counts | Reasoned adjustments and count reconciliation through inventory APIs. | 2 | Preserve authorization, reason requirements, resulting quantities, and audit entries. |
| Stock alerts | Low/out-of-stock, expiring and unsellable/blocked stock, with links to relevant inventory workflows. | 2 | Use live alerts, preserve alert categories and correct medicine/batch destinations. |
| POS | Search/select medicines, cart, prescription checks, payment method/reference, sale idempotency, stock allocation and invoice creation. | 3 | Preserve required prescription checks, server-side authorization, transactional stock changes and replay safety. |
| Invoices | POS and online invoice listing/detail with immutable order snapshots, tax and payment summaries. | 3 | Read-only historical invoice behavior; do not mutate old invoice records or their source transactions. |
| Payments and refunds | Existing payment/refund state is represented in orders, invoices and payment history; the audit records refund reconciliation and POS/payment handling. | 3 | Do not equate gross sales with collected payments; preserve provider reconciliation and existing refund states. |
| Suppliers | Supplier list and pharmacy-scoped create/edit/active-state management. | 4 | Preserve duplicate-name validation, pharmacy isolation and existing supplier fields. |
| Purchase Orders | Draft, submit, owner approval/rejection/cancellation, partial/full receipt and receipt history. | 4 | Preserve permitted state transitions, supplier/medicine links, quantities, costs, batch dates and transaction history. |
| Finance / Sales | Date/channel filters, sales/payment totals, tax, discounts, delivery, allocated COGS and gross profit/margin. | 4 | Retain API-computed metrics and completeness semantics; do not manufacture or relabel figures. |
| Discounts / campaigns | Existing owner campaign list and create/edit flows. | 4 | Preserve campaign date, validation and eligibility rules from existing APIs. |
| Prescriptions | Pharmacist-authorized queue, document access and review decisions with medicine-level approvals. | 5 | Preserve role gates, validity/date checks, decision reasons and approved quantity constraints. |
| Enquiries | Pharmacy-scoped customer enquiry list/detail, attachment access and replies. | 5 | Preserve private attachment ownership checks, pharmacy scope and message history. |
| Notifications | Owner event feed/stream and individual/all read-state updates. | 5 | Preserve recipient scope, unread counts, event-stream behavior and read-state semantics. |
| Staff | Pharmacy staff create/edit/deactivate, role assignment and pharmacist credential/verification fields. | 6 | Preserve role limits, pharmacy isolation, password-change flow and server-side permission gates. |
| Pharmacy verification | Application submission, evidence upload and current review state. | 6 | Preserve validation, private evidence storage, malware scanning and no owner self-approval. |
| Application status | Read-only approval/rejection/revocation state, review reason/time and resubmission path. | 6 | Continue reflecting administrator-controlled status; never render an unapproved pharmacy as approved. |
| Business settings | Marketplace/listing, delivery/pickup and payment settings, including UPI QR management. | 6 | Preserve settings API payloads and private/scanned asset handling. |
| Profile and preferences | Current More workspace exposes account identity plus per-user System/Light/Dark and Small/Medium/Large preferences. | 6 | Keep identity distinct from pharmacy settings; persist preference values and selected states per user. |
| More workspace | Grouped links to business, clinical, verification, staff and communication destinations. | 1 | Every authorized existing destination remains reachable; mobile More must not omit features. |

## New or expanded requirements (not treated as existing functionality)

These are requested outcomes, not claims about existing features. They must be implemented only in the phase shown, after the current server routes, schema and privacy constraints have been checked. Missing backend contracts must be established before a UI is presented as functional.

| Requested capability | Baseline classification | Phase | Guardrail |
|---|---|---:|---|
| Customer search/list and customer profiles | No owner customer-management destination or `/api/owner/customers` route was found in the initial source search. | 5 | Define least-privilege fields, pharmacy scope and privacy rules before adding API/schema behavior. |
| Patient follow-up scheduling and due list | No dedicated owner follow-up destination or `/api/owner/follow-ups` route was found in the initial source search. | 5 | Require consent and purpose limitation; do not infer diagnoses or create clinical advice. |
| Import/export | No owner import/export destination or corresponding `/api/owner` route was found in the initial source search. | 4 | Validate file shape, pharmacy scope, preview/rollback behavior and sensitive-data handling before writes/downloads. |
| Quick purchase workflow | Existing purchase orders and receiving exist; a distinct quick-purchase workflow is not evidenced by the current owner navigation. | 4 | Reuse validated purchasing/receipt contracts; do not create a parallel stock-write path. |
| Expanded product image upload | Existing pathways require further source verification; no new upload mechanism is presumed. | 2 | Reuse private storage, ownership validation and malware scanning. |
| Dashboard inventory value and follow-ups due | The current dashboard contract does not establish these exact metrics as available. | 1 | Display only if the existing response proves the value and completeness; otherwise omit until a reviewed backend change. |

## Shared application boundaries

- Keep customer application routes and presentation unchanged.
- Keep super-admin routes, approval workflows and presentation unchanged.
- Preserve shared authentication/session restoration and staff password-change behavior.
- Keep existing owner API contracts and database migration history intact unless a later phase demonstrates a specific defect.
- Do not connect to a hosted database or run migrations against one.
- Keep this matrix as the source for phase-by-phase parity checks; update its status only when a corresponding workflow has been implemented and verified.

## Phase 1 owner architecture

The existing `App.tsx` remains responsible for authentication, role selection, route dispatch, and adapting existing screen components. Owner-specific composition is separated into:

| Module | Responsibility |
|---|---|
| `src/owner/layout/OwnerApplicationShell.tsx` | Role-filtered desktop groups, mobile Home/Orders/Inventory/POS/More navigation, app bar, active routes, and keyboard-aware mobile navigation. |
| `src/owner/pages/OwnerDashboard.tsx` | Owner dashboard API loading, real KPI/alert/activity rendering, chart range selection, and navigation to existing workflows. |
| `src/owner/components/OwnerUi.tsx` | Shared page heading, action button, card, and loading/empty/error primitives for feature modules. |
| `src/owner/contracts.ts` | Shared dashboard response and navigation types; existing API paths and server contracts remain unchanged. |
| `src/owner/format.ts` | Consistent INR and date formatting for owner screens. |
| `src/owner/owner.css` | Owner-scoped Sage/Sand semantic tokens, deliberate dark palette, shell, dashboard, and responsive navigation styles. |

The dashboard still reads `/api/owner/dashboard?range=...` and `/api/owner/alerts` through the existing authenticated fetch helper. API calls remain pharmacy-scoped and server-authorized. The new Add Medicine shortcut uses the existing medicine editor via the `/dashboard/medicines?view=add` route; it does not introduce a second create path. The current legacy dashboard implementation is not mounted by the router and is scheduled for removal during the final cleanup phase.
