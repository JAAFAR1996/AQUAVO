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
| Verify payment states, failure isolation, types and build | Local checks and initial complete CI suite passed; final CI pending | 162 targeted tests passed across 14 suites; initial full CI passed 4,688 tests in 447 files; TypeScript, existing server gate and complete build passed |
| Verify browser rendering and print layout | Payment labels passed; paper layout correction implemented, final CI pending | Scoped invoice print rules isolate the invoice and remove scroll clipping. Ten browser cases include a long invoice, print-style cleanup and complete footer checks. Inspect replacement PDFs before release |
| Resolve production dependency audit blocker | Patched and local production audit passed; final CI pending | Narrow SDK dependency override to `cross-spawn` 7.1.0; frozen install and production audit passed without weakening the audit gate |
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

## Initial CI evidence and existing content issue

PR #363, initial head `f2a0834b9b9657cf1085a0a0ecdd800d99f3d3f8`, required workflow run `46598948617`: validation, complete build and the full unit suite passed (4,688 passed, seven skipped; 447 passing files and one skipped file). The required pipeline failed only at the production dependency audit. The existing optional coverage step could not find `@vitest/coverage-v8`; do not claim coverage collection succeeded.

The initial browser artifact `15463356548` has SHA256 `d425750c1b2bacc600a27f73a02b84d053fabb8b12e740d524ec7089f9c687a5`. Its eight cases passed the payment wording checks, but direct screenshot and PDF inspection found the pre-existing dashboard backdrop and close button in paper output. The follow-up print correction and stronger ten-case gate address that finding. Synthetic fixtures do not constitute an authenticated production UI check.

The separate i18n content validator reports missing English and Kurdish content for the pre-existing live product `manual-wood-fh-261118-a096a192`. Both main and this branch lack those product translations; the validator fetches the live catalog. This is independent of the new payment wording, whose translation keys pass validation. Do not change catalog records or weaken the validator as part of the payment fix.

The upstream dependency advisory is [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m). It affects Windows batch command spawning and is patched in `cross-spawn` 7.1.0; the SDK's `^7.0.5` range permits that version. The automatic dependency repair workflow's apply and expected maps are aligned with the reviewed package overrides, retaining this patch and the existing `basic-ftp` 6.2.4 pin. The required security check must pass after the dependency patch.
