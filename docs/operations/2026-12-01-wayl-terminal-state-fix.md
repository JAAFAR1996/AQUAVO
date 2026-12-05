# Wayl terminal-state and reservation correction

## Goal and scope

Keep existing paid/refunded orders closed to new payment attempts, allow a safe
retry after the provider cancels or rejects an unpaid attempt, and ensure failed
link claims cannot reserve stock. No production data migration is required.

The change preserves the authoritative Wayl amount/reference/currency check,
capture idempotency, immutable financial evidence, and administrator cancellation.
It does not submit a payment, perform a refund, or reopen historical orders.

## Reproduced failures

The real payment service executed through Drizzle against an isolated PostgreSQL
fixture reproduced these failures before the correction:

1. A provider `Cancelled` result changed the order payment status to `cancelled`,
   which the reservation code mistook for administrator cancellation. The
   advertised retry failed. Repeated status verification also converted its
   failed payment row into an administrator-style cancelled record.
2. A replay of an already-paid checkout renewed a consumed stock reservation in
   a separate committed transaction before rejecting the new link.
3. A late `Complete` verification reopened a refunded order as paid/pending.
4. A refunded checkout replay returned the original payment URL.

All fixtures and identifiers in the tests are synthetic. Live operational
evidence is retained separately from this public repository.

## Correction

- Validate terminal order/payment state under the shared order -> payment lock
  order before touching reservations.
- Renew reservations and claim the link within one transaction. Coupon or
  link-claim failure rolls back the reservation as well.
- Distinguish a provider-cancelled attempt from an administrator-cancelled order
  using the durable order status and payment record status.
- Re-read terminal accounting state after provider I/O. Repeat refund guards in
  finalization and inventory-review transactions to cover interleavings.
- Preserve full and partial refund states; do not replay fulfillment, captures,
  loyalty, or the paid outbox. A different `Complete` attempt still triggers the
  existing duplicate-charge alert without reopening the refunded order.
- Return refund state without a payable URL from retry. Payment pages and the
  public polling script display the refund state and suppress retry for closed
  orders. A retry is shown only for `pending_payment` with provider `Cancelled`
  or `Rejected`.

## Validation

The focused verification set includes:

- Real Drizzle/PGlite execution of capture SQL, transaction rollback, paid replay,
  provider cancellation/rejection retry, repeated status verification, stale
  retry references, coupon rejection, full/partial refund interleavings, and
  duplicate-charge alerts without financial mutations.
- Existing delayed link-creation and provider I/O race tests.
- Real HTTP rendering of payment result pages and execution of the public
  polling script for refund states.
- Existing webhook parser/signature and payment flow contracts.

Command:

```sh
corepack pnpm exec vitest run \
  server/__tests__/wayl-payment-sql-bindings.test.ts \
  server/__tests__/payment-terminal-pages.test.ts \
  server/__tests__/security-wayl-link-race-20261019.test.ts \
  server/__tests__/security-wayl-interleaving-20261019.test.ts \
  server/__tests__/wayl-payment-flow.test.ts \
  server/__tests__/wayl-webhook-body.test.ts
```

At preparation, all 92 tests passed. TypeScript and the server ownership gate
passed. Isolated execution proves these state transitions; it does not claim a
real provider charge/refund or production concurrency load test was performed.

## Release and rollback

Release through the normal reviewed branch and required CI checks. Verify the
deployed public script and read-only payment/reservation integrity afterwards;
do not create a real order or replay a customer payment as a test.

If rollback is required, revert this code change through the same release
pipeline. There is no database migration to undo. Keep all payment events,
refund evidence, order history, and inventory movements intact.
