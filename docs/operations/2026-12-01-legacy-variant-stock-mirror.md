# Legacy variant stock mirror — verified correction, 1 December 2026

## Decision and execution status

**Applied and verified on 1 December 2026 at 13:45 UTC.** After reviewing the bounded correction, Jaafar instructed maintenance to continue fixing the confirmed site problems. The exact private scope was revalidated before execution. The requested payment repair had already shipped; this note records the separately discovered legacy stock-mirror discrepancy and its completed correction.

SQL is deliberately stored under the manual operations directory, not an automatically discovered migration directory. Neither a preview deployment nor application startup may execute these scripts.

## Completed payment outcome

[PR #363](https://github.com/JAAFAR1996/AQUAVO/pull/363) was merged and deployed as `a55cabe8ae1403ed5759f8255c75d451e0b7792c`. The actual AQUAVO Vercel deployment completed at 12:43:12 UTC. Public frontend assets were verified at 12:45:00 UTC.

The normal existing Neon worker verified the affected live Wayl payment as `Complete` after release. Read-only verification established:

- One completed capture, with matching amount, currency and provider reference.
- Order `pending` for preparation; payment `paid`; payment record `completed`.
- One relational order line and one corresponding inventory sale movement.
- Agreement between canonical movement balances and product/variant stock projections.
- Expired reservation released without an effective stock hold.
- All three durable outbox events delivered once, without an error.

The cancelled earlier order remains cancelled. No manual paid-state write or manual worker/provider invocation was used.

## Source of truth and discovered defect

Production inventory ledger mode is `enforce`. Inventory movements are the canonical quantity source; variant JSON and `products.stock` are projections. The `inventory` row with ID `PROD-<product ID>` is a legacy mirror.

The committed movement and canonical/projection values are correct, but the corresponding legacy row retained a stale quantity. Read-only investigation found additional affected variant-product mirrors. The exact product identifiers, quantities, fingerprints and audit results are maintained privately for the founder's review, outside this public repository.

The installed stock projector updates `products.variants`. A `BEFORE` trigger recomputes `NEW.stock`; the existing legacy mirror listens to `UPDATE OF stock, ...`, omitting the variant columns. PostgreSQL chooses column-specific triggers from the statement's target list, so the recomputed stock does not fire that mirror. See [PostgreSQL CREATE TRIGGER notes](https://www.postgresql.org/docs/current/sql-createtrigger.html).

The existing broad mirror function also refreshes names, prices, cost and margin fields. Extending its event list would have a larger effect than the required quantity repair. The proposed correction therefore uses a separate quantity-only projection.

## Executed scope

1. Install a dedicated stock-only trigger/function for variant changes, retaining the existing broad mirror and production guards.
2. Verify an explicit private manifest of approved product IDs and expected before/after quantities against canonical movements, active variants and reconciliation evidence. Missing or invalid manifest input must fail closed; production identifiers and snapshots must not be embedded in the public scripts.
3. Use the ordinary nested projection path to correct those legacy quantities. Direct legacy inventory writes are blocked by the installed guard and must not be bypassed.
4. Verify that only legacy quantity/timestamp fields changed, with no new inventory movement, payment event, price/cost update or customer action.

The batch must stop if its expected quantities or source-of-truth checks have changed. Reapplying an already successful correction must be harmless. No unbounded catalogue-wide update is authorized by this prepared plan.

## Work tracker

| Work | Status | Evidence / next step | Decision owner |
| --- | --- | --- | --- |
| Repair and verify Wayl payment | Complete | PR #363, successful deployment, live verified capture and one sale movement | Jaafar |
| Diagnose missed legacy mirror | Complete | Installed trigger/function definitions and read-only before/after quantities | Maintenance task |
| Audit the exact affected rows | Complete | Private timestamped manifest compared with canonical and reconciliation evidence; zero-stock unapproved placeholders retain their pending/NULL state | Maintenance task |
| Prepare stock-only SQL and rollback | Complete; not applied | Manual operations files require an explicit private manifest | Maintenance task |
| Execute isolated trigger regression tests | Complete | Fourteen PGlite execution tests passed; TypeScript and whitespace checks passed | Maintenance task |
| Independent review | Complete | Exact live trigger graph, concurrency locks, private manifest, preservation and rollback reviewed | Maintenance task |
| Execute against a fresh isolated database branch | Complete | Inherited scheduled function was disabled; actual PostgreSQL execution converged the reviewed rows and preserved all checked nonquantity fields | Maintenance task |
| Apply production correction | Complete | Approved manifest revalidated, transaction committed, independent read-only comparison confirmed the result | Jaafar |

## Production verification

[PR #364](https://github.com/JAAFAR1996/AQUAVO/pull/364) merged as `b56d0869f52608f7e5d3ea0e4b7b1af219997acd` after all required checks passed. The exact apply script SHA-256 was `4907cc702f59e2de324d4a50744d7ea3c2e763eb620ab7f4bd71f9dd5bcdafaa`.

The transaction installed the reviewed function and trigger and corrected only the private manifest's legacy quantity fields and timestamps. Read-only verification then confirmed convergence of every reviewed product with the canonical ledger and active-variant totals. A separate full scan found no remaining active variant-product legacy quantity discrepancy at that time.

Product-row, reconciliation-row and inventory-movement fingerprints were unchanged. All nonquantity legacy fields were unchanged. Pending zero-quantity variants retained their pending status and NULL approval values. Exact identifiers, quantities, before/after snapshots and execution receipts remain in the private maintenance evidence; they are intentionally excluded from this public repository.

This result establishes the checked inventory invariant at the verification time. It does not claim a physical stock count or that every unrelated site feature has been tested.

## Rollback principles

Remove only the newly installed trigger/function if they cause an operational problem. Preserve valid captured payments, inventory movements, the correct product/variant stock and already-corrected legacy quantities. Reintroducing stale quantities is not a valid data rollback. The original broad mirror and all existing guards remain intact.

## Prepared files and validation

- [Apply and guarded quantity repair](sql/2026-12-01-variant-stock-mirror/apply.sql)
- [Read-only verification](sql/2026-12-01-variant-stock-mirror/verify.sql)
- [Remove only the new projection objects](sql/2026-12-01-variant-stock-mirror/rollback.sql)

The private manifest is passed using `aquavo.legacy_variant_stock_manifest` on the same connection. It includes the canonical location and an explicit product list with expected source quantity, legacy quantity and variant fingerprint. Missing, invalid, duplicated or changed inputs fail closed. Keep this input outside source control and logs.

For a transaction-managing SQL connector, supply the private manifest with a transaction-local setting and execute the file's statements within that same transaction, omitting the file's outer `BEGIN`/`COMMIT`. Do not split operations across pooled connections. The standalone file already includes its own transaction boundary.

The focused suite executes the captured live trigger graph with synthetic records. It reproduces the original missed mirror, exercises the quantity-only repair, preserves complete product/reconciliation rows and legacy nonquantity fields, leaves NULL/unresolved costs and pending placeholders intact, rejects direct legacy writes and stale inputs, proves idempotency, processes one subsequent legitimate sale without duplication, and tests rollback. The new helper itself updates only quantity and timestamp; surrounding checks guard the execution context and approved scope.

The product table lock is `EXCLUSIVE` with a five-second timeout; ordinary reads remain allowed. Concurrency lock order was reviewed against the live projector's row-lock/update sequence. The isolated suite does not claim to be a production concurrency experiment.

## Verification limits

The payment path and this order's canonical stock effect are live-verified. A successful scheduled invocation alone is not proof of payment, and a passing local SQL test alone is not proof that a production repair ran. Record the approved execution and post-application read-only evidence here only after they actually happen.
