# Wayl confirmation, payment presentation and reservation housekeeping — 1 December 2026

## Objective

Restore verified Wayl payment finalization, accept Wayl's documented webhook content type without weakening authentication, make invoices report payment evidence accurately, and refresh expired reservation bookkeeping through the existing five minute worker.

Decision owner: Jaafar. Implementation and verification owner: the AQUAVO maintenance task.

## Verified baseline

- Source: `main` at `7c82e27b846f0aa2081ab28657013f11c97bf33c`.
- The admin invoice labels every order total as cash already paid. Customer invoices infer electronic payment from the method alone.
- The first registered admin orders endpoint is `server/routes/admin-order-archive.ts`. It needs a batched, display-only payment projection.
- Expired reservations already stop reducing available inventory: application availability and the production inventory guard both require `expires_at > now()`.
- Reservation status cleanup runs through nightly maintenance, while the existing five minute worker only reconciles pending Wayl transactions.
- A provider state of `Created` is pending. Reservation expiration is not evidence of failed or successful payment.
- The customer reported paying. A previously saved `Created` response is a historical snapshot, not evidence that the payment is currently unpaid. The active order's recovery attempt timestamp advanced while the stored provider snapshot and financial event count did not. The earlier order was separately cancelled by an administrator; do not infer payment identity from matching totals.
- PostgreSQL rejects the capture statement's untyped bound parameters inside variadic `jsonb_build_object` with SQLSTATE `42P18`. The diagnostic statement contains the same defect, hiding the subsequent error. This was reproduced using a read-only prepared SELECT and isolated PostgreSQL execution of the actual Drizzle service. It proves a finalization failure mechanism, not the current provider state of the customer's link.
- [Wayl's official guide](https://wayl.io/docs) and its [webhook request example](https://wayl.io/images/docs/link-webhook-example.png) show JSON sent with `Content-Type: text/plain`. The previous generic JSON parser did not preserve a raw body for that request, causing rejection before signature verification.
- The active primary recovery scheduler is an enabled Neon Function trigger running every five minutes. Its invocation logs completed promptly; a successful HTTP invocation alone does not establish successful payment reconciliation.
- The public domain serves Vercel. The older Render recovery branch is not the release target. The Vercel connector lacks visibility of the live project; release verification must also use the GitHub deployment status and actual public assets.

## Work and evidence

| Work | Status | Evidence / next step |
| --- | --- | --- |
| Trace production state and invoice paths | Complete | Current source, read-only order/payment projections, safe SQL type reproduction, scheduler metadata/logs, and public HTTP response |
| Repair verified payment capture and failure diagnostics | Implemented and focused tests passed | Explicit text/numeric bind casts; eight tests execute the real service against isolated PostgreSQL, including capture, idempotency, context mismatch, rollback and durable diagnostics |
| Accept Wayl webhook content types safely | Implemented and focused tests passed | Shared parser before both entrypoint parsers, exact webhook routing, exact signed bytes, 256 KB limit and no compressed input; 98 tests across three webhook/provider suites passed |
| Add bounded five minute reservation cleanup | Implemented | Existing idempotent cleanup function, limit 100, independent error handling |
| Expose recovery failures | Implemented and focused tests passed | Both returned recovery errors and thrown failures produce `success: false` and a monitor warning; HTTP 200 still acknowledges independently completed messaging work; six worker tests passed |
| Fix admin/customer invoice presentation and print | Implemented | Shared payment classifier, method/status projection, neutral order total; customer callers preserve payment record evidence |
| Verify payment states, failure isolation, types and build | Combined local types/build and focused tests passed; final CI pending | TypeScript, the existing server owned-file gate and complete build passed. Initial full CI passed 4,688 tests in 447 files; finalization/ledger follow-up passed 69 tests across seven suites. Fresh required CI must cover the combined final head |
| Verify browser rendering and print layout | All ten local compiled-browser cases and PDF inspection passed; final CI pending | 390/1440 px cases include a twelve-line, two-page invoice. Strict scroll and text bounds pass; the heading/footer fit, table header repeats, and no dashboard or blank trailing page appears |
| Resolve production dependency audit blocker | Patched and local production audit passed; final CI pending | Narrow SDK dependency override to `cross-spawn` 7.1.0; frozen install and production audit passed without weakening the audit gate |
| Keep secure dependencies stable | Implemented and independently reviewed | Restore the reviewed lockfile; skip dependency mutation when the initial production audit is clean. All final allowlist/type/build/test/audit requirements remain mandatory |
| Release and verify payment reconciliation | Pending | [PR #363](https://github.com/JAAFAR1996/AQUAVO/pull/363), required `✨ Pipeline Status`, real Vercel completion/public assets and the next normal scheduled provider verification. Record final deployment and live-payment evidence on the PR |

## Scope and invariants

- The displayed order value is an order total; it is not a statement of cash collection or bank settlement.
- Electronic confirmation requires recorded payment evidence. Pending, failed, refunded, disputed, missing, or conflicting evidence must not be rendered as confirmed payment.
- Payment metadata projections must not expose provider responses, payment links, transaction identifiers, or credentials.
- Reservation cleanup changes expired reservation status only. It must not change stock quantities, financial events, or order/payment status.
- The existing verified capture, late-payment inventory check, double-charge protections and idempotency behavior remain in force.
- Webhook authentication still verifies the exact raw bytes. An authenticated webhook only initiates the existing authoritative provider check; it cannot independently mark an order paid. Amount, currency and reference must match.
- Explicit SQL casts change parameter typing only. Capture and order/payment updates remain in the same transaction, and a later write failure rolls everything back.
- Pending admin wording is now "awaiting payment confirmation" and does not accuse the customer of not paying.
- Do not trigger the customer-messaging endpoint manually for verification: it can send real queued messages. Observe the next existing scheduled run.
- No schema migration or financial backfill is needed.

## Rollback

Revert only the application fix through a pull request and the same required checks, then verify the replacement deployment. Keep production orders, captured payments and inventory movements intact. Already released expired reservations are valid bookkeeping and do not require reversal. Do not switch traffic to the stale Render recovery release or a test database.

## Local verification notes

Dependencies were installed from the frozen lockfile with the repository's pinned pnpm 10.0.0. The standard build command could not create its local `tsx` IPC pipe in this executor, so the identical `script/build.ts` entry is executed using `node --import tsx`. No build code or checks were weakened. The existing server gate reports legacy strict errors outside its owned files and evaluates its owned-file checks separately. An isolated compatible Chromium binary was restored outside the repository; local compiled-browser verification now passes, and the same required CI gate remains mandatory.

The earlier print failure was real text ink extending outside Cairo line boxes. Print-only vertical padding contains that text. The strict geometry assertion was retained and strengthened with text-range bounds; screenshots, PDFs and layout evidence are saved before assertions to make future failures diagnosable.

## Initial CI evidence and existing content issue

PR #363, initial head `f2a0834b9b9657cf1085a0a0ecdd800d99f3d3f8`, required workflow run `46598948617`: validation, complete build and the full unit suite passed (4,688 passed, seven skipped; 447 passing files and one skipped file). The required pipeline failed only at the production dependency audit. The existing optional coverage step could not find `@vitest/coverage-v8`; do not claim coverage collection succeeded.

The initial browser artifact `15463356548` has SHA256 `d425750c1b2bacc600a27f73a02b84d053fabb8b12e740d524ec7089f9c687a5`. Its eight cases passed the payment wording checks, but direct screenshot and PDF inspection found the pre-existing dashboard backdrop and close button in paper output. The follow-up print correction and stronger ten-case gate address that finding. Synthetic fixtures do not constitute an authenticated production UI check.

The separate i18n content validator reports missing English and Kurdish content for the pre-existing live product `manual-wood-fh-261118-a096a192`. Both main and this branch lack those product translations; the validator fetches the live catalog. This is independent of the new payment wording, whose translation keys pass validation. Do not change catalog records or weaken the validator as part of the payment fix.

The upstream dependency advisory is [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m). It affects Windows batch command spawning and is patched in `cross-spawn` 7.1.0; the SDK's `^7.0.5` range permits that version. The automatic dependency repair workflow's apply and expected maps are aligned with the reviewed package overrides, retaining this patch and the existing `basic-ftp` 6.2.4 pin. The required security check must pass after the dependency patch.
