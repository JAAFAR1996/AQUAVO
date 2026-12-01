# Payment presentation and reservation housekeeping — 1 December 2026

## Objective

Make admin and customer invoices report the recorded payment evidence accurately, including print output, and refresh expired reservation bookkeeping through the existing five minute worker.

Decision owner: Jaafar. Implementation and verification owner: the AQUAVO maintenance task.

## Verified baseline

- Source: `main` at `7c82e27b846f0aa2081ab28657013f11c97bf33c`.
- The admin invoice labels every order total as cash already paid. Customer invoices infer electronic payment from the method alone.
- The first registered admin orders endpoint is `server/routes/admin-order-archive.ts`. It needs a batched, display-only payment projection.
- Expired reservations already stop reducing available inventory: application availability and the production inventory guard both require `expires_at > now()`.
- Reservation status cleanup runs through nightly maintenance, while the existing five minute worker only reconciles pending Wayl transactions.
- A provider state of `Created` is pending. Reservation expiration is not evidence of failed or successful payment.
- The public domain serves Vercel. The older Render recovery branch is not the release target. The Vercel connector lacks visibility of the live project; release verification must also use the GitHub deployment status and actual public assets.

## Work and evidence

| Work | Status | Evidence / next step |
| --- | --- | --- |
| Trace production state and invoice paths | Complete | Current source, targeted read-only database inspection, and public HTTP response |
| Add bounded five minute reservation cleanup | Implemented | Existing idempotent cleanup function, limit 100, independent error handling |
| Fix admin/customer invoice presentation and print | Implemented | Shared payment classifier, method/status projection, neutral order total; customer callers preserve payment record evidence |
| Verify payment states, failure isolation, types and build | Local checks passed; CI pending | 162 targeted tests passed across 14 suites; TypeScript and existing server gate passed; complete application build passed |
| Verify browser rendering and print layout | CI pending | Added focused synthetic mobile/desktop/print verification to the existing pinned browser job; local browser installation is unavailable |
| Release and verify public assets and scheduled cleanup | Pending | Protected pull request, required `✨ Pipeline Status`, real Vercel completion and post-release reads |

## Scope and invariants

- The displayed order value is an order total; it is not a statement of cash collection or bank settlement.
- Electronic confirmation requires recorded payment evidence. Pending, failed, refunded, disputed, missing, or conflicting evidence must not be rendered as confirmed payment.
- Payment metadata projections must not expose provider responses, payment links, transaction identifiers, or credentials.
- Reservation cleanup changes expired reservation status only. It must not change stock quantities, financial events, or order/payment status.
- The existing verified capture, late-payment inventory check, double-charge protections and idempotency behavior remain in force.
- Do not trigger the customer-messaging endpoint manually for verification: it can send real queued messages. Observe the next existing scheduled run.
- No schema migration or financial backfill is needed.

## Rollback

Revert only the application fix through a pull request and the same required checks, then verify the replacement deployment. Keep production orders, captured payments and inventory movements intact. Already released expired reservations are valid bookkeeping and do not require reversal. Do not switch traffic to the stale Render recovery release or a test database.

## Local verification notes

Dependencies were installed from the frozen lockfile with the repository's pinned pnpm 10.0.0. The standard build command could not create its local `tsx` IPC pipe in this executor, so the identical `script/build.ts` entry was executed successfully using `node --import tsx`. No build code or checks were weakened. The existing server gate reports legacy strict errors outside its owned files and passes its owned-file checks. Browser coverage is required in CI because the local Chromium binary is absent and its download mirrors are unavailable in this executor.
